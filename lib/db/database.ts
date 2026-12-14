import Dexie, { type EntityTable } from "dexie";
import type {
  PomodoroSession,
  SettingsRecord,
  Subject,
  Task,
} from "@/lib/domain/types";

export const DEFAULT_LOCAL_DB_NAME = "tflow-local-db";

export class TflowDatabase extends Dexie {
  subjects!: EntityTable<Subject, "id">;
  tasks!: EntityTable<Task, "id">;
  pomodoro_sessions!: EntityTable<PomodoroSession, "id">;
  settings!: EntityTable<SettingsRecord, "id">;

  constructor(databaseName: string = DEFAULT_LOCAL_DB_NAME) {
    super(databaseName);

    this.version(1).stores({
      subjects: "id, name, createdAt, updatedAt",
      tasks:
        "id, subjectId, scheduledDate, status, priority, [scheduledDate+status], createdAt, updatedAt",
      pomodoro_sessions:
        "id, taskId, subjectId, type, status, completed, startedAt, createdAt",
      settings: "id",
    });
  }
}

export function createTflowDatabase(
  databaseName: string = DEFAULT_LOCAL_DB_NAME,
): TflowDatabase {
  return new TflowDatabase(databaseName);
}

let singletonDb: TflowDatabase | null = null;

export function getLocalDb(): TflowDatabase {
  if (!singletonDb) {
    singletonDb = createTflowDatabase(DEFAULT_LOCAL_DB_NAME);
  }
  return singletonDb;
}
