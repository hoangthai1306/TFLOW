import { getLocalDb, type TflowDatabase } from "@/lib/db/database";
import {
  DataValidationError,
  DuplicateEntityError,
  EntityNotFoundError,
} from "@/lib/db/errors";
import { nowIsoUtc } from "@/lib/domain/date-time";
import { createEntityId } from "@/lib/domain/id";
import type {
  CreateSubjectInput,
  EntityId,
  Subject,
  UpdateSubjectInput,
} from "@/lib/domain/types";
import {
  createSubjectInputSchema,
  entityIdSchema,
  subjectSchema,
  updateSubjectInputSchema,
} from "@/lib/validation/schemas";

export interface SubjectUsageCounts {
  taskCount: number;
  sessionCount: number;
}

export function createSubjectsRepository(
  resolveDb: () => TflowDatabase = getLocalDb,
) {
  return {
    async listAll(): Promise<Subject[]> {
      const db = resolveDb();
      return db.subjects.orderBy("createdAt").toArray();
    },

    async getById(id: EntityId): Promise<Subject | undefined> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Subject ID không hợp lệ.",
          parsedId.error.issues,
        );
      }
      const db = resolveDb();
      return db.subjects.get(parsedId.data);
    },

    async getUsageCounts(id: EntityId): Promise<SubjectUsageCounts> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Subject ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const db = resolveDb();
      let taskCount = 0;
      let sessionCount = 0;

      await db.transaction("r", [db.tasks, db.pomodoro_sessions], async () => {
        taskCount = await db.tasks
          .where("subjectId")
          .equals(parsedId.data)
          .count();
        sessionCount = await db.pomodoro_sessions
          .where("subjectId")
          .equals(parsedId.data)
          .count();
      });

      return { taskCount, sessionCount };
    },

    async create(input: CreateSubjectInput): Promise<Subject> {
      const parsedInput = createSubjectInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw new DataValidationError(
          "Dữ liệu tạo môn học không hợp lệ.",
          parsedInput.error.issues,
        );
      }

      const db = resolveDb();
      const timestamp = nowIsoUtc();
      const id = parsedInput.data.id ?? createEntityId();

      const candidate: Subject = {
        id,
        name: parsedInput.data.name,
        color: parsedInput.data.color,
        icon: parsedInput.data.icon ?? null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const validated = subjectSchema.safeParse(candidate);
      if (!validated.success) {
        throw new DataValidationError(
          "Bản ghi môn học không hợp lệ.",
          validated.error.issues,
        );
      }

      await db.transaction("rw", db.subjects, async () => {
        const existing = await db.subjects.get(id);
        if (existing) {
          throw new DuplicateEntityError("Subject", id);
        }
        await db.subjects.add(validated.data);
      });

      return validated.data;
    },

    async update(id: EntityId, patch: UpdateSubjectInput): Promise<Subject> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Subject ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const parsedPatch = updateSubjectInputSchema.safeParse(patch);
      if (!parsedPatch.success) {
        throw new DataValidationError(
          "Dữ liệu cập nhật môn học không hợp lệ.",
          parsedPatch.error.issues,
        );
      }

      const db = resolveDb();
      let updatedSubject!: Subject;

      await db.transaction("rw", db.subjects, async () => {
        const current = await db.subjects.get(parsedId.data);
        if (!current) {
          throw new EntityNotFoundError("Subject", parsedId.data);
        }

        const merged: Subject = {
          ...current,
          ...(parsedPatch.data.name !== undefined
            ? { name: parsedPatch.data.name }
            : {}),
          ...(parsedPatch.data.color !== undefined
            ? { color: parsedPatch.data.color }
            : {}),
          ...(parsedPatch.data.icon !== undefined
            ? { icon: parsedPatch.data.icon }
            : {}),
          updatedAt: nowIsoUtc(),
        };

        const validated = subjectSchema.safeParse(merged);
        if (!validated.success) {
          throw new DataValidationError(
            "Bản ghi môn học sau cập nhật không hợp lệ.",
            validated.error.issues,
          );
        }

        await db.subjects.put(validated.data);
        updatedSubject = validated.data;
      });

      return updatedSubject;
    },

    async remove(id: EntityId): Promise<void> {
      const parsedId = entityIdSchema.safeParse(id);
      if (!parsedId.success) {
        throw new DataValidationError(
          "Subject ID không hợp lệ.",
          parsedId.error.issues,
        );
      }

      const db = resolveDb();
      await db.transaction(
        "rw",
        [db.subjects, db.tasks, db.pomodoro_sessions],
        async () => {
          const updatedAt = nowIsoUtc();
          await db.tasks
            .where("subjectId")
            .equals(parsedId.data)
            .modify({ subjectId: null, updatedAt });
          await db.pomodoro_sessions
            .where("subjectId")
            .equals(parsedId.data)
            .modify({ subjectId: null });
          await db.subjects.delete(parsedId.data);
        },
      );
    },
  };
}

export const subjectsRepository = createSubjectsRepository();
