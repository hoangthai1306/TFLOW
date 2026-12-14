import type { IsoUtcTimestamp, PomodoroSession } from "@/lib/domain/types";

export interface SessionTimingSnapshot {
  startedAt: IsoUtcTimestamp;
  plannedMinutes: number;
  pausedAt: IsoUtcTimestamp | null;
  totalPausedMs: number;
}

export interface ComputedTimerProgress {
  elapsedMs: number;
  remainingMs: number;
  actualMinutes: number;
  isFinished: boolean;
}

/**
 * Pure timestamp-based timer calculation (ARCHITECTURE.md):
 * elapsed = now - startedAt - totalPausedDuration
 * remaining = plannedDuration - elapsed
 */
export function computeSessionTiming(
  snapshot: SessionTimingSnapshot,
  nowIso: IsoUtcTimestamp,
): ComputedTimerProgress {
  const startMs = Date.parse(snapshot.startedAt);
  const nowMs = Date.parse(nowIso);

  if (Number.isNaN(startMs) || Number.isNaN(nowMs)) {
    throw new Error("Invalid timestamp passed to computeSessionTiming.");
  }

  const activePauseMs =
    snapshot.pausedAt !== null
      ? Math.max(0, nowMs - Date.parse(snapshot.pausedAt))
      : 0;

  const totalPausedDuration =
    Math.max(0, snapshot.totalPausedMs) + activePauseMs;
  const plannedMs = Math.max(0, snapshot.plannedMinutes) * 60_000;
  const rawElapsedMs = Math.max(0, nowMs - startMs - totalPausedDuration);
  const remainingMs = Math.max(0, plannedMs - rawElapsedMs);

  return {
    elapsedMs: rawElapsedMs,
    remainingMs,
    actualMinutes: Math.round((rawElapsedMs / 60_000) * 100) / 100,
    isFinished: remainingMs === 0,
  };
}

/**
 * Sums study minutes strictly from completed focus sessions.
 * Break sessions and incomplete/cancelled sessions never count toward study time (DEC-002).
 */
export function calculateCompletedFocusMinutes(
  sessions: readonly Pick<
    PomodoroSession,
    "type" | "completed" | "actualMinutes"
  >[],
): number {
  let total = 0;
  for (const session of sessions) {
    if (session.type === "focus" && session.completed) {
      total += Math.max(0, session.actualMinutes);
    }
  }
  return Math.round(total * 100) / 100;
}
