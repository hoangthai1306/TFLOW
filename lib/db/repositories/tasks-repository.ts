import { getLocalDb, type TflowDatabase } from "@/lib/db/database";
import {
  DataValidationError,
  DuplicateEntityError,
  EntityNotFoundError,
  ForeignKeyReferenceError,
} from "@/lib/db/errors";
import { nowIsoUtc } from "@/lib/domain/date-time";
import { createEntityId } from "@/lib/domain/id";
import type {
  CalendarDateString,
  CreateTaskInput,
  EntityId,
  Task,
  UpdateTaskInput,
} from "@/lib/domain/types";
import {
  calendarDateSchema,
  createTaskInputSchema,
  entityIdSchema,
  taskSchema,
  updateTaskInputSchema,
} from "@/lib/validation/schemas";

export function createTasksRepository(
  resolveDb: () => TflowDatabase = getLocalDb,
) {
  return {
    async listAll(): Promise<Task[]> {
      const db = resolveDb();
      return db.tasks.orderBy("scheduledDate").toArray();
    },

    async listByDate(scheduledDate: CalendarDateString): Promise<Task[]> {
      const parsedDate = calendarDateSchema.safeParse(scheduledDate);
      if (!parsedDate.success) {
        throw new DataValidationError(
          "Ngày truy vấn công việc không hợp lệ.",
          parsedDate.error.issues,
        );
      }
      const db = resolveDb();
      return db.tasks.where("scheduledDate").equals(parsedDate.data).toArray();
    },

    async listByDateRange(
      startDate: CalendarDateString,
      endDate: CalendarDateString,
    ): Promise<Task[]> {
      const parsedStart = calendarDateSchema.safeParse(startDate);
      const parsedEnd = calendarDateSchema.safeParse(endDate);
      if (!parsedStart.success) {
        throw new DataValidationError(
          "Ngày bắt đầu khoảng truy vấn không hợp lệ.",
          parsedStart.error.issues,
        );
      }
      if (!parsedEnd.success) {
        throw new DataValidationError(
          "Ngày kết thúc khoảng truy vấn không hợp lệ.",
          parsedEnd.error.issues,
        );
      }

      const db = resolveDb();
      return db.tasks
        .where("scheduledDate")
        .between(parsedStart.data, parsedEnd.data, true, true)
        .toArray();
    },

    async listBySubject(subjectId: EntityId): Promise<Task[]> {
      const parsedId = entityIdSchema.safeParse(subjectId);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Subject ID không hợp lệ.",
          parsedId.error.issues,
        );
      }
      const db = resolveDb();
      return db.tasks.where("subjectId").equals(parsedId.data).toArray();
    },

    async getById(id: EntityId): Promise<Task | undefined> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Task ID không hợp lệ.",
          parsedId.error.issues,
        );
      }
      const db = resolveDb();
      return db.tasks.get(parsedId.data);
    },

    async getSessionCount(id: EntityId): Promise<number> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Task ID không hợp lệ.",
          parsedId.error.issues,
        );
      }
      const db = resolveDb();
      return db.pomodoro_sessions.where("taskId").equals(parsedId.data).count();
    },

    async create(input: CreateTaskInput): Promise<Task> {
      const parsedInput = createTaskInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw new DataValidationError(
          "Dữ liệu tạo công việc không hợp lệ.",
          parsedInput.error.issues,
        );
      }

      const db = resolveDb();
      const timestamp = nowIsoUtc();
      const id = parsedInput.data.id ?? createEntityId();

      const candidate: Task = {
        id,
        subjectId: parsedInput.data.subjectId ?? null,
        title: parsedInput.data.title,
        description: parsedInput.data.description ?? null,
        scheduledDate: parsedInput.data.scheduledDate,
        startTime: parsedInput.data.startTime ?? null,
        endTime: parsedInput.data.endTime ?? null,
        estimatedMinutes: parsedInput.data.estimatedMinutes,
        completedMinutes: parsedInput.data.completedMinutes ?? 0,
        status: parsedInput.data.status ?? "todo",
        priority: parsedInput.data.priority ?? "medium",
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const validated = taskSchema.safeParse(candidate);
      if (!validated.success) {
        throw new DataValidationError(
          "Bản ghi công việc không hợp lệ.",
          validated.error.issues,
        );
      }

      await db.transaction("rw", [db.tasks, db.subjects], async () => {
        const existing = await db.tasks.get(id);
        if (existing) {
          throw new DuplicateEntityError("Task", id);
        }

        if (validated.data.subjectId !== null) {
          const subject = await db.subjects.get(validated.data.subjectId);
          if (!subject) {
            throw new ForeignKeyReferenceError(
              `Subject "${validated.data.subjectId}" không tồn tại.`,
            );
          }
        }

        await db.tasks.add(validated.data);
      });

      return validated.data;
    },

    async update(id: EntityId, patch: UpdateTaskInput): Promise<Task> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Task ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const parsedPatch = updateTaskInputSchema.safeParse(patch);
      if (!parsedPatch.success) {
        throw new DataValidationError(
          "Dữ liệu cập nhật công việc không hợp lệ.",
          parsedPatch.error.issues,
        );
      }

      const db = resolveDb();
      let updatedTask!: Task;

      await db.transaction("rw", [db.tasks, db.subjects], async () => {
        const current = await db.tasks.get(parsedId.data);
        if (!current) {
          throw new EntityNotFoundError("Task", parsedId.data);
        }

        const merged: Task = {
          ...current,
          ...(parsedPatch.data.subjectId !== undefined
            ? { subjectId: parsedPatch.data.subjectId }
            : {}),
          ...(parsedPatch.data.title !== undefined
            ? { title: parsedPatch.data.title }
            : {}),
          ...(parsedPatch.data.description !== undefined
            ? { description: parsedPatch.data.description }
            : {}),
          ...(parsedPatch.data.scheduledDate !== undefined
            ? { scheduledDate: parsedPatch.data.scheduledDate }
            : {}),
          ...(parsedPatch.data.startTime !== undefined
            ? { startTime: parsedPatch.data.startTime }
            : {}),
          ...(parsedPatch.data.endTime !== undefined
            ? { endTime: parsedPatch.data.endTime }
            : {}),
          ...(parsedPatch.data.estimatedMinutes !== undefined
            ? { estimatedMinutes: parsedPatch.data.estimatedMinutes }
            : {}),
          ...(parsedPatch.data.completedMinutes !== undefined
            ? { completedMinutes: parsedPatch.data.completedMinutes }
            : {}),
          ...(parsedPatch.data.status !== undefined
            ? { status: parsedPatch.data.status }
            : {}),
          ...(parsedPatch.data.priority !== undefined
            ? { priority: parsedPatch.data.priority }
            : {}),
          updatedAt: nowIsoUtc(),
        };

        const validated = taskSchema.safeParse(merged);
        if (!validated.success) {
          throw new DataValidationError(
            "Bản ghi công việc sau cập nhật không hợp lệ.",
            validated.error.issues,
          );
        }

        if (validated.data.subjectId !== null) {
          const subject = await db.subjects.get(validated.data.subjectId);
          if (!subject) {
            throw new ForeignKeyReferenceError(
              `Subject "${validated.data.subjectId}" không tồn tại.`,
            );
          }
        }

        await db.tasks.put(validated.data);
        updatedTask = validated.data;
      });

      return updatedTask;
    },

    async remove(id: EntityId): Promise<void> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Task ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const db = resolveDb();
      await db.transaction("rw", [db.tasks, db.pomodoro_sessions], async () => {
        await db.pomodoro_sessions
          .where("taskId")
          .equals(parsedId.data)
          .modify({ taskId: null });
        await db.tasks.delete(parsedId.data);
      });
    },
  };
}

export const tasksRepository = createTasksRepository();
