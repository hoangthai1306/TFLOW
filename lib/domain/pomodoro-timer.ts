import { toCalendarDateInTimezone } from "@/lib/domain/date-time";
import type {
  CalendarDateString,
  IsoUtcTimestamp,
  PomodoroSession,
  PomodoroSessionType,
  Settings,
} from "@/lib/domain/types";

export const POMODOROS_PER_LONG_BREAK = 4;

export type DerivedTimerStatus =
  "idle" | "running" | "paused" | "expired" | "completed" | "cancelled";

export type TimerSessionLike = Pick<
  PomodoroSession,
  | "type"
  | "status"
  | "plannedMinutes"
  | "actualMinutes"
  | "startedAt"
  | "pausedAt"
  | "totalPausedMs"
  | "endedAt"
  | "completed"
>;

export function getPlannedMinutesForMode(
  mode: PomodoroSessionType,
  settings: Pick<
    Settings,
    "focusMinutes" | "shortBreakMinutes" | "longBreakMinutes"
  >,
): number {
  switch (mode) {
    case "focus":
      return settings.focusMinutes;
    case "short_break":
      return settings.shortBreakMinutes;
    case "long_break":
      return settings.longBreakMinutes;
  }
}

function parseTimestampOrThrow(value: IsoUtcTimestamp, label: string): number {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid ${label} timestamp: "${value}".`);
  }
  return parsed;
}

function getReferenceMs(
  session: TimerSessionLike,
  nowIso: IsoUtcTimestamp,
): number {
  if (
    (session.status === "completed" || session.status === "cancelled") &&
    session.endedAt !== null
  ) {
    return parseTimestampOrThrow(session.endedAt, "endedAt");
  }
  return parseTimestampOrThrow(nowIso, "nowIso");
}

/**
 * Total paused duration in milliseconds, including any ongoing pause interval.
 */
export function getPausedDurationMs(
  session: TimerSessionLike,
  nowIso: IsoUtcTimestamp,
): number {
  const refMs = getReferenceMs(session, nowIso);
  const basePausedMs = Math.max(0, session.totalPausedMs);

  if (session.status === "paused" && session.pausedAt !== null) {
    const pausedAtMs = parseTimestampOrThrow(session.pausedAt, "pausedAt");
    return basePausedMs + Math.max(0, refMs - pausedAtMs);
  }

  return basePausedMs;
}

export function getPausedDurationSeconds(
  session: TimerSessionLike,
  nowIso: IsoUtcTimestamp,
): number {
  return Math.floor(getPausedDurationMs(session, nowIso) / 1000);
}

/**
 * Active elapsed time in milliseconds derived strictly from timestamps:
 * elapsed = referenceTime - startedAt - totalPausedDuration
 */
export function getElapsedFocusMs(
  session: TimerSessionLike,
  nowIso: IsoUtcTimestamp,
): number {
  const startMs = parseTimestampOrThrow(session.startedAt, "startedAt");
  const refMs = getReferenceMs(session, nowIso);
  const totalPausedMs = getPausedDurationMs(session, nowIso);

  return Math.max(0, refMs - startMs - totalPausedMs);
}

export function getElapsedFocusSeconds(
  session: TimerSessionLike,
  nowIso: IsoUtcTimestamp,
): number {
  return Math.floor(getElapsedFocusMs(session, nowIso) / 1000);
}

export function getRemainingMs(
  session: TimerSessionLike,
  nowIso: IsoUtcTimestamp,
): number {
  if (session.plannedMinutes <= 0) {
    return 0;
  }
  if (session.status === "completed" || session.status === "cancelled") {
    return 0;
  }

  const plannedMs = session.plannedMinutes * 60_000;
  const elapsedMs = getElapsedFocusMs(session, nowIso);
  return Math.max(0, plannedMs - elapsedMs);
}

export function getRemainingSeconds(
  session: TimerSessionLike,
  nowIso: IsoUtcTimestamp,
): number {
  return Math.ceil(getRemainingMs(session, nowIso) / 1000);
}

/**
 * Computes actualMinutes from timestamps with consistent 2-decimal rounding.
 * Caps at plannedMinutes by default so a laptop sleep / closed tab past
 * expiration never over-counts study time beyond the planned session length.
 */
export function computeActualMinutesFromTimestamp(
  session: TimerSessionLike,
  endedAtIso: IsoUtcTimestamp,
  options: { capAtPlanned?: boolean } = {},
): number {
  if (session.plannedMinutes <= 0) {
    return 0;
  }

  const startMs = parseTimestampOrThrow(session.startedAt, "startedAt");
  const endMs = parseTimestampOrThrow(endedAtIso, "endedAt");
  const basePausedMs = Math.max(0, session.totalPausedMs);
  const ongoingPauseMs =
    session.status === "paused" && session.pausedAt !== null
      ? Math.max(0, endMs - parseTimestampOrThrow(session.pausedAt, "pausedAt"))
      : 0;

  const rawElapsedMs = Math.max(
    0,
    endMs - startMs - basePausedMs - ongoingPauseMs,
  );
  const capAtPlanned = options.capAtPlanned ?? true;
  const effectiveMs = capAtPlanned
    ? Math.min(rawElapsedMs, session.plannedMinutes * 60_000)
    : rawElapsedMs;

  return Math.round((effectiveMs / 60_000) * 100) / 100;
}

export function getSessionStatus(
  session: TimerSessionLike | null | undefined,
  nowIso: IsoUtcTimestamp,
): DerivedTimerStatus {
  if (!session) {
    return "idle";
  }
  if (session.status === "completed" || session.completed) {
    return "completed";
  }
  if (session.status === "cancelled") {
    return "cancelled";
  }
  if (session.status === "paused") {
    return "paused";
  }
  return getRemainingMs(session, nowIso) === 0 ? "expired" : "running";
}

export function canCompleteSession(
  session: Pick<PomodoroSession, "status" | "completed"> | null | undefined,
): boolean {
  if (!session || session.completed) {
    return false;
  }
  return session.status === "running" || session.status === "paused";
}

export function getNextRecommendedMode(
  completedFocusCount: number,
): PomodoroSessionType {
  if (
    completedFocusCount > 0 &&
    completedFocusCount % POMODOROS_PER_LONG_BREAK === 0
  ) {
    return "long_break";
  }
  return "short_break";
}

export function formatCountdown(remainingSeconds: number): string {
  const safeSeconds = Number.isFinite(remainingSeconds)
    ? Math.max(0, Math.floor(remainingSeconds))
    : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function countCompletedFocusSessionsOnDate(
  sessions: readonly Pick<
    PomodoroSession,
    "type" | "completed" | "startedAt" | "endedAt"
  >[],
  targetDate: CalendarDateString,
  timezone: string,
): number {
  let count = 0;
  for (const session of sessions) {
    if (session.type !== "focus" || !session.completed) {
      continue;
    }
    const referenceIso = session.endedAt ?? session.startedAt;
    if (toCalendarDateInTimezone(referenceIso, timezone) === targetDate) {
      count += 1;
    }
  }
  return count;
}
