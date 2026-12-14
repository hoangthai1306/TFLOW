import { getLocalDb, type TflowDatabase } from "@/lib/db/database";
import {
  ActiveSessionExistsError,
  DataValidationError,
  DuplicateEntityError,
  EntityNotFoundError,
  ForeignKeyReferenceError,
  InvalidSessionTransitionError,
  MultipleActiveSessionsError,
} from "@/lib/db/errors";
import { nowIsoUtc } from "@/lib/domain/date-time";
import { createEntityId } from "@/lib/domain/id";
import { computeActualMinutesFromTimestamp } from "@/lib/domain/pomodoro-timer";
import type {
  CreatePomodoroSessionInput,
  EntityId,
  IsoUtcTimestamp,
  PomodoroSession,
  UpdatePomodoroSessionInput,
} from "@/lib/domain/types";
import {
  createPomodoroSessionInputSchema,
  entityIdSchema,
  isoUtcTimestampSchema,
  pomodoroSessionSchema,
  updatePomodoroSessionInputSchema,
} from "@/lib/validation/schemas";

export interface CompletePomodoroSessionParams {
  endedAt?: IsoUtcTimestamp;
  actualMinutes?: number;
}

export function createPomodoroSessionsRepository(
  resolveDb: () => TflowDatabase = getLocalDb,
) {
  return {
    async listAll(): Promise<PomodoroSession[]> {
      const db = resolveDb();
      return db.pomodoro_sessions.orderBy("startedAt").toArray();
    },

    async listCompletedFocus(): Promise<PomodoroSession[]> {
      const db = resolveDb();
      const sessions = await db.pomodoro_sessions
        .where("type")
        .equals("focus")
        .toArray();
      return sessions.filter((s) => s.completed);
    },

    async listByTask(taskId: EntityId): Promise<PomodoroSession[]> {
      const parsedId = entityIdSchema.safeParse(taskId);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Task ID không hợp lệ.",
          parsedId.error.issues,
        );
      }
      const db = resolveDb();
      return db.pomodoro_sessions
        .where("taskId")
        .equals(parsedId.data)
        .toArray();
    },

    async listActiveSessions(): Promise<PomodoroSession[]> {
      const db = resolveDb();
      return db.pomodoro_sessions
        .where("status")
        .anyOf(["running", "paused"])
        .toArray();
    },

    async getActiveSession(): Promise<PomodoroSession | undefined> {
      const db = resolveDb();
      const activeSessions = await db.pomodoro_sessions
        .where("status")
        .anyOf(["running", "paused"])
        .toArray();

      if (activeSessions.length > 1) {
        throw new MultipleActiveSessionsError(
          activeSessions.map((session) => session.id),
        );
      }

      return activeSessions[0];
    },

    async getById(id: EntityId): Promise<PomodoroSession | undefined> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "PomodoroSession ID không hợp lệ.",
          parsedId.error.issues,
        );
      }
      const db = resolveDb();
      return db.pomodoro_sessions.get(parsedId.data);
    },

    async create(input: CreatePomodoroSessionInput): Promise<PomodoroSession> {
      const parsedInput = createPomodoroSessionInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw new DataValidationError(
          "Dữ liệu tạo phiên Pomodoro không hợp lệ.",
          parsedInput.error.issues,
        );
      }

      const db = resolveDb();
      const createdTimestamp = nowIsoUtc();
      const id = parsedInput.data.id ?? createEntityId();
      const completed = parsedInput.data.completed ?? false;
      const status =
        parsedInput.data.status ?? (completed ? "completed" : "running");

      const candidate: PomodoroSession = {
        id,
        taskId: parsedInput.data.taskId ?? null,
        subjectId: parsedInput.data.subjectId ?? null,
        type: parsedInput.data.type,
        status,
        plannedMinutes: parsedInput.data.plannedMinutes,
        actualMinutes: parsedInput.data.actualMinutes ?? 0,
        startedAt: parsedInput.data.startedAt ?? createdTimestamp,
        pausedAt: parsedInput.data.pausedAt ?? null,
        totalPausedMs: parsedInput.data.totalPausedMs ?? 0,
        endedAt: parsedInput.data.endedAt ?? null,
        completed,
        createdAt: createdTimestamp,
      };

      const validated = pomodoroSessionSchema.safeParse(candidate);
      if (!validated.success) {
        throw new DataValidationError(
          "Bản ghi phiên Pomodoro không hợp lệ.",
          validated.error.issues,
        );
      }

      await db.transaction(
        "rw",
        [db.pomodoro_sessions, db.tasks, db.subjects],
        async () => {
          const existing = await db.pomodoro_sessions.get(id);
          if (existing) {
            throw new DuplicateEntityError("PomodoroSession", id);
          }

          if (
            validated.data.status === "running" ||
            validated.data.status === "paused"
          ) {
            const activeSessions = await db.pomodoro_sessions
              .where("status")
              .anyOf(["running", "paused"])
              .toArray();
            if (activeSessions.length > 0) {
              throw new ActiveSessionExistsError(activeSessions[0].id);
            }
          }

          if (validated.data.taskId !== null) {
            const task = await db.tasks.get(validated.data.taskId);
            if (!task) {
              throw new ForeignKeyReferenceError(
                `Task "${validated.data.taskId}" không tồn tại.`,
              );
            }
          }

          if (validated.data.subjectId !== null) {
            const subject = await db.subjects.get(validated.data.subjectId);
            if (!subject) {
              throw new ForeignKeyReferenceError(
                `Subject "${validated.data.subjectId}" không tồn tại.`,
              );
            }
          }

          await db.pomodoro_sessions.add(validated.data);
        },
      );

      return validated.data;
    },

    async update(
      id: EntityId,
      patch: UpdatePomodoroSessionInput,
    ): Promise<PomodoroSession> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "PomodoroSession ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const parsedPatch = updatePomodoroSessionInputSchema.safeParse(patch);
      if (!parsedPatch.success) {
        throw new DataValidationError(
          "Dữ liệu cập nhật phiên Pomodoro không hợp lệ.",
          parsedPatch.error.issues,
        );
      }

      const db = resolveDb();
      let updatedSession!: PomodoroSession;

      await db.transaction(
        "rw",
        [db.pomodoro_sessions, db.tasks, db.subjects],
        async () => {
          const current = await db.pomodoro_sessions.get(parsedId.data);
          if (!current) {
            throw new EntityNotFoundError("PomodoroSession", parsedId.data);
          }

          const merged: PomodoroSession = {
            ...current,
            ...(parsedPatch.data.taskId !== undefined
              ? { taskId: parsedPatch.data.taskId }
              : {}),
            ...(parsedPatch.data.subjectId !== undefined
              ? { subjectId: parsedPatch.data.subjectId }
              : {}),
            ...(parsedPatch.data.status !== undefined
              ? { status: parsedPatch.data.status }
              : {}),
            ...(parsedPatch.data.actualMinutes !== undefined
              ? { actualMinutes: parsedPatch.data.actualMinutes }
              : {}),
            ...(parsedPatch.data.pausedAt !== undefined
              ? { pausedAt: parsedPatch.data.pausedAt }
              : {}),
            ...(parsedPatch.data.totalPausedMs !== undefined
              ? { totalPausedMs: parsedPatch.data.totalPausedMs }
              : {}),
            ...(parsedPatch.data.endedAt !== undefined
              ? { endedAt: parsedPatch.data.endedAt }
              : {}),
            ...(parsedPatch.data.completed !== undefined
              ? { completed: parsedPatch.data.completed }
              : {}),
          };

          const validated = pomodoroSessionSchema.safeParse(merged);
          if (!validated.success) {
            throw new DataValidationError(
              "Bản ghi phiên Pomodoro sau cập nhật không hợp lệ.",
              validated.error.issues,
            );
          }

          await db.pomodoro_sessions.put(validated.data);
          updatedSession = validated.data;
        },
      );

      return updatedSession;
    },

    async pauseSession(
      id: EntityId,
      pausedAtIso?: IsoUtcTimestamp,
    ): Promise<PomodoroSession> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "PomodoroSession ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const pausedAt = pausedAtIso ?? nowIsoUtc();
      const parsedPausedAt = isoUtcTimestampSchema.safeParse(pausedAt);
      if (!parsedPausedAt.success) {
        throw new DataValidationError(
          "Thời điểm tạm dừng không hợp lệ.",
          parsedPausedAt.error.issues,
        );
      }

      const db = resolveDb();
      let result!: PomodoroSession;

      await db.transaction("rw", [db.pomodoro_sessions], async () => {
        const current = await db.pomodoro_sessions.get(parsedId.data);
        if (!current) {
          throw new EntityNotFoundError("PomodoroSession", parsedId.data);
        }

        if (current.status === "paused") {
          result = current;
          return;
        }

        if (current.status !== "running") {
          throw new InvalidSessionTransitionError(
            `Không thể tạm dừng phiên đang ở trạng thái "${current.status}".`,
          );
        }

        const candidate: PomodoroSession = {
          ...current,
          status: "paused",
          pausedAt: parsedPausedAt.data,
        };

        const validated = pomodoroSessionSchema.safeParse(candidate);
        if (!validated.success) {
          throw new DataValidationError(
            "Không thể tạm dừng phiên Pomodoro do dữ liệu không hợp lệ.",
            validated.error.issues,
          );
        }

        await db.pomodoro_sessions.put(validated.data);
        result = validated.data;
      });

      return result;
    },

    async resumeSession(
      id: EntityId,
      resumedAtIso?: IsoUtcTimestamp,
    ): Promise<PomodoroSession> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "PomodoroSession ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const resumedAt = resumedAtIso ?? nowIsoUtc();
      const parsedResumedAt = isoUtcTimestampSchema.safeParse(resumedAt);
      if (!parsedResumedAt.success) {
        throw new DataValidationError(
          "Thời điểm tiếp tục không hợp lệ.",
          parsedResumedAt.error.issues,
        );
      }

      const db = resolveDb();
      let result!: PomodoroSession;

      await db.transaction("rw", [db.pomodoro_sessions], async () => {
        const current = await db.pomodoro_sessions.get(parsedId.data);
        if (!current) {
          throw new EntityNotFoundError("PomodoroSession", parsedId.data);
        }

        if (current.status === "running") {
          result = current;
          return;
        }

        if (current.status !== "paused") {
          throw new InvalidSessionTransitionError(
            `Không thể tiếp tục phiên đang ở trạng thái "${current.status}".`,
          );
        }

        const pauseDeltaMs =
          current.pausedAt !== null
            ? Math.max(
                0,
                Date.parse(parsedResumedAt.data) - Date.parse(current.pausedAt),
              )
            : 0;

        const candidate: PomodoroSession = {
          ...current,
          status: "running",
          pausedAt: null,
          totalPausedMs: current.totalPausedMs + pauseDeltaMs,
        };

        const validated = pomodoroSessionSchema.safeParse(candidate);
        if (!validated.success) {
          throw new DataValidationError(
            "Không thể tiếp tục phiên Pomodoro do dữ liệu không hợp lệ.",
            validated.error.issues,
          );
        }

        await db.pomodoro_sessions.put(validated.data);
        result = validated.data;
      });

      return result;
    },

    async cancelSession(
      id: EntityId,
      cancelledAtIso?: IsoUtcTimestamp,
    ): Promise<PomodoroSession> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "PomodoroSession ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const cancelledAt = cancelledAtIso ?? nowIsoUtc();
      const parsedCancelledAt = isoUtcTimestampSchema.safeParse(cancelledAt);
      if (!parsedCancelledAt.success) {
        throw new DataValidationError(
          "Thời điểm hủy phiên không hợp lệ.",
          parsedCancelledAt.error.issues,
        );
      }

      const db = resolveDb();
      let result!: PomodoroSession;

      await db.transaction("rw", [db.pomodoro_sessions], async () => {
        const current = await db.pomodoro_sessions.get(parsedId.data);
        if (!current) {
          throw new EntityNotFoundError("PomodoroSession", parsedId.data);
        }

        if (current.status === "cancelled") {
          result = current;
          return;
        }

        if (current.completed || current.status === "completed") {
          throw new InvalidSessionTransitionError(
            "Không thể hủy phiên Pomodoro đã hoàn thành.",
          );
        }

        const candidate: PomodoroSession = {
          ...current,
          status: "cancelled",
          completed: false,
          pausedAt: null,
          endedAt: parsedCancelledAt.data,
          actualMinutes: 0,
        };

        const validated = pomodoroSessionSchema.safeParse(candidate);
        if (!validated.success) {
          throw new DataValidationError(
            "Không thể hủy phiên Pomodoro do dữ liệu không hợp lệ.",
            validated.error.issues,
          );
        }

        await db.pomodoro_sessions.put(validated.data);
        result = validated.data;
      });

      return result;
    },

    /**
     * Idempotent session completion guard (CLAUDE.md Rule 7):
     * Calling `completeSession` multiple times on the same session ID will never
     * duplicate the session or double-increment linked task minutes.
     */
    async completeSession(
      id: EntityId,
      params: CompletePomodoroSessionParams = {},
    ): Promise<PomodoroSession> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "PomodoroSession ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const db = resolveDb();
      let result!: PomodoroSession;

      await db.transaction("rw", [db.pomodoro_sessions, db.tasks], async () => {
        const current = await db.pomodoro_sessions.get(parsedId.data);
        if (!current) {
          throw new EntityNotFoundError("PomodoroSession", parsedId.data);
        }

        if (current.completed || current.status === "completed") {
          result = current;
          return;
        }

        if (current.status === "cancelled") {
          throw new InvalidSessionTransitionError(
            "Không thể hoàn thành phiên Pomodoro đã bị hủy.",
          );
        }

        const endedAt = params.endedAt ?? nowIsoUtc();
        const ongoingPauseMs =
          current.status === "paused" && current.pausedAt !== null
            ? Math.max(0, Date.parse(endedAt) - Date.parse(current.pausedAt))
            : 0;
        const actualMinutes =
          params.actualMinutes ??
          computeActualMinutesFromTimestamp(current, endedAt);

        const candidate: PomodoroSession = {
          ...current,
          status: "completed",
          completed: true,
          pausedAt: null,
          totalPausedMs: current.totalPausedMs + ongoingPauseMs,
          endedAt,
          actualMinutes,
        };

        const validated = pomodoroSessionSchema.safeParse(candidate);
        if (!validated.success) {
          throw new DataValidationError(
            "Không thể hoàn tất phiên Pomodoro do dữ liệu không hợp lệ.",
            validated.error.issues,
          );
        }

        await db.pomodoro_sessions.put(validated.data);

        // Only completed focus sessions add study time to linked tasks (DEC-002)
        if (validated.data.type === "focus" && validated.data.taskId !== null) {
          const linkedTask = await db.tasks.get(validated.data.taskId);
          if (linkedTask) {
            await db.tasks.update(linkedTask.id, {
              completedMinutes:
                Math.round(
                  (linkedTask.completedMinutes + validated.data.actualMinutes) *
                    100,
                ) / 100,
              updatedAt: endedAt,
            });
          }
        }

        result = validated.data;
      });

      return result;
    },

    async remove(id: EntityId): Promise<void> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "PomodoroSession ID không hợp lệ.",
          parsedId.error.issues,
        );
      }
      const db = resolveDb();
      await db.pomodoro_sessions.delete(parsedId.data);
    },
  };
}

export const pomodoroSessionsRepository = createPomodoroSessionsRepository();
