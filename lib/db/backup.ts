import { getLocalDb, type TflowDatabase } from "@/lib/db/database";
import {
  BackupConflictError,
  BackupParseError,
  ConfirmationRequiredError,
  DataValidationError,
  ForeignKeyReferenceError,
} from "@/lib/db/errors";
import {
  buildDefaultSettings,
  migrateLegacySettingsRecord,
  type LegacySettingsRecordLike,
} from "@/lib/db/repositories/settings-repository";
import { nowIsoUtc, toCalendarDateInTimezone } from "@/lib/domain/date-time";
import {
  BACKUP_APP_NAME,
  BACKUP_SCHEMA_VERSION,
  SETTINGS_SINGLETON_ID,
  type IsoUtcTimestamp,
  type PomodoroSession,
  type Settings,
  type SettingsRecord,
  type Subject,
  type Task,
  type TflowBackupEnvelope,
} from "@/lib/domain/types";
import { backupEnvelopeSchema } from "@/lib/validation/schemas";

export type ImportConflictStrategy = "reject" | "skip" | "overwrite";
export type ImportMode = "merge" | "replace";

export interface ImportDatabaseOptions {
  /**
   * - `"merge"` (default): Preserves existing local data and merges incoming records according to `onConflict`.
   * - `"replace"`: Replaces all local tables with the backup contents. Requires `confirmReplace: true` when local DB is non-empty.
   */
  mode?: ImportMode;
  /**
   * Duplicate ID handling when `mode === "merge"`:
   * - `"reject"` (default): Aborts import with `BackupConflictError` if any incoming ID already exists locally.
   * - `"skip"`: Keeps existing local records with matching IDs and inserts only new IDs.
   * - `"overwrite"`: Updates matching IDs with incoming records while keeping non-conflicting local records.
   */
  onConflict?: ImportConflictStrategy;
  /**
   * Explicit confirmation flag required when `mode === "replace"` and local DB already contains data.
   */
  confirmReplace?: boolean;
}

export interface ImportDatabaseSummary {
  subjectsImported: number;
  tasksImported: number;
  pomodoroSessionsImported: number;
  settingsUpdated: boolean;
}

export interface BackupPreviewSummary {
  schemaVersion: number;
  appName: string;
  exportedAt: IsoUtcTimestamp;
  subjectsCount: number;
  tasksCount: number;
  pomodoroSessionsCount: number;
  settings: Settings;
}

export interface LocalDataCounts {
  subjectsCount: number;
  tasksCount: number;
  pomodoroSessionsCount: number;
  hasSettings: boolean;
}

/**
 * Generates a timezone-safe backup filename (`tflow-backup-YYYY-MM-DD.json`)
 * without constructing `new Date("YYYY-MM-DD")`.
 */
export function buildBackupFilename(
  exportedAtIso: IsoUtcTimestamp,
  timezone: string,
): string {
  const calendarDate = toCalendarDateInTimezone(exportedAtIso, timezone);
  return `tflow-backup-${calendarDate}.json`;
}

/**
 * Parses and validates an incoming backup JSON string (syntax, schemaVersion,
 * appName, internal duplicate IDs, and internal foreign keys) without touching IndexedDB.
 */
export function previewBackupFromJson(rawJson: string): BackupPreviewSummary {
  let rawParsed: unknown;
  try {
    rawParsed = JSON.parse(rawJson);
  } catch {
    throw new BackupParseError(
      "Không thể đọc file JSON: cú pháp JSON không hợp lệ.",
    );
  }

  const parsedEnvelope = backupEnvelopeSchema.safeParse(rawParsed);
  if (!parsedEnvelope.success) {
    throw new DataValidationError(
      "File backup không đúng định dạng hoặc sai schema của TFLOW.",
      parsedEnvelope.error.issues,
    );
  }

  const { subjects, tasks, pomodoroSessions, settings } =
    parsedEnvelope.data.data;

  assertForeignKeysValid({
    subjectIds: new Set(subjects.map((s) => s.id)),
    taskIds: new Set(tasks.map((t) => t.id)),
    tasks,
    sessions: pomodoroSessions,
  });

  return {
    schemaVersion: parsedEnvelope.data.schemaVersion,
    appName: parsedEnvelope.data.appName,
    exportedAt: parsedEnvelope.data.exportedAt,
    subjectsCount: subjects.length,
    tasksCount: tasks.length,
    pomodoroSessionsCount: pomodoroSessions.length,
    settings,
  };
}

