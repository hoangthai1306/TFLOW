"use client";

import { useEffect, useState } from "react";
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
} from "@/lib/db";
import { formatHoursDecimal } from "@/lib/domain/dashboard-summary";
import { nowIsoUtc, toCalendarDateInTimezone } from "@/lib/domain/date-time";
import { getLevelProgressFromSessions } from "@/lib/domain/level";
import { getStreakSummary } from "@/lib/domain/streak";
import {
  getDailyFocusStatsForWeek,
  getStatisticsOverview,
  getSubjectFocusDistribution,
} from "@/lib/domain/statistics";
import type {
  CalendarDateString,
  IsoUtcTimestamp,
  PomodoroSession,
  Settings,
  Subject,
} from "@/lib/domain/types";
import {
  formatDayMonth,
  formatWeekRangeLabel,
  getWeekStartMonday,
  shiftWeek,
} from "@/lib/domain/week-schedule";

type SessionsPort = Pick<typeof pomodoroSessionsRepository, "listAll">;
type SettingsPort = Pick<typeof settingsRepository, "get">;
type SubjectsPort = Pick<typeof subjectsRepository, "listAll">;

export interface StatisticsViewProps {
  sessionsRepo?: SessionsPort;
  settingsRepo?: SettingsPort;
  subjectsRepo?: SubjectsPort;
  nowProvider?: () => IsoUtcTimestamp;
}

