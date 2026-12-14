"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import {
  ErrorState,
  FOCUS_RING_CLASSES,
  LoadingState,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";
import {
  pomodoroSessionsRepository,
  settingsRepository,
  subjectsRepository,
  tasksRepository,
} from "@/lib/db";
import { nowIsoUtc, toCalendarDateInTimezone } from "@/lib/domain/date-time";
import {
  countCompletedFocusSessionsOnDate,
  formatCountdown,
  getElapsedFocusSeconds,
  getNextRecommendedMode,
  getPausedDurationSeconds,
  getPlannedMinutesForMode,
  getRemainingMs,
  getRemainingSeconds,
  getSessionStatus,
  POMODOROS_PER_LONG_BREAK,
} from "@/lib/domain/pomodoro-timer";
import type {
  IsoUtcTimestamp,
  PomodoroSession,
  PomodoroSessionType,
  Settings,
  Subject,
  Task,
} from "@/lib/domain/types";

type SessionsPort = Pick<
  typeof pomodoroSessionsRepository,
  | "getActiveSession"
  | "listCompletedFocus"
  | "create"
  | "pauseSession"
  | "resumeSession"
  | "completeSession"
  | "cancelSession"
>;

type SettingsPort = Pick<typeof settingsRepository, "get">;
type TasksPort = Pick<typeof tasksRepository, "listAll">;
type SubjectsPort = Pick<typeof subjectsRepository, "listAll">;

export interface FocusTimerProps {
  sessionsRepo?: SessionsPort;
  settingsRepo?: SettingsPort;
  tasksRepo?: TasksPort;
  subjectsRepo?: SubjectsPort;
  nowProvider?: () => IsoUtcTimestamp;
  tickIntervalMs?: number;
}

const MODE_META: Record<
  PomodoroSessionType,
  { label: string; activeBadge: string; description: string }
> = {
  focus: {
    label: "Focus",
    activeBadge: "Đang tập trung",
    description:
      "Thời gian tập trung sâu được ghi nhận vào tiến độ task và thống kê học tập.",
  },
  short_break: {
    label: "Short break",
    activeBadge: "Đang short break",
    description:
      "Short break giữa các session. Thời gian nghỉ không cộng vào tổng giờ học.",
  },
  long_break: {
    label: "Long break",
    activeBadge: "Đang long break",
    description:
      "Long break sau mỗi chu kỳ 4 session hoàn thành. Không cộng vào tổng giờ học.",
  },
};

const MODE_ORDER: readonly PomodoroSessionType[] = [
  "focus",
  "short_break",
  "long_break",
];

