import {
  detectSystemTimezone,
  nowIsoUtc,
  toCalendarDateInTimezone,
} from "@/lib/domain/date-time";
import type {
  CalendarDateString,
  ClockTimeString,
  TaskPriority,
  TaskStatus,
} from "@/lib/domain/types";

export interface TaskStatusOption {
  value: TaskStatus;
  label: string;
}

export const TASK_STATUS_OPTIONS: readonly TaskStatusOption[] = [
  { value: "todo", label: "Cần làm" },
  { value: "in_progress", label: "Đang làm" },
  { value: "done", label: "Hoàn thành" },
] as const;

export interface TaskPriorityOption {
  value: TaskPriority;
  label: string;
}

export const TASK_PRIORITY_OPTIONS: readonly TaskPriorityOption[] = [
  { value: "low", label: "Thấp" },
  { value: "medium", label: "Trung bình" },
  { value: "high", label: "Cao" },
] as const;

export const DEFAULT_TASK_ESTIMATED_MINUTES = 50;

export function getTaskStatusLabel(status: TaskStatus): string {
  return (
    TASK_STATUS_OPTIONS.find((item) => item.value === status)?.label ?? status
  );
}

export function getTaskPriorityLabel(priority: TaskPriority): string {
  return (
    TASK_PRIORITY_OPTIONS.find((item) => item.value === priority)?.label ??
    priority
  );
}

export function formatTaskTimeRange(
  startTime: ClockTimeString | null,
  endTime: ClockTimeString | null,
): string | null {
  if (startTime && endTime) {
    return `${startTime} – ${endTime}`;
  }
  if (startTime) {
    return `Từ ${startTime}`;
  }
  if (endTime) {
    return `Đến ${endTime}`;
  }
  return null;
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} phút`;
  }
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (remainder === 0) {
    return `${hours} giờ`;
  }
  return `${hours}g ${remainder}p`;
}

export function getTodayCalendarDate(
  timezone: string = detectSystemTimezone(),
): CalendarDateString {
  return toCalendarDateInTimezone(nowIsoUtc(), timezone);
}
