import { z } from "zod";
import {
  clockTimeToMinutes,
  isValidCalendarDate,
  isValidClockTime,
  isValidIanaTimezone,
  isValidIsoUtcTimestamp,
} from "@/lib/domain/date-time";
import { isValidUuid } from "@/lib/domain/id";
import { SUBJECT_ICON_NAMES } from "@/lib/domain/subject-presets";
import {
  BACKUP_APP_NAME,
  BACKUP_SCHEMA_VERSION,
  SETTINGS_SINGLETON_ID,
} from "@/lib/domain/types";

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const entityIdSchema = z
  .string()
  .refine(isValidUuid, { message: "ID phải là chuỗi UUID hợp lệ." });

export const isoUtcTimestampSchema = z.string().refine(isValidIsoUtcTimestamp, {
  message: "Timestamp phải ở định dạng ISO 8601 UTC (kết thúc bằng Z).",
});

export const calendarDateSchema = z.string().refine(isValidCalendarDate, {
  message: "Ngày phải là ngày lịch hợp lệ theo định dạng YYYY-MM-DD.",
});

export const clockTimeSchema = z.string().refine(isValidClockTime, {
  message: "Giờ phải theo định dạng 24 giờ HH:mm (00:00–23:59).",
});

export const hexColorSchema = z.string().regex(HEX_COLOR_REGEX, {
  message: "Màu sắc phải ở định dạng mã hex #RRGGBB.",
});

export const ianaTimezoneSchema = z.string().refine(isValidIanaTimezone, {
  message: "Múi giờ IANA không hợp lệ.",
});

export const taskStatusSchema = z.enum(["todo", "in_progress", "done"]);
export const taskPrioritySchema = z.enum(["low", "medium", "high"]);
export const pomodoroSessionTypeSchema = z.enum([
  "focus",
  "short_break",
  "long_break",
]);
export const pomodoroSessionStatusSchema = z.enum([
  "running",
  "paused",
  "completed",
  "cancelled",
]);

/* -------------------- Subject Schemas -------------------- */

export const subjectNameSchema = z
  .string()
  .trim()
  .min(1, "Tên môn học không được để trống.")
  .max(80, "Tên môn học không được vượt quá 80 ký tự.");

export const subjectIconSchema = z.enum(SUBJECT_ICON_NAMES, {
  message: "Biểu tượng môn học không thuộc danh sách hỗ trợ.",
});

export const subjectSchema = z.object({
  id: entityIdSchema,
  name: subjectNameSchema,
  color: hexColorSchema,
  icon: subjectIconSchema.nullable(),
  createdAt: isoUtcTimestampSchema,
  updatedAt: isoUtcTimestampSchema,
});

export const createSubjectInputSchema = z.object({
  id: entityIdSchema.optional(),
  name: subjectNameSchema,
  color: hexColorSchema,
  icon: subjectIconSchema.nullable().optional(),
});

export const updateSubjectInputSchema = z
  .object({
    name: subjectNameSchema,
    color: hexColorSchema,
    icon: subjectIconSchema.nullable(),
  })
  .partial();

/* -------------------- Task Schemas -------------------- */

function validateTaskTimeRange(
  value: { startTime?: string | null; endTime?: string | null },
  ctx: z.RefinementCtx,
) {
  if (value.startTime && value.endTime) {
    if (
      clockTimeToMinutes(value.endTime) <= clockTimeToMinutes(value.startTime)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "Giờ kết thúc phải sau giờ bắt đầu.",
      });
    }
  }
}

export const taskTitleSchema = z
  .string()
  .trim()
  .min(1, "Tiêu đề công việc không được để trống.")
  .max(160, "Tiêu đề công việc không được vượt quá 160 ký tự.");

export const taskDescriptionSchema = z
  .string()
  .trim()
  .max(2000, "Mô tả công việc không được vượt quá 2000 ký tự.")
  .nullable();

export const taskEstimatedMinutesSchema = z
  .number({ message: "Thời lượng dự kiến phải là số." })
  .int("Thời lượng dự kiến phải là số nguyên.")
  .min(1, "Thời lượng dự kiến phải lớn hơn 0.")
  .max(1440, "Thời lượng dự kiến không được vượt quá 1440 phút.");