function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function FocusTimer({
  sessionsRepo = pomodoroSessionsRepository,
  settingsRepo = settingsRepository,
  tasksRepo = tasksRepository,
  subjectsRepo = subjectsRepository,
  nowProvider = nowIsoUtc,
  tickIntervalMs = 500,
}: FocusTimerProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const [settings, setSettings] = useState<Settings | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [activeSession, setActiveSession] = useState<PomodoroSession | null>(
    null,
  );
  const [lastEndedSession, setLastEndedSession] =
    useState<PomodoroSession | null>(null);
  const [completedFocusToday, setCompletedFocusToday] = useState(0);

  const [selectedMode, setSelectedMode] =
    useState<PomodoroSessionType>("focus");
  const [selectedTaskId, setSelectedTaskId] = useState<string>("");
  const [nowIso, setNowIso] = useState<IsoUtcTimestamp>(() => nowProvider());
  const [reloadNonce, setReloadNonce] = useState(0);

  const completingSessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const [loadedSettings, loadedTasks, loadedSubjects, completedFocus] =
          await Promise.all([
            settingsRepo.get(),
            tasksRepo.listAll(),
            subjectsRepo.listAll(),
            sessionsRepo.listCompletedFocus(),
          ]);

        const currentActive = await sessionsRepo.getActiveSession();
        if (cancelled) {
          return;
        }

        const currentNow = nowProvider();
        const todayDate = toCalendarDateInTimezone(
          currentNow,
          loadedSettings.timezone,
        );
        let todayFocusCount = countCompletedFocusSessionsOnDate(
          completedFocus,
          todayDate,
          loadedSettings.timezone,
        );

        setSettings(loadedSettings);
        setTasks(loadedTasks);
        setSubjects(loadedSubjects);
        setNowIso(currentNow);
        setLoadError(null);
        setMutationError(null);

        if (!currentActive) {
          setActiveSession(null);
          setCompletedFocusToday(todayFocusCount);
          return;
        }

        const derivedStatus = getSessionStatus(currentActive, currentNow);
        if (derivedStatus === "expired") {
          const completed = await sessionsRepo.completeSession(
            currentActive.id,
            { endedAt: currentNow },
          );
          if (cancelled) {
            return;
          }

          if (completed.type === "focus") {
            todayFocusCount += 1;
            const refreshedTasks = await tasksRepo.listAll();
            if (!cancelled) {
              setTasks(refreshedTasks);
            }
          }

          setActiveSession(null);
          setLastEndedSession(completed);
          setCompletedFocusToday(todayFocusCount);
          setSelectedMode(
            completed.type === "focus"
              ? getNextRecommendedMode(todayFocusCount)
              : "focus",
          );
          setFeedback(
            completed.type === "focus"
              ? `Session trước đó đã hết thời gian và được tự động hoàn thành (${completed.actualMinutes} phút).`
              : `Session ${MODE_META[completed.type].label} trước đó đã kết thúc.`,
          );
          return;
        }

        setActiveSession(currentActive);
        setLastEndedSession(null);
        setCompletedFocusToday(todayFocusCount);
        setSelectedMode(currentActive.type);
        setSelectedTaskId(currentActive.taskId ?? "");
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            extractErrorMessage(
              error,
              "Không thể tải dữ liệu Pomodoro từ IndexedDB.",
            ),
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [
    nowProvider,
    reloadNonce,
    sessionsRepo,
    settingsRepo,
    subjectsRepo,
    tasksRepo,
  ]);

  const finishSessionIdempotently = useCallback(
    async (
      sessionToFinish: PomodoroSession,
      endedAt: IsoUtcTimestamp,
      reason: "auto" | "manual",
    ) => {
      if (completingSessionIdRef.current === sessionToFinish.id) {
        return;
      }

      completingSessionIdRef.current = sessionToFinish.id;
      setIsMutating(true);
      setMutationError(null);

      try {
        const completed = await sessionsRepo.completeSession(
          sessionToFinish.id,
          { endedAt },
        );

        let nextTodayCount = completedFocusToday;
        if (completed.type === "focus") {
          nextTodayCount = completedFocusToday + 1;
          setCompletedFocusToday(nextTodayCount);
          const refreshedTasks = await tasksRepo.listAll();
          setTasks(refreshedTasks);
        }

        setActiveSession(null);
        setLastEndedSession(completed);
        setSelectedMode(
          completed.type === "focus"
            ? getNextRecommendedMode(nextTodayCount)
            : "focus",
        );
        setFeedback(
          completed.type === "focus"
            ? reason === "auto"
              ? `Đã tự động hoàn thành session (${completed.actualMinutes} phút).`
              : `Đã hoàn thành session (${completed.actualMinutes} phút).`
            : `Đã hoàn thành session ${MODE_META[completed.type].label}.`,
        );
      } catch (error) {
        setMutationError(
          extractErrorMessage(
            error,
            "Không thể hoàn thành session. Vui lòng thử lại.",
          ),
        );
      } finally {
        completingSessionIdRef.current = null;
        setIsMutating(false);
      }
    },
    [completedFocusToday, sessionsRepo, tasksRepo],
  );

  // Display tick + visibility/focus recovery for an active running session.
  // Interval only refreshes display clock from nowProvider(); timestamp in DB is source of truth.
  useEffect(() => {
    if (!activeSession || activeSession.status !== "running") {
      return;
    }

    const syncClockFromTimestamp = () => {
      const currentNow = nowProvider();
      setNowIso(currentNow);

      if (getRemainingMs(activeSession, currentNow) === 0) {
        void finishSessionIdempotently(activeSession, currentNow, "auto");
      }
    };

    const intervalId = window.setInterval(
      syncClockFromTimestamp,
      tickIntervalMs,
    );

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        syncClockFromTimestamp();
      }
    };

    window.addEventListener("focus", syncClockFromTimestamp);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", syncClockFromTimestamp);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [activeSession, finishSessionIdempotently, nowProvider, tickIntervalMs]);

  const tasksById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks],
  );
  const subjectsById = useMemo(
    () => new Map(subjects.map((subject) => [subject.id, subject])),
    [subjects],
  );

  const handleRetryLoad = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadNonce((n) => n + 1);
  };

  const handleStart = async (overrideMode?: PomodoroSessionType) => {
    if (!settings || activeSession || isMutating) {
      return;
    }

    const modeToStart = overrideMode ?? selectedMode;
    const plannedMinutes = getPlannedMinutesForMode(modeToStart, settings);
    const chosenTask =
      modeToStart === "focus" && selectedTaskId
        ? tasksById.get(selectedTaskId)
        : undefined;
    const startedAt = nowProvider();

    setIsMutating(true);
    setMutationError(null);
    setFeedback(null);

    try {
      const created = await sessionsRepo.create({
        type: modeToStart,
        taskId: chosenTask ? chosenTask.id : null,
        subjectId: chosenTask ? chosenTask.subjectId : null,
        plannedMinutes,
        startedAt,
        status: "running",
        completed: false,
      });

      setSelectedMode(modeToStart);
      setActiveSession(created);
      setLastEndedSession(null);
      setNowIso(startedAt);
      setFeedback(
        `Đã bắt đầu session ${MODE_META[modeToStart].label} (${plannedMinutes} phút).`,
      );
    } catch (error) {
      setMutationError(
        extractErrorMessage(
          error,
          "Không thể bắt đầu session mới. Vui lòng thử lại.",
        ),
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handlePause = async () => {
    if (!activeSession || activeSession.status !== "running" || isMutating) {
      return;
    }

    const pausedAt = nowProvider();
    setIsMutating(true);
    setMutationError(null);

    try {
      const paused = await sessionsRepo.pauseSession(
        activeSession.id,
        pausedAt,
      );
      setActiveSession(paused);
      setNowIso(pausedAt);
      setFeedback(
        "Đã tạm dừng session. Thời gian tạm dừng sẽ không tính vào giờ học.",
      );
    } catch (error) {
      setMutationError(
        extractErrorMessage(error, "Không thể tạm dừng session."),
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleResume = async () => {
    if (!activeSession || activeSession.status !== "paused" || isMutating) {
      return;
    }

    const resumedAt = nowProvider();
    setIsMutating(true);
    setMutationError(null);

    try {
      const resumed = await sessionsRepo.resumeSession(
        activeSession.id,
        resumedAt,
      );
      setActiveSession(resumed);
      setNowIso(resumedAt);
      setFeedback("Đã tiếp tục session.");
    } catch (error) {
      setMutationError(
        extractErrorMessage(error, "Không thể tiếp tục session."),
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleManualComplete = async () => {
    if (!activeSession || isMutating) {
      return;
    }
    const endedAt = nowProvider();
    setNowIso(endedAt);
    await finishSessionIdempotently(activeSession, endedAt, "manual");
  };

  const handleCancel = async () => {
    if (!activeSession || isMutating) {
      return;
    }

    const cancelledAt = nowProvider();
    setIsMutating(true);
    setMutationError(null);

    try {
      const cancelledSession = await sessionsRepo.cancelSession(
        activeSession.id,
        cancelledAt,
      );
      setActiveSession(null);
      setLastEndedSession(cancelledSession);
      setNowIso(cancelledAt);
      setFeedback(
        "Đã hủy session. Session bị hủy không được cộng vào thống kê giờ học.",
      );
    } catch (error) {
      setMutationError(extractErrorMessage(error, "Không thể hủy session."));
    } finally {
      setIsMutating(false);
    }
  };

  if (isLoading) {
    return (
      <LoadingState
        title="Đang tải cấu hình Pomodoro và khôi phục session đang chạy..."
        lines={3}
      />
    );
  }

  if (loadError || !settings) {
    return (
      <ErrorState
        title="Không thể khởi tạo Pomodoro Timer"
        description={
          loadError ?? "Không thể đọc cấu hình Pomodoro từ IndexedDB."
        }
        onRetry={handleRetryLoad}
      />
    );
  }

  const effectiveMode: PomodoroSessionType = activeSession
    ? activeSession.type
    : selectedMode;
  const plannedMinutes = activeSession
    ? activeSession.plannedMinutes
    : getPlannedMinutesForMode(selectedMode, settings);
  const plannedSeconds = plannedMinutes * 60;

  const remainingSeconds = activeSession
    ? getRemainingSeconds(activeSession, nowIso)
    : plannedSeconds;
  const elapsedSeconds = activeSession
    ? getElapsedFocusSeconds(activeSession, nowIso)
    : 0;
  const pausedSeconds = activeSession
    ? getPausedDurationSeconds(activeSession, nowIso)
    : 0;

  const progressRatio =
    plannedSeconds > 0
      ? Math.min(1, Math.max(0, 1 - remainingSeconds / plannedSeconds))
      : 0;
  const progressPercent = Math.round(progressRatio * 100);
  const countdownText = formatCountdown(remainingSeconds);

  const derivedStatus = activeSession
    ? getSessionStatus(activeSession, nowIso)
    : lastEndedSession
      ? lastEndedSession.status
      : "idle";

  const statusBadge = (() => {
    switch (derivedStatus) {
      case "running":
        return {
          text: MODE_META[effectiveMode].activeBadge,
          classes:
            effectiveMode === "focus"
              ? "border-teal-200 bg-teal-50 text-teal-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          icon: "play" as const,
        };
      case "paused":
        return {
          text: "Đang tạm dừng",
          classes: "border-amber-200 bg-amber-50 text-amber-800",
          icon: "pause" as const,
        };
      case "completed":
        return {
          text: "Đã hoàn thành",
          classes: "border-emerald-200 bg-emerald-50 text-emerald-800",
          icon: "check" as const,
        };
      case "cancelled":
        return {
          text: "Đã hủy",
          classes: "border-rose-200 bg-rose-50 text-rose-800",
          icon: "stop" as const,
        };
      default:
        return {
          text: "Sẵn sàng",
          classes: "border-slate-200 bg-slate-100 text-slate-700",
          icon: "focus" as const,
        };
    }
  })();

  const boundTaskId = activeSession
    ? activeSession.taskId
    : selectedTaskId || null;
  const boundTask = boundTaskId ? (tasksById.get(boundTaskId) ?? null) : null;
  const isDeletedTaskReference = Boolean(
    activeSession && activeSession.taskId !== null && !boundTask,
  );
  const boundSubject =
    boundTask?.subjectId != null
      ? (subjectsById.get(boundTask.subjectId) ?? null)
      : activeSession?.subjectId != null
        ? (subjectsById.get(activeSession.subjectId) ?? null)
        : null;

  const recommendedBreakMode = getNextRecommendedMode(completedFocusToday);
  const recommendedBreakMinutes = getPlannedMinutesForMode(
    recommendedBreakMode,
    settings,
  );
  const cycleCount = completedFocusToday % POMODOROS_PER_LONG_BREAK;
  const cycleDisplayCount =
    completedFocusToday > 0 && cycleCount === 0
      ? POMODOROS_PER_LONG_BREAK
      : cycleCount;

  const selectableTasks = tasks.filter(
    (task) => task.status !== "done" || task.id === selectedTaskId,
  );

  return (
    <div className="space-y-6">
      {mutationError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 border border-rose-200 border-l-4 border-l-rose-700 bg-rose-50/70 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <SolarIcon
              name="warning"
              className="mt-0.5 size-4 shrink-0 text-rose-700"
            />
            <span>{mutationError}</span>
          </div>
          <button
            type="button"
            onClick={() => setMutationError(null)}
            className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-100 ${FOCUS_RING_CLASSES}`}
          >
            Đóng
          </button>
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 border border-teal-200 border-l-4 border-l-teal-700 bg-teal-50/70 px-4 py-3 text-sm text-teal-950"
        >
          <SolarIcon
            name={derivedStatus === "cancelled" ? "stop" : "check"}
            className={`size-4 shrink-0 ${
              derivedStatus === "cancelled" ? "text-rose-700" : "text-teal-700"
            }`}
          />
          <span>{feedback}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)_17.5rem] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-8">
        {/* Primary Timer Stage */}
        <section
          aria-label="Đồng hồ Pomodoro"
          className="border border-slate-200 bg-white p-6 xl:p-8"
        >
          {/* Mode selector */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-5">
            <div
              role="group"
              aria-label="Chế độ Pomodoro"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1"
            >
              {MODE_ORDER.map((mode) => {
                const isSelected = effectiveMode === mode;
                const modeMinutes = getPlannedMinutesForMode(mode, settings);
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={Boolean(activeSession) || isMutating}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedMode(mode);
                      setLastEndedSession(null);
                      setFeedback(null);
                    }}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors xl:px-3.5 xl:text-sm ${FOCUS_RING_CLASSES} ${
                      isSelected
                        ? "bg-white text-slate-950 shadow-xs"
                        : "text-slate-600 hover:text-slate-950"
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    {MODE_META[mode].label} · {modeMinutes}p
                  </button>
                );
              })}
            </div>

            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusBadge.classes}`}
            >
              <SolarIcon name={statusBadge.icon} className="size-3.5" />
              {statusBadge.text}
            </span>
          </div>

          {/* Focal Countdown Display */}
          <div className="py-10 text-center">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              {MODE_META[effectiveMode].label} · Mục tiêu {plannedMinutes} phút
            </p>

            <div
              role="timer"
              aria-label={`Thời gian còn lại: ${countdownText}`}
              className="mt-4 font-mono text-7xl font-semibold tracking-tight text-slate-950 tabular-nums"
            >
              {countdownText}
            </div>

            <p className="mx-auto mt-4 max-w-md text-sm text-slate-600">
              {MODE_META[effectiveMode].description}
            </p>

            {/* Lightweight progress indicator (transform-only, reduced-motion safe) */}
            <div className="mx-auto mt-8 max-w-md">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>Tiến độ session</span>
                <span className="font-semibold text-slate-800">
                  {progressPercent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Tiến độ session"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full w-full origin-left rounded-full bg-teal-700 transition-transform duration-300 ease-out motion-reduce:transition-none"
                  style={{ transform: `scaleX(${progressRatio})` }}
                />
              </div>
            </div>

            {activeSession ? (
              <div className="mt-5 flex items-center justify-center gap-6 text-xs text-slate-600 tabular-nums">
                <span>Đã tập trung: {formatCountdown(elapsedSeconds)}</span>
                {pausedSeconds > 0 ? (
                  <span>Đã tạm dừng: {formatCountdown(pausedSeconds)}</span>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Action Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-200 pt-6">
            {!activeSession ? (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => void handleStart()}
                className={`inline-flex items-center gap-2 rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
              >
                <SolarIcon name="play" active className="size-4" />
                {isMutating
                  ? "Đang bắt đầu..."
                  : `Bắt đầu ${MODE_META[effectiveMode].label}`}
              </button>
            ) : (
              <>
                {activeSession.status === "running" ? (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => void handlePause()}
                    className={`inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
                  >
                    <SolarIcon name="pause" active className="size-4" />
                    Tạm dừng
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => void handleResume()}
                    className={`inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
                  >
                    <SolarIcon name="play" active className="size-4" />
                    Tiếp tục
                  </button>
                )}

                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => void handleManualComplete()}
                  className={`inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
                >
                  <SolarIcon name="check" className="size-4 text-emerald-700" />
                  Hoàn thành
                </button>

                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => void handleCancel()}
                  className={`inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-white px-4 py-2.5 text-sm font-semibold text-rose-800 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
                >
                  <SolarIcon name="stop" className="size-4" />
                  Hủy session
                </button>
              </>
            )}
          </div>

          {/* Post-completion next-step suggestion */}
          {!activeSession &&
          lastEndedSession?.status === "completed" &&
          lastEndedSession.type === "focus" ? (
            <div className="mt-6 flex items-center justify-between gap-4 border border-emerald-200 border-l-4 border-l-emerald-700 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-950">
              <div>
                <p className="font-semibold">
                  Gợi ý tiếp theo: {MODE_META[recommendedBreakMode].label} (
                  {recommendedBreakMinutes} phút)
                </p>
                <p className="text-xs text-emerald-800">
                  {recommendedBreakMode === "long_break"
                    ? "Bạn vừa hoàn thành đủ chu kỳ 4 session."
                    : "Nghỉ ngắn trước khi bước vào session tiếp theo."}
                </p>
              </div>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => void handleStart(recommendedBreakMode)}
                className={`shrink-0 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
              >
                Bắt đầu {MODE_META[recommendedBreakMode].label}
              </button>
            </div>
          ) : null}
        </section>

        {/* Context Sidebar Rail */}
        <aside
          aria-label="Thông tin session học"
          className="space-y-6 border border-slate-200 bg-white p-6"
        >
          {/* Task Binding */}
          <div>
            <label
              htmlFor="focus-task-select"
              className="block text-sm font-semibold text-slate-950"
            >
              Task gắn với session
            </label>
            <p className="mt-1 text-xs text-slate-600">
              Chọn task trước khi bắt đầu để tự động cộng phút Focus và gắn môn
              học.
            </p>

            {isDeletedTaskReference ? (
              <div className="mt-3 border border-amber-200 border-l-4 border-l-amber-600 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                Task liên kết đã bị xóa. Session hiện tại vẫn được giữ nguyên.
              </div>
            ) : (
              <select
                id="focus-task-select"
                value={
                  activeSession ? (activeSession.taskId ?? "") : selectedTaskId
                }
                disabled={
                  Boolean(activeSession) ||
                  isMutating ||
                  effectiveMode !== "focus"
                }
                onChange={(event) => setSelectedTaskId(event.target.value)}
                className={`mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${FOCUS_RING_CLASSES}`}
              >
                <option value="">Không gắn task (Focus tự do)</option>
                {selectableTasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title} ({task.scheduledDate})
                  </option>
                ))}
              </select>
            )}

            {tasks.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Chưa có task nào trong Schedule. Bạn vẫn có thể bắt đầu Focus tự
                do.
              </p>
            ) : null}

            {activeSession && activeSession.type === "focus" ? (
              <p className="mt-2 text-xs text-slate-500">
                Không thể thay đổi task khi session đang hoạt động.
              </p>
            ) : null}

            {boundSubject ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: boundSubject.color }}
                />
                <span className="font-medium text-slate-600">Môn học:</span>
                <span className="truncate font-semibold">
                  {boundSubject.name}
                </span>
              </div>
            ) : null}
          </div>

          {/* Daily Focus & Cycle Progress */}
          <div className="border-t border-slate-200 pt-5">
            <h2 className="text-sm font-semibold text-slate-950">
              Tiến độ hôm nay
            </h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">Session hoàn thành</dt>
                <dd
                  data-testid="completed-focus-today"
                  className="font-semibold text-slate-950 tabular-nums"
                >
                  {completedFocusToday}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">Chu kỳ nghỉ dài</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {cycleDisplayCount} / {POMODOROS_PER_LONG_BREAK} session
                </dd>
              </div>
            </dl>
          </div>

          {/* Settings Summary */}
          <div className="border-t border-slate-200 pt-5">
            <h2 className="text-sm font-semibold text-slate-950">
              Thời lượng mặc định
            </h2>
            <dl className="mt-3 space-y-1.5 text-xs text-slate-600 tabular-nums">
              <div className="flex items-center justify-between">
                <dt>Focus</dt>
                <dd className="font-semibold text-slate-900">
                  {settings.focusMinutes} phút
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt>Nghỉ ngắn</dt>
                <dd className="font-semibold text-slate-900">
                  {settings.shortBreakMinutes} phút
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt>Nghỉ dài</dt>
                <dd className="font-semibold text-slate-900">
                  {settings.longBreakMinutes} phút
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
