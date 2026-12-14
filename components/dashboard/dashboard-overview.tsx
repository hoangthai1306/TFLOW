"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import { LevelProgressPanel } from "@/components/level/level-progress-panel";
import { StreakPanel } from "@/components/streak/streak-panel";
import {
  EmptyState,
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
import {
  formatHoursDecimal,
  getAllTimeProgressSummary,
  getTodayStudySummary,
  getUpcomingTasks,
  getWeeklyStudySummary,
} from "@/lib/domain/dashboard-summary";
import { nowIsoUtc, toCalendarDateInTimezone } from "@/lib/domain/date-time";
import { getLevelProgressFromSessions } from "@/lib/domain/level";
import { getStreakSummary } from "@/lib/domain/streak";
import {
  formatCountdown,
  getRemainingSeconds,
  getSessionStatus,
} from "@/lib/domain/pomodoro-timer";
import {
  formatDurationMinutes,
  formatTaskTimeRange,
  getTaskPriorityLabel,
  getTaskStatusLabel,
} from "@/lib/domain/task-presets";
import type {
  IsoUtcTimestamp,
  PomodoroSession,
  PomodoroSessionType,
  Settings,
  Subject,
  Task,
} from "@/lib/domain/types";
import { formatWeekRangeLabel } from "@/lib/domain/week-schedule";

type SessionsPort = Pick<
  typeof pomodoroSessionsRepository,
  "listAll" | "getActiveSession"
>;
type SettingsPort = Pick<typeof settingsRepository, "get">;
type TasksPort = Pick<typeof tasksRepository, "listAll">;
type SubjectsPort = Pick<typeof subjectsRepository, "listAll">;

export interface DashboardOverviewProps {
  sessionsRepo?: SessionsPort;
  settingsRepo?: SettingsPort;
  tasksRepo?: TasksPort;
  subjectsRepo?: SubjectsPort;
  nowProvider?: () => IsoUtcTimestamp;
}

const MODE_LABELS: Record<PomodoroSessionType, string> = {
  focus: "Focus",
  short_break: "Short break",
  long_break: "Long break",
};

function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function DashboardOverview({
  sessionsRepo = pomodoroSessionsRepository,
  settingsRepo = settingsRepository,
  tasksRepo = tasksRepository,
  subjectsRepo = subjectsRepository,
  nowProvider = nowIsoUtc,
}: DashboardOverviewProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeSessionError, setActiveSessionError] = useState<string | null>(
    null,
  );

  const [settings, setSettings] = useState<Settings | null>(null);
  const [sessions, setSessions] = useState<PomodoroSession[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [activeSession, setActiveSession] = useState<PomodoroSession | null>(
    null,
  );
  const [nowIso, setNowIso] = useState<IsoUtcTimestamp>(() => nowProvider());
  const [reloadNonce, setReloadNonce] = useState(0);

  const fetchSnapshot = useCallback(async () => {
    const [coreResult, activeResult] = await Promise.all([
      Promise.all([
        settingsRepo.get(),
        sessionsRepo.listAll(),
        tasksRepo.listAll(),
        subjectsRepo.listAll(),
      ]).then(
        (value) => ({ ok: true as const, value }),
        (error: unknown) => ({ ok: false as const, error }),
      ),
      sessionsRepo.getActiveSession().then(
        (value) => ({ ok: true as const, value: value ?? null }),
        (error: unknown) => ({ ok: false as const, error }),
      ),
    ]);

    return {
      coreResult,
      activeResult,
      snapshotNow: nowProvider(),
    };
  }, [nowProvider, sessionsRepo, settingsRepo, subjectsRepo, tasksRepo]);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const { coreResult, activeResult, snapshotNow } = await fetchSnapshot();
      if (cancelled) {
        return;
      }

      setNowIso(snapshotNow);

      if (!coreResult.ok) {
        setLoadError(
          extractErrorMessage(
            coreResult.error,
            "Không thể tải dữ liệu tổng quan học tập.",
          ),
        );
        setIsLoading(false);
        return;
      }

      const [loadedSettings, loadedSessions, loadedTasks, loadedSubjects] =
        coreResult.value;
      setSettings(loadedSettings);
      setSessions(loadedSessions);
      setTasks(loadedTasks);
      setSubjects(loadedSubjects);
      setLoadError(null);

      if (activeResult.ok) {
        setActiveSession(activeResult.value);
        setActiveSessionError(null);
      } else {
        setActiveSession(null);
        setActiveSessionError(
          extractErrorMessage(
            activeResult.error,
            "Không thể kiểm tra session Pomodoro đang hoạt động.",
          ),
        );
      }

      setIsLoading(false);
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [fetchSnapshot, reloadNonce]);

  // Refresh dashboard data when user returns to this tab/window after mutations elsewhere
  useEffect(() => {
    const triggerRefresh = () => {
      setReloadNonce((n) => n + 1);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        triggerRefresh();
      }
    };

    window.addEventListener("focus", triggerRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", triggerRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const subjectsById = useMemo(
    () => new Map(subjects.map((subject) => [subject.id, subject])),
    [subjects],
  );
  const tasksById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks],
  );

  const handleRetry = () => {
    setIsLoading(true);
    setLoadError(null);
    setActiveSessionError(null);
    setReloadNonce((n) => n + 1);
  };

  if (isLoading) {
    return (
      <LoadingState title="Đang tải tổng quan học tập hôm nay..." lines={4} />
    );
  }

  if (loadError || !settings) {
    return (
      <ErrorState
        title="Không thể tải Dashboard"
        description={loadError ?? "Không thể đọc cấu hình học tập hiện tại."}
        onRetry={handleRetry}
      />
    );
  }

  const todayDate = toCalendarDateInTimezone(nowIso, settings.timezone);
  const todaySummary = getTodayStudySummary(
    sessions,
    tasks,
    settings,
    todayDate,
  );
  const upcomingTasks = getUpcomingTasks(tasks, todayDate, 8);
  const allTimeSummary = getAllTimeProgressSummary(sessions);
  const levelProgress = getLevelProgressFromSessions(sessions);
  const streakSummary = getStreakSummary(
    sessions,
    settings.timezone,
    todayDate,
  );
  const weeklySummary = getWeeklyStudySummary(
    sessions,
    tasks,
    subjects,
    todayDate,
    settings.timezone,
  );

  const activeSessionDerivedStatus = activeSession
    ? getSessionStatus(activeSession, nowIso)
    : "idle";
  const activeSessionRemaining = activeSession
    ? formatCountdown(getRemainingSeconds(activeSession, nowIso))
    : null;
  const activeSessionTask =
    activeSession?.taskId != null
      ? (tasksById.get(activeSession.taskId) ?? null)
      : null;
  const activeSessionMissingTask = Boolean(
    activeSession && activeSession.taskId !== null && !activeSessionTask,
  );

  const goalProgressRatio = todaySummary.goalCompletionPercent / 100;

  return (
    <div className="space-y-8">
      {/* 1. Primary Today Study Summary — 4-column Hairline Metrics Strip */}
      <section aria-label="Tổng quan hôm nay">
        <div className="border-y border-slate-200 bg-white">
          <dl className="grid grid-cols-4 divide-x divide-slate-200">
            <div className="min-w-0 px-5 py-4">
              <dt className="text-xs font-medium text-slate-500">
                Năng suất hôm nay
              </dt>
              <dd
                data-testid="today-focus-minutes"
                className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
              >
                {todaySummary.focusMinutesRounded} phút
              </dd>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {formatHoursDecimal(todaySummary.focusHours)} · Ngày{" "}
                {todaySummary.todayDate}
              </p>
            </div>

            <div className="min-w-0 px-5 py-4">
              <dt className="text-xs font-medium text-slate-500">
                Mục tiêu hôm nay
              </dt>
              <dd
                data-testid="today-goal-percent"
                className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
              >
                {todaySummary.hasDailyGoal
                  ? `${todaySummary.goalCompletionPercent}%`
                  : "Chưa đặt"}
              </dd>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {todaySummary.hasDailyGoal
                  ? todaySummary.hasReachedDailyGoal
                    ? `Đã đạt mục tiêu (${todaySummary.dailyGoalMinutes} phút)`
                    : `${todaySummary.focusMinutesRounded} / ${todaySummary.dailyGoalMinutes} phút`
                  : "Cấu hình mục tiêu ngày trong Settings"}
              </p>
              <div
                role="progressbar"
                aria-label="Tiến độ mục tiêu học hôm nay"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={todaySummary.goalCompletionPercent}
                className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full w-full origin-left rounded-full bg-teal-700 transition-transform duration-300 ease-out motion-reduce:transition-none"
                  style={{ transform: `scaleX(${goalProgressRatio})` }}
                />
              </div>
            </div>

            <div className="min-w-0 px-5 py-4">
              <dt className="text-xs font-medium text-slate-500">
                Session đã hoàn thành
              </dt>
              <dd
                data-testid="today-focus-sessions"
                className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
              >
                {todaySummary.focusSessionsCount} sessions
              </dd>
              <p className="mt-1 text-xs text-slate-500">
                Chỉ tính sessions hoàn thành
              </p>
            </div>

            <div className="min-w-0 px-5 py-4">
              <dt className="text-xs font-medium text-slate-500">
                Task hôm nay
              </dt>
              <dd
                data-testid="today-tasks-summary"
                className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
              >
                {todaySummary.tasks.completedCount} /{" "}
                {todaySummary.tasks.totalCount}
              </dd>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {todaySummary.tasks.totalCount === 0
                  ? "Chưa có task nào hôm nay"
                  : `Còn lại ${todaySummary.tasks.remainingCount} task`}
              </p>
            </div>
          </dl>
        </div>
      </section>

      {/* Desktop Asymmetric Workspace: Upcoming Tasks Ledger + Right Context Rail */}
      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(18rem,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(20rem,1fr)] xl:gap-8">
        {/* 3. Upcoming Tasks */}
        <section aria-labelledby="upcoming-tasks-heading">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2
                id="upcoming-tasks-heading"
                className="text-base font-semibold text-slate-950"
              >
                Task sắp tới
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Ưu tiên task hôm nay và các ngày kế tiếp theo khung giờ
              </p>
            </div>

            <Link
              href="/schedule"
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 ${FOCUS_RING_CLASSES}`}
            >
              Mở lịch tuần
            </Link>
          </div>

          <div className="mt-4">
            {upcomingTasks.length === 0 ? (
              <EmptyState
                icon="schedule"
                title="Chưa có task sắp tới"
                description="Tạo task mới trong lịch tuần để theo dõi tiến độ học tập theo ngày và khung giờ."
                actionLabel="Mở lịch tuần"
                actionHref="/schedule"
              />
            ) : (
              <ul className="divide-y divide-slate-200 border-y border-slate-200 bg-white">
                {upcomingTasks.map((task) => {
                  const subject =
                    task.subjectId !== null
                      ? (subjectsById.get(task.subjectId) ?? null)
                      : null;
                  const timeLabel = formatTaskTimeRange(
                    task.startTime,
                    task.endTime,
                  );
                  const isToday = task.scheduledDate === todayDate;

                  return (
                    <li key={task.id}>
                      <Link
                        href="/schedule"
                        className={`flex items-start justify-between gap-4 px-5 py-3.5 hover:bg-slate-50 ${FOCUS_RING_CLASSES}`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`font-semibold tabular-nums ${
                                isToday ? "text-teal-800" : "text-slate-600"
                              }`}
                            >
                              {isToday ? "Hôm nay" : task.scheduledDate}
                            </span>

                            <span
                              className={`rounded px-2 py-0.5 font-medium tabular-nums ${
                                timeLabel
                                  ? "bg-teal-50 text-teal-900"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {timeLabel ?? "Chưa xếp giờ"}
                            </span>

                            {subject ? (
                              <span className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-800">
                                <span
                                  aria-hidden="true"
                                  className="size-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: subject.color }}
                                />
                                {subject.icon ? (
                                  <SolarIcon
                                    name={subject.icon}
                                    className="size-3.5 text-slate-600"
                                  />
                                ) : null}
                                <span className="truncate">{subject.name}</span>
                              </span>
                            ) : (
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-500">
                                Không có môn học
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 truncate text-sm font-medium text-slate-950">
                            {task.title}
                          </p>
                        </div>

                        <div className="shrink-0 text-right text-xs tabular-nums">
                          <p className="font-medium text-slate-800">
                            {formatDurationMinutes(task.estimatedMinutes)}
                          </p>
                          <p className="mt-1 text-slate-500">
                            {getTaskStatusLabel(task.status)} ·{" "}
                            {getTaskPriorityLabel(task.priority)}
                          </p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Right Context Rail: Active Focus + All-Time Progress + Weekly Summary */}
        <aside className="space-y-6" aria-label="Session và thống kê phụ">
          {/* 2. Active Focus Session */}
          <section
            aria-labelledby="active-focus-heading"
            className="border border-slate-200 bg-white p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="active-focus-heading"
                className="text-base font-semibold text-slate-950"
              >
                Session Pomodoro hiện tại
              </h2>
              {activeSession ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    activeSessionDerivedStatus === "paused"
                      ? "bg-amber-50 text-amber-800"
                      : "bg-teal-50 text-teal-800"
                  }`}
                >
                  <SolarIcon
                    name={
                      activeSessionDerivedStatus === "paused" ? "pause" : "play"
                    }
                    className="size-3.5"
                  />
                  {activeSessionDerivedStatus === "paused"
                    ? "Đang tạm dừng"
                    : activeSessionDerivedStatus === "expired"
                      ? "Đã hết thời gian"
                      : "Đang chạy"}
                </span>
              ) : null}
            </div>

            {activeSessionError ? (
              <div className="mt-4">
                <ErrorState
                  title="Lỗi đọc session đang chạy"
                  description={activeSessionError}
                  onRetry={handleRetry}
                />
              </div>
            ) : activeSession ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    {MODE_LABELS[activeSession.type]} ·{" "}
                    {activeSession.plannedMinutes} phút
                  </span>
                  <span
                    data-testid="dashboard-active-remaining"
                    className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
                  >
                    {activeSessionRemaining}
                  </span>
                </div>

                <p className="text-sm text-slate-700">
                  {activeSessionMissingTask
                    ? "Task liên kết đã bị xóa (session vẫn được giữ nguyên)."
                    : activeSessionTask
                      ? `Task: ${activeSessionTask.title}`
                      : "Session tự do (không gắn task)."}
                </p>

                <div className="border-t border-slate-200 pt-4">
                  <Link
                    href="/focus"
                    className={`flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
                  >
                    <SolarIcon name="focus" active className="size-4" />
                    <span>Mở màn hình Focus</span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-4">
                <p className="text-sm leading-relaxed text-slate-600">
                  Hiện chưa có session Pomodoro nào đang chạy. Bắt đầu một
                  session{" "}
                  <strong className="font-semibold text-slate-900">
                    Focus {settings.focusMinutes} phút
                  </strong>{" "}
                  để ghi nhận thời gian học hôm nay.
                </p>

                <Link
                  href="/focus"
                  className={`flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
                >
                  <SolarIcon name="play" active className="size-4" />
                  <span>Bắt đầu session</span>
                </Link>
              </div>
            )}
          </section>

          {/* 4. Level / Rank, Streak & All-Time Progress Summary */}
          <LevelProgressPanel
            progress={levelProgress}
            headingId="dashboard-level-heading"
          />

          <StreakPanel
            streak={streakSummary}
            headingId="dashboard-streak-heading"
          />

          <section
            aria-labelledby="progress-summary-heading"
            className="border border-slate-200 bg-white p-6"
          >
            <h2
              id="progress-summary-heading"
              className="text-sm font-semibold text-slate-950"
            >
              Tiến độ tích lũy
            </h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Tổng phút Focus</dt>
                <dd
                  data-testid="alltime-focus-minutes"
                  className="font-semibold tabular-nums text-slate-950"
                >
                  {allTimeSummary.totalFocusMinutesRounded} phút
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Tổng giờ học</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  {formatHoursDecimal(allTimeSummary.totalFocusHours)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Tổng session hoàn thành</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  {allTimeSummary.totalFocusSessionsCount} session
                </dd>
              </div>
            </dl>
          </section>

          {/* 5. Weekly Learning Summary */}
          <section
            aria-labelledby="learning-summary-heading"
            className="border border-slate-200 bg-white p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="learning-summary-heading"
                className="text-sm font-semibold text-slate-950"
              >
                Tổng quan tuần này
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {formatWeekRangeLabel(
                  weeklySummary.weekStartDate,
                  weeklySummary.weekEndDate,
                )}
              </span>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Số ngày có học trong tuần</dt>
                <dd className="font-medium tabular-nums text-slate-950">
                  {weeklySummary.studiedDaysCount} / 7 ngày
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Task hoàn thành tuần này</dt>
                <dd className="font-medium tabular-nums text-slate-950">
                  {weeklySummary.completedTasksCount} Task
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Số môn học đang có</dt>
                <dd className="font-medium tabular-nums text-slate-950">
                  {weeklySummary.subjectsCount === 0
                    ? "Chưa có môn học"
                    : `${weeklySummary.subjectsCount} môn học`}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <dt className="text-slate-500">Môn học nhiều nhất</dt>
                <dd className="min-w-0 truncate font-medium text-slate-950">
                  {weeklySummary.topSubject ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            weeklySummary.topSubject.subject.color,
                        }}
                      />
                      <span className="truncate">
                        {weeklySummary.topSubject.subject.name}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        ({weeklySummary.topSubject.minutesRounded}p)
                      </span>
                    </span>
                  ) : (
                    <span className="text-slate-500">Chưa có dữ liệu</span>
                  )}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