export const taskSchema = z
  .object({
    id: entityIdSchema,
    subjectId: entityIdSchema.nullable(),
    title: taskTitleSchema,
    description: taskDescriptionSchema,
    scheduledDate: calendarDateSchema,
    startTime: clockTimeSchema.nullable(),
    endTime: clockTimeSchema.nullable(),
    estimatedMinutes: taskEstimatedMinutesSchema,
    completedMinutes: z.number().min(0).max(100_000),
    status: taskStatusSchema,
    priority: taskPrioritySchema,
    createdAt: isoUtcTimestampSchema,
    updatedAt: isoUtcTimestampSchema,
  })
  .superRefine(validateTaskTimeRange);

export const createTaskInputSchema = z
  .object({
    id: entityIdSchema.optional(),
    subjectId: entityIdSchema.nullable().optional(),
    title: taskTitleSchema,
    description: taskDescriptionSchema.optional(),
    scheduledDate: calendarDateSchema,
    startTime: clockTimeSchema.nullable().optional(),
    endTime: clockTimeSchema.nullable().optional(),
    estimatedMinutes: taskEstimatedMinutesSchema,
    completedMinutes: z.number().min(0).max(100_000).optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
  })
  .superRefine(validateTaskTimeRange);

export const updateTaskInputSchema = z
  .object({
    subjectId: entityIdSchema.nullable(),
    title: taskTitleSchema,
    description: taskDescriptionSchema,
    scheduledDate: calendarDateSchema,
    startTime: clockTimeSchema.nullable(),
    endTime: clockTimeSchema.nullable(),
    estimatedMinutes: taskEstimatedMinutesSchema,
    completedMinutes: z.number().min(0).max(100_000),
    status: taskStatusSchema,
    priority: taskPrioritySchema,
  })
  .partial()
  .superRefine(validateTaskTimeRange);

/* -------------------- Pomodoro Session Schemas -------------------- */

function validateSessionInvariants(
  value: {
    completed: boolean;
    status: "running" | "paused" | "completed" | "cancelled";
    startedAt: string;
    endedAt: string | null;
    pausedAt: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if (value.completed && value.endedAt === null) {
    ctx.addIssue({
      code: "custom",
      path: ["endedAt"],
      message: "Phiên đã hoàn thành bắt buộc phải có endedAt.",
    });
  }

  if (value.completed && value.status !== "completed") {
    ctx.addIssue({
      code: "custom",
      path: ["status"],
      message: "Phiên có completed=true phải có status='completed'.",
    });
  }

  if (!value.completed && value.status === "completed") {
    ctx.addIssue({
      code: "custom",
      path: ["completed"],
      message: "Phiên có status='completed' phải có completed=true.",
    });
  }

  if (value.status === "paused" && value.pausedAt === null) {
    ctx.addIssue({
      code: "custom",
      path: ["pausedAt"],
      message: "Phiên đang tạm dừng phải ghi nhận thời điểm pausedAt.",
    });
  }

  if (
    value.endedAt !== null &&
    Date.parse(value.endedAt) < Date.parse(value.startedAt)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["endedAt"],
      message: "Thời điểm kết thúc không được nhỏ hơn thời điểm bắt đầu.",
    });
  }
}

export const pomodoroSessionSchema = z
  .object({
    id: entityIdSchema,
    taskId: entityIdSchema.nullable(),
    subjectId: entityIdSchema.nullable(),
    type: pomodoroSessionTypeSchema,
    status: pomodoroSessionStatusSchema,
    plannedMinutes: z.number().int().min(1).max(240),
    actualMinutes: z.number().min(0).max(1440),
    startedAt: isoUtcTimestampSchema,
    pausedAt: isoUtcTimestampSchema.nullable(),
    totalPausedMs: z.number().int().min(0),
    endedAt: isoUtcTimestampSchema.nullable(),
    completed: z.boolean(),
    createdAt: isoUtcTimestampSchema,
  })
  .superRefine(validateSessionInvariants);

export const createPomodoroSessionInputSchema = z.object({
  id: entityIdSchema.optional(),
  taskId: entityIdSchema.nullable().optional(),
  subjectId: entityIdSchema.nullable().optional(),
  type: pomodoroSessionTypeSchema,
  status: pomodoroSessionStatusSchema.optional(),
  plannedMinutes: z.number().int().min(1).max(240),
  actualMinutes: z.number().min(0).max(1440).optional(),
  startedAt: isoUtcTimestampSchema.optional(),
  pausedAt: isoUtcTimestampSchema.nullable().optional(),
  totalPausedMs: z.number().int().min(0).optional(),
  endedAt: isoUtcTimestampSchema.nullable().optional(),
  completed: z.boolean().optional(),
});