function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function StatisticsView({
  sessionsRepo = pomodoroSessionsRepository,
  settingsRepo = settingsRepository,
  subjectsRepo = subjectsRepository,
  nowProvider = nowIsoUtc,
}: StatisticsViewProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [sessions, setSessions] = useState<PomodoroSession[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [todayDate, setTodayDate] = useState<CalendarDateString | null>(null);
  const [selectedWeekAnchor, setSelectedWeekAnchor] =
    useState<CalendarDateString | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const [loadedSettings, loadedSessions, loadedSubjects] =
          await Promise.all([
            settingsRepo.get(),
            sessionsRepo.listAll(),
            subjectsRepo.listAll(),
          ]);

        if (cancelled) {
          return;
        }

        const resolvedToday = toCalendarDateInTimezone(
          nowProvider(),
          loadedSettings.timezone,
        );
        setSettings(loadedSettings);
        setSessions(loadedSessions);
        setSubjects(loadedSubjects);
        setTodayDate(resolvedToday);
        setSelectedWeekAnchor((prev) => prev ?? resolvedToday);
        setLoadError(null);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            extractErrorMessage(
              error,
              "Không thể tải dữ liệu thống kê học tập.",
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
  }, [nowProvider, reloadNonce, sessionsRepo, settingsRepo, subjectsRepo]);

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

  const handleRetry = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadNonce((n) => n + 1);
  };

  if (isLoading) {
    return (
      <LoadingState
        title="Đang tải thống kê thời gian học từ dữ liệu cục bộ..."
        lines={4}
      />
    );
  }

  if (loadError || !settings || !todayDate) {
    return (
      <ErrorState
        title="Không thể tải trang Statistics"
        description={
          loadError ?? "Không thể đọc cấu hình múi giờ hoặc lịch sử session."
        }
        onRetry={handleRetry}
      />
    );
  }

  const activeAnchor = selectedWeekAnchor ?? todayDate;
  const overview = getStatisticsOverview(
    sessions,
    todayDate,
    settings.timezone,
  );
  const levelProgress = getLevelProgressFromSessions(sessions);
  const streakSummary = getStreakSummary(
    sessions,
    settings.timezone,
    todayDate,
  );
  const weekStats = getDailyFocusStatsForWeek(
    sessions,
    activeAnchor,
    settings.timezone,
  );
  const subjectStats = getSubjectFocusDistribution(sessions, subjects);
  const isCurrentWeek =
    getWeekStartMonday(activeAnchor) === getWeekStartMonday(todayDate);

  const handlePreviousWeek = () => {
    setSelectedWeekAnchor(shiftWeek(activeAnchor, -1));
  };

  const handleNextWeek = () => {
    setSelectedWeekAnchor(shiftWeek(activeAnchor, 1));
  };

  const handleCurrentWeek = () => {
    setSelectedWeekAnchor(todayDate);
  };

  return (
    <div className="space-y-8">
      {/* 1. Overview Metrics Strip */}
      <section aria-label="Tổng quan thống kê học tập">
        <dl className="grid grid-cols-4 divide-x divide-slate-200 border-y border-slate-200 bg-white">
          <div className="min-w-0 px-5 py-4">
            <dt className="text-xs font-medium text-slate-500">
              Tổng thời gian Focus
            </dt>
            <dd
              data-testid="stats-total-minutes"
              className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
            >
              {overview.totalFocusMinutesRounded} phút
            </dd>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {formatHoursDecimal(overview.totalFocusHours)} tích lũy
            </p>
          </div>

          <div className="min-w-0 px-5 py-4">
            <dt className="text-xs font-medium text-slate-500">
              Session hoàn thành
            </dt>
            <dd
              data-testid="stats-total-sessions"
              className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
            >
              {overview.totalFocusSessionsCount} session
            </dd>
            <p
              data-testid="stats-average-minutes"
              className="mt-1 text-xs text-slate-500 tabular-nums"
            >
              {overview.totalFocusSessionsCount > 0
                ? `Trung bình ${overview.averageFocusMinutes} phút / session`
                : "Chưa có Session hoàn thành"}
            </p>
          </div>

          <div className="min-w-0 px-5 py-4">
            <dt className="text-xs font-medium text-slate-500">
              Hôm nay &amp; tuần này
            </dt>
            <dd
              data-testid="stats-today-minutes"
              className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
            >
              {overview.todayFocusMinutesRounded} phút
            </dd>
            <p
              data-testid="stats-week-minutes"
              className="mt-1 text-xs text-slate-500 tabular-nums"
            >
              Tuần này: {overview.currentWeekFocusMinutesRounded} phút (
              {formatHoursDecimal(overview.currentWeekFocusHours)})
            </p>
          </div>

          <div className="min-w-0 px-5 py-4">
            <dt className="text-xs font-medium text-slate-500">
              Tháng này &amp; session nghỉ
            </dt>
            <dd
              data-testid="stats-month-minutes"
              className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
            >
              {overview.currentMonthFocusMinutesRounded} phút
            </dd>
            <p
              data-testid="stats-break-sessions"
              className="mt-1 text-xs text-slate-500 tabular-nums"
            >
              Nghỉ hoàn thành: {overview.completedBreakSessionsCount} session
              (không cộng giờ học)
            </p>
          </div>
        </dl>
      </section>

      {/* Level / Rank Progression Ladder & Streak Summary */}
      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(17.5rem,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(21rem,1fr)] xl:gap-8">
        <LevelProgressPanel
          progress={levelProgress}
          showTierLadder
          headingId="statistics-level-heading"
        />
        <StreakPanel
          streak={streakSummary}
          headingId="statistics-streak-heading"
        />
      </div>

      {/* Main Desktop Asymmetric Split: Weekly Daily Chart + Subject Distribution */}
      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(17.5rem,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(21rem,1fr)] xl:gap-8">
        {/* 2. Daily Focus Breakdown by Week */}
        <section
          aria-labelledby="daily-stats-heading"
          className="border border-slate-200 bg-white p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2
                id="daily-stats-heading"
                className="text-base font-semibold text-slate-950"
              >
                Thời gian học theo ngày trong tuần
              </h2>
              <p
                data-testid="stats-week-range"
                className="mt-0.5 text-xs text-slate-500 tabular-nums"
              >
                Tuần{" "}
                {formatWeekRangeLabel(weekStats.startDate, weekStats.endDate)} ·
                Tổng {weekStats.totalMinutesRounded} phút (
                {weekStats.totalSessionsCount} Session)
              </p>
            </div>

            <div
              role="group"
              aria-label="Điều hướng tuần thống kê"
              className="inline-flex items-center gap-1.5"
            >
              <button
                type="button"
                aria-label="Chuyển sang tuần trước"
                onClick={handlePreviousWeek}
                className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
              >
                <SolarIcon name="chevron-left" className="size-3.5" />
                <span>Tuần trước</span>
              </button>

              <button
                type="button"
                aria-label="Quay về tuần hiện tại"
                disabled={isCurrentWeek}
                onClick={handleCurrentWeek}
                className={`rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
              >
                Hôm nay
              </button>

              <button
                type="button"
                aria-label="Chuyển sang tuần sau"
                onClick={handleNextWeek}
                className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
              >
                <span>Tuần sau</span>
                <SolarIcon name="chevron-right" className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Visual 7-Day Bar Chart (zero external chart dependency, transform-based, reduced-motion safe) */}
          <div
            role="img"
            aria-label={`Biểu đồ cột phút Focus từ ${weekStats.startDate} đến ${weekStats.endDate}, tổng ${weekStats.totalMinutesRounded} phút`}
            className="mt-6 grid grid-cols-7 gap-3 border-b border-slate-100 pb-6"
          >
            {weekStats.days.map((entry) => {
              const isToday = entry.day.date === todayDate;
              const ratio =
                weekStats.maxDailyMinutes > 0
                  ? Math.max(0, entry.focusMinutes / weekStats.maxDailyMinutes)
                  : 0;

              return (
                <div
                  key={entry.day.date}
                  className="flex flex-col items-center gap-2"
                >
                  <span className="text-xs font-semibold tabular-nums text-slate-700">
                    {entry.focusMinutesRounded}p
                  </span>

                  <div className="flex h-36 w-full items-end justify-center rounded-md bg-slate-50 p-1.5">
                    <div
                      className={`h-full w-full origin-bottom rounded-sm transition-transform duration-300 ease-out motion-reduce:transition-none ${
                        isToday ? "bg-teal-700" : "bg-slate-800"
                      }`}
                      style={{
                        transform: `scaleY(${entry.focusMinutes > 0 ? Math.max(0.06, ratio) : 0})`,
                      }}
                    />
                  </div>

                  <div className="text-center">
                    <p
                      className={`text-xs font-semibold ${
                        isToday ? "text-teal-800" : "text-slate-800"
                      }`}
                    >
                      {entry.day.shortWeekdayLabel}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {formatDayMonth(entry.day)}
                    </p>
                    {isToday ? (
                      <span className="mt-0.5 inline-block rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                        Hôm nay
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {weekStats.totalMinutes === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              Tuần này chưa có phút Focus hoàn thành nào. Các ngày chưa học được
              hiển thị với 0 phút.
            </p>
          ) : null}

          {/* Accessible Tabular Fallback */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                Bảng chi tiết phút Focus theo từng ngày trong tuần{" "}
                {formatWeekRangeLabel(weekStats.startDate, weekStats.endDate)}
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Thứ
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Ngày
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Phút Focus
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Số session
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {weekStats.days.map((entry) => {
                  const isToday = entry.day.date === todayDate;
                  return (
                    <tr
                      key={entry.day.date}
                      className={isToday ? "bg-teal-50/40" : undefined}
                    >
                      <td className="py-2 pr-3 font-medium text-slate-900">
                        {entry.day.weekdayLabel}
                        {isToday ? " (Hôm nay)" : ""}
                      </td>
                      <td className="py-2 pr-3 tabular-nums text-slate-600">
                        {entry.day.date}
                      </td>
                      <td className="py-2 pr-3 text-right font-semibold tabular-nums text-slate-950">
                        {entry.focusMinutesRounded} phút
                      </td>
                      <td className="py-2 text-right tabular-nums text-slate-600">
                        {entry.sessionsCount} session
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. Subject Focus Distribution */}
        <aside
          aria-labelledby="subject-distribution-heading"
          className="border border-slate-200 bg-white p-6"
        >
          <div className="border-b border-slate-200 pb-4">
            <h2
              id="subject-distribution-heading"
              className="text-base font-semibold text-slate-950"
            >
              Phân bổ theo môn học
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tính trên toàn bộ Session hoàn thành ({subjects.length} môn học
              đang có)
            </p>
          </div>

          <div className="mt-5">
            {subjectStats.length === 0 ? (
              <EmptyState
                icon="statistics"
                title="Chưa có dữ liệu Session hoàn thành"
                description="Hoàn thành Session đầu tiên để xem tỷ lệ phân bổ thời gian học theo từng môn."
                actionLabel="Tập trung nàoo"
                actionHref="/focus"
              />
            ) : (
              <ul className="max-h-[30rem] space-y-4 overflow-y-auto pr-1">
                {subjectStats.map((item) => (
                  <li
                    key={item.subjectId ?? "unassigned"}
                    className="space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.icon ? (
                          <SolarIcon
                            name={item.icon}
                            className="size-4 shrink-0 text-slate-600"
                          />
                        ) : null}
                        <span className="truncate font-medium text-slate-900">
                          {item.name}
                        </span>
                      </div>

                      <div className="shrink-0 text-right text-xs tabular-nums">
                        <span className="font-semibold text-slate-950">
                          {item.focusMinutesRounded} phút
                        </span>
                        <span className="ml-1.5 text-slate-500">
                          ({item.percentage}%)
                        </span>
                      </div>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`Tỷ lệ học môn ${item.name}: ${item.percentage}%`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(item.percentage)}
                      className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                    >
                      <div
                        className="h-full w-full origin-left rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none"
                        style={{
                          backgroundColor: item.color,
                          transform: `scaleX(${Math.min(1, item.percentage / 100)})`,
                        }}
                      />
                    </div>

                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {item.sessionsCount} Session hoàn thành
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {subjects.length === 0 && subjectStats.length > 0 ? (
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                Hiện chưa có môn học nào trong Settings; các Session được gộp
                vào mục Không có môn học.
              </p>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