export async function getLocalDataCounts(
  db: TflowDatabase = getLocalDb(),
): Promise<LocalDataCounts> {
  let counts: LocalDataCounts = {
    subjectsCount: 0,
    tasksCount: 0,
    pomodoroSessionsCount: 0,
    hasSettings: false,
  };

  await db.transaction(
    "r",
    [db.subjects, db.tasks, db.pomodoro_sessions, db.settings],
    async () => {
      const [subjectsCount, tasksCount, pomodoroSessionsCount, settingsCount] =
        await Promise.all([
          db.subjects.count(),
          db.tasks.count(),
          db.pomodoro_sessions.count(),
          db.settings.count(),
        ]);
      counts = {
        subjectsCount,
        tasksCount,
        pomodoroSessionsCount,
        hasSettings: settingsCount > 0,
      };
    },
  );

  return counts;
}

function toSettingsValues(
  record: LegacySettingsRecordLike | undefined,
): Settings {
  if (!record) {
    return buildDefaultSettings();
  }
  return migrateLegacySettingsRecord(record).settings;
}

function assertForeignKeysValid(params: {
  subjectIds: ReadonlySet<string>;
  taskIds: ReadonlySet<string>;
  tasks: readonly Task[];
  sessions: readonly PomodoroSession[];
}) {
  for (const task of params.tasks) {
    if (task.subjectId !== null && !params.subjectIds.has(task.subjectId)) {
      throw new ForeignKeyReferenceError(
        `Task "${task.id}" tham chiếu tới subjectId không tồn tại "${task.subjectId}".`,
      );
    }
  }

  for (const session of params.sessions) {
    if (session.taskId !== null && !params.taskIds.has(session.taskId)) {
      throw new ForeignKeyReferenceError(
        `PomodoroSession "${session.id}" tham chiếu tới taskId không tồn tại "${session.taskId}".`,
      );
    }
    if (
      session.subjectId !== null &&
      !params.subjectIds.has(session.subjectId)
    ) {
      throw new ForeignKeyReferenceError(
        `PomodoroSession "${session.id}" tham chiếu tới subjectId không tồn tại "${session.subjectId}".`,
      );
    }
  }
}

export async function exportDatabaseToEnvelope(
  db: TflowDatabase = getLocalDb(),
): Promise<TflowBackupEnvelope> {
  let subjects: Subject[] = [];
  let tasks: Task[] = [];
  let pomodoroSessions: PomodoroSession[] = [];
  let settingsRecord: SettingsRecord | undefined;

  await db.transaction(
    "r",
    [db.subjects, db.tasks, db.pomodoro_sessions, db.settings],
    async () => {
      subjects = await db.subjects.orderBy("createdAt").toArray();
      tasks = await db.tasks.orderBy("createdAt").toArray();
      pomodoroSessions = await db.pomodoro_sessions
        .orderBy("createdAt")
        .toArray();
      settingsRecord = await db.settings.get(SETTINGS_SINGLETON_ID);
    },
  );

  const envelope: TflowBackupEnvelope = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: nowIsoUtc(),
    appName: BACKUP_APP_NAME,
    data: {
      subjects,
      tasks,
      pomodoroSessions,
      settings: toSettingsValues(settingsRecord),
    },
  };

  const validated = backupEnvelopeSchema.safeParse(envelope);
  if (!validated.success) {
    throw new DataValidationError(
      "Dữ liệu export từ local database không đạt chuẩn schema.",
      validated.error.issues,
    );
  }

  return validated.data;
}

export async function exportDatabaseToJson(
  db: TflowDatabase = getLocalDb(),
): Promise<string> {
  const envelope = await exportDatabaseToEnvelope(db);
  return JSON.stringify(envelope, null, 2);
}