export const updatePomodoroSessionInputSchema = z
  .object({
    taskId: entityIdSchema.nullable(),
    subjectId: entityIdSchema.nullable(),
    status: pomodoroSessionStatusSchema,
    actualMinutes: z.number().min(0).max(1440),
    pausedAt: isoUtcTimestampSchema.nullable(),
    totalPausedMs: z.number().int().min(0),
    endedAt: isoUtcTimestampSchema.nullable(),
    completed: z.boolean(),
  })
  .partial();

/* -------------------- Settings Schemas -------------------- */

const focusMinutesFieldSchema = z
  .number({ message: "Thời lượng Focus phải là số nguyên." })
  .int("Thời lượng Focus phải là số nguyên.")
  .min(1, "Thời lượng Focus tối thiểu là 1 phút.")
  .max(240, "Thời lượng Focus tối đa là 240 phút.");

const shortBreakMinutesFieldSchema = z
  .number({ message: "Thời lượng nghỉ ngắn phải là số nguyên." })
  .int("Thời lượng nghỉ ngắn phải là số nguyên.")
  .min(1, "Thời lượng nghỉ ngắn tối thiểu là 1 phút.")
  .max(120, "Thời lượng nghỉ ngắn tối đa là 120 phút.");

const longBreakMinutesFieldSchema = z
  .number({ message: "Thời lượng nghỉ dài phải là số nguyên." })
  .int("Thời lượng nghỉ dài phải là số nguyên.")
  .min(1, "Thời lượng nghỉ dài tối thiểu là 1 phút.")
  .max(180, "Thời lượng nghỉ dài tối đa là 180 phút.");

const dailyGoalMinutesFieldSchema = z
  .number({ message: "Mục tiêu ngày phải là số nguyên." })
  .int("Mục tiêu ngày phải là số nguyên.")
  .min(1, "Mục tiêu ngày tối thiểu là 1 phút.")
  .max(1440, "Mục tiêu ngày tối đa là 1440 phút (24 giờ).");

export const themeModeSchema = z.enum(["light", "dark"], {
  message: "Chế độ giao diện phải là light hoặc dark.",
});

export const settingsSchema = z.object({
  focusMinutes: focusMinutesFieldSchema,
  shortBreakMinutes: shortBreakMinutesFieldSchema,
  longBreakMinutes: longBreakMinutesFieldSchema,
  dailyGoalMinutes: dailyGoalMinutesFieldSchema,
  timezone: ianaTimezoneSchema,
  theme: themeModeSchema.default("light"),
  updatedAt: isoUtcTimestampSchema,
});

export const settingsRecordSchema = settingsSchema.extend({
  id: z.literal(SETTINGS_SINGLETON_ID),
});

export const updateSettingsInputSchema = z
  .object({
    focusMinutes: focusMinutesFieldSchema,
    shortBreakMinutes: shortBreakMinutesFieldSchema,
    longBreakMinutes: longBreakMinutesFieldSchema,
    dailyGoalMinutes: dailyGoalMinutesFieldSchema,
    timezone: ianaTimezoneSchema,
    theme: themeModeSchema,
  })
  .partial();

/* -------------------- Backup Envelope Schema -------------------- */

function findDuplicateIds(items: readonly { id: string }[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) {
      duplicates.add(item.id);
    }
    seen.add(item.id);
  }
  return Array.from(duplicates);
}

export const backupEnvelopeSchema = z
  .object({
    schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
    exportedAt: isoUtcTimestampSchema,
    appName: z.literal(BACKUP_APP_NAME),
    data: z.object({
      subjects: z.array(subjectSchema),
      tasks: z.array(taskSchema),
      pomodoroSessions: z.array(pomodoroSessionSchema),
      settings: settingsSchema,
    }),
  })
  .superRefine((envelope, ctx) => {
    const duplicateSubjects = findDuplicateIds(envelope.data.subjects);
    if (duplicateSubjects.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["data", "subjects"],
        message: `File backup chứa subject ID bị trùng: ${duplicateSubjects.join(", ")}.`,
      });
    }

    const duplicateTasks = findDuplicateIds(envelope.data.tasks);
    if (duplicateTasks.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["data", "tasks"],
        message: `File backup chứa task ID bị trùng: ${duplicateTasks.join(", ")}.`,
      });
    }

    const duplicateSessions = findDuplicateIds(envelope.data.pomodoroSessions);
    if (duplicateSessions.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["data", "pomodoroSessions"],
        message: `File backup chứa pomodoroSession ID bị trùng: ${duplicateSessions.join(", ")}.`,
      });
    }
  });
