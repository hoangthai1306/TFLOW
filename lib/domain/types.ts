/**
 * Core domain types for TFLOW (Local-only Single-user Desktop Study App).
 *
 * Timestamp & Date Conventions (DEC-009):
 * - Instant timestamps (`createdAt`, `updatedAt`, `startedAt`, `pausedAt`, `endedAt`, `exportedAt`):
 *   ISO 8601 UTC strings (`YYYY-MM-DDTHH:mm:ss.sssZ`).
 * - Calendar dates (`scheduledDate`):
 *   Timezone-independent local calendar date strings (`YYYY-MM-DD`).
 * - Wall-clock times (`startTime`, `endTime`):
 *   24-hour `HH:mm` strings (`00:00`–`23:59`).
 * - Entity primary keys (`id`):
 *   RFC 4122 UUID strings generated via `crypto.randomUUID()` (except singleton settings row `"default"`).
 */

import type { SubjectIconName } from "@/lib/domain/subject-presets";

export type EntityId = string;
export type IsoUtcTimestamp = string;
export type CalendarDateString = string;
export type ClockTimeString = string;

export const SETTINGS_SINGLETON_ID = "default" as const;
export const BACKUP_SCHEMA_VERSION = 1 as const;
export const BACKUP_APP_NAME = "TFLOW" as const;

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";

export type PomodoroSessionType = "focus" | "short_break" | "long_break";
export type PomodoroSessionStatus =
  "running" | "paused" | "completed" | "cancelled";

export interface Subject {
  id: EntityId;
  name: string;
  color: string;
  icon: SubjectIconName | null;
  createdAt: IsoUtcTimestamp;
  updatedAt: IsoUtcTimestamp;
}

export interface CreateSubjectInput {
  id?: EntityId;
  name: string;
  color: string;
  icon?: SubjectIconName | null;
}

export interface UpdateSubjectInput {
  name?: string;
  color?: string;
  icon?: SubjectIconName | null;
}

export interface Task {
  id: EntityId;
  subjectId: EntityId | null;
  title: string;
  description: string | null;
  scheduledDate: CalendarDateString;
  startTime: ClockTimeString | null;
  endTime: ClockTimeString | null;
  estimatedMinutes: number;
  completedMinutes: number;
  status: TaskStatus;
  priority: TaskPriority;
  createdAt: IsoUtcTimestamp;
  updatedAt: IsoUtcTimestamp;
}

export interface CreateTaskInput {
  id?: EntityId;
  subjectId?: EntityId | null;
  title: string;
  description?: string | null;
  scheduledDate: CalendarDateString;
  startTime?: ClockTimeString | null;
  endTime?: ClockTimeString | null;
  estimatedMinutes: number;
  completedMinutes?: number;
  status?: TaskStatus;
  priority?: TaskPriority;
}

export interface UpdateTaskInput {
  subjectId?: EntityId | null;
  title?: string;
  description?: string | null;
  scheduledDate?: CalendarDateString;
  startTime?: ClockTimeString | null;
  endTime?: ClockTimeString | null;
  estimatedMinutes?: number;
  completedMinutes?: number;
  status?: TaskStatus;
  priority?: TaskPriority;
}

export interface PomodoroSession {
  id: EntityId;
  taskId: EntityId | null;
  subjectId: EntityId | null;
  type: PomodoroSessionType;
  status: PomodoroSessionStatus;
  plannedMinutes: number;
  actualMinutes: number;
  startedAt: IsoUtcTimestamp;
  pausedAt: IsoUtcTimestamp | null;
  totalPausedMs: number;
  endedAt: IsoUtcTimestamp | null;
  completed: boolean;
  createdAt: IsoUtcTimestamp;
}

export interface CreatePomodoroSessionInput {
  id?: EntityId;
  taskId?: EntityId | null;
  subjectId?: EntityId | null;
  type: PomodoroSessionType;
  status?: PomodoroSessionStatus;
  plannedMinutes: number;
  actualMinutes?: number;
  startedAt?: IsoUtcTimestamp;
  pausedAt?: IsoUtcTimestamp | null;
  totalPausedMs?: number;
  endedAt?: IsoUtcTimestamp | null;
  completed?: boolean;
}

export interface UpdatePomodoroSessionInput {
  taskId?: EntityId | null;
  subjectId?: EntityId | null;
  status?: PomodoroSessionStatus;
  actualMinutes?: number;
  pausedAt?: IsoUtcTimestamp | null;
  totalPausedMs?: number;
  endedAt?: IsoUtcTimestamp | null;
  completed?: boolean;
}

export type ThemeMode = "light" | "dark";

export const DEFAULT_SETTINGS_VALUES = {
  focusMinutes: 50,
  shortBreakMinutes: 10,
  longBreakMinutes: 15,
  dailyGoalMinutes: 120,
  theme: "light" as ThemeMode,
} as const;

export const LEGACY_DEFAULT_SETTINGS_VALUES = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  dailyGoalMinutes: 120,
} as const;

export interface Settings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  dailyGoalMinutes: number;
  timezone: string;
  theme: ThemeMode;
  updatedAt: IsoUtcTimestamp;
}

export interface SettingsRecord extends Settings {
  id: typeof SETTINGS_SINGLETON_ID;
}

export interface UpdateSettingsInput {
  focusMinutes?: number;
  shortBreakMinutes?: number;
  longBreakMinutes?: number;
  dailyGoalMinutes?: number;
  timezone?: string;
  theme?: ThemeMode;
}

export interface TflowBackupData {
  subjects: Subject[];
  tasks: Task[];
  pomodoroSessions: PomodoroSession[];
  settings: Settings;
}

export interface TflowBackupEnvelope {
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: IsoUtcTimestamp;
  appName: typeof BACKUP_APP_NAME;
  data: TflowBackupData;
}