export async function importDatabaseFromJson(
  rawJson: string,
  options: ImportDatabaseOptions = {},
  db: TflowDatabase = getLocalDb(),
): Promise<ImportDatabaseSummary> {
  let rawParsed: unknown;
  try {
    rawParsed = JSON.parse(rawJson);
  } catch {
    throw new BackupParseError(
      "Không thể đọc file JSON: cú pháp JSON không hợp lệ.",
    );
  }

  const parsedEnvelope = backupEnvelopeSchema.safeParse(rawParsed);
  if (!parsedEnvelope.success) {
    throw new DataValidationError(
      "File backup không đúng định dạng hoặc sai schema của TFLOW.",
      parsedEnvelope.error.issues,
    );
  }

  const { subjects, tasks, pomodoroSessions, settings } =
    parsedEnvelope.data.data;
  const mode: ImportMode = options.mode ?? "merge";
  const onConflict: ImportConflictStrategy = options.onConflict ?? "reject";

  let summary: ImportDatabaseSummary = {
    subjectsImported: 0,
    tasksImported: 0,
    pomodoroSessionsImported: 0,
    settingsUpdated: false,
  };

  await db.transaction(
    "rw",
    [db.subjects, db.tasks, db.pomodoro_sessions, db.settings],
    async () => {
      if (mode === "replace") {
        const existingTotal =
          (await db.subjects.count()) +
          (await db.tasks.count()) +
          (await db.pomodoro_sessions.count()) +
          (await db.settings.count());

        if (existingTotal > 0 && options.confirmReplace !== true) {
          throw new ConfirmationRequiredError(
            "Chế độ import 'replace' sẽ ghi đè toàn bộ dữ liệu hiện tại; cần truyền confirmReplace: true.",
          );
        }

        const incomingSubjectIds = new Set(subjects.map((s) => s.id));
        const incomingTaskIds = new Set(tasks.map((t) => t.id));

        assertForeignKeysValid({
          subjectIds: incomingSubjectIds,
          taskIds: incomingTaskIds,
          tasks,
          sessions: pomodoroSessions,
        });

        await db.subjects.clear();
        await db.tasks.clear();
        await db.pomodoro_sessions.clear();
        await db.settings.clear();

        if (subjects.length > 0) {
          await db.subjects.bulkAdd(subjects);
        }
        if (tasks.length > 0) {
          await db.tasks.bulkAdd(tasks);
        }
        if (pomodoroSessions.length > 0) {
          await db.pomodoro_sessions.bulkAdd(pomodoroSessions);
        }

        await db.settings.put({
          id: SETTINGS_SINGLETON_ID,
          ...settings,
        });

        summary = {
          subjectsImported: subjects.length,
          tasksImported: tasks.length,
          pomodoroSessionsImported: pomodoroSessions.length,
          settingsUpdated: true,
        };
        return;
      }

      // mode === "merge"
      const existingSubjectIds = new Set(
        (await db.subjects.toCollection().primaryKeys()) as string[],
      );
      const existingTaskIds = new Set(
        (await db.tasks.toCollection().primaryKeys()) as string[],
      );
      const existingSessionIds = new Set(
        (await db.pomodoro_sessions.toCollection().primaryKeys()) as string[],
      );
      const existingSettings = await db.settings.get(SETTINGS_SINGLETON_ID);

      const conflictingIds = [
        ...subjects
          .filter((s) => existingSubjectIds.has(s.id))
          .map((s) => `subject:${s.id}`),
        ...tasks
          .filter((t) => existingTaskIds.has(t.id))
          .map((t) => `task:${t.id}`),
        ...pomodoroSessions
          .filter((p) => existingSessionIds.has(p.id))
          .map((p) => `pomodoroSession:${p.id}`),
      ];

      if (onConflict === "reject" && conflictingIds.length > 0) {
        throw new BackupConflictError(conflictingIds);
      }

      const subjectsToWrite =
        onConflict === "skip"
          ? subjects.filter((s) => !existingSubjectIds.has(s.id))
          : subjects;
      const tasksToWrite =
        onConflict === "skip"
          ? tasks.filter((t) => !existingTaskIds.has(t.id))
          : tasks;
      const sessionsToWrite =
        onConflict === "skip"
          ? pomodoroSessions.filter((p) => !existingSessionIds.has(p.id))
          : pomodoroSessions;

      const finalSubjectIds = new Set<string>([
        ...existingSubjectIds,
        ...subjectsToWrite.map((s) => s.id),
      ]);
      const finalTaskIds = new Set<string>([
        ...existingTaskIds,
        ...tasksToWrite.map((t) => t.id),
      ]);

      assertForeignKeysValid({
        subjectIds: finalSubjectIds,
        taskIds: finalTaskIds,
        tasks: tasksToWrite,
        sessions: sessionsToWrite,
      });

      if (subjectsToWrite.length > 0) {
        await db.subjects.bulkPut(subjectsToWrite);
      }
      if (tasksToWrite.length > 0) {
        await db.tasks.bulkPut(tasksToWrite);
      }
      if (sessionsToWrite.length > 0) {
        await db.pomodoro_sessions.bulkPut(sessionsToWrite);
      }

      const shouldWriteSettings =
        !existingSettings || onConflict === "overwrite";
      if (shouldWriteSettings) {
        await db.settings.put({
          id: SETTINGS_SINGLETON_ID,
          ...settings,
        });
      }

      summary = {
        subjectsImported: subjectsToWrite.length,
        tasksImported: tasksToWrite.length,
        pomodoroSessionsImported: sessionsToWrite.length,
        settingsUpdated: shouldWriteSettings,
      };
    },
  );

  return summary;
}
