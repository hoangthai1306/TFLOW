import { getUniqueCompletedFocusSessions } from "@/lib/domain/dashboard-summary";
import { toCalendarDateInTimezone } from "@/lib/domain/date-time";
import { calculateCompletedFocusMinutes } from "@/lib/domain/study-metrics";
import type { SubjectIconName } from "@/lib/domain/subject-presets";
import type {
  CalendarDateString,
  EntityId,
  PomodoroSession,
  Subject,
} from "@/lib/domain/types";
import {
  formatCalendarDateParts,
  getWeekRange,
  parseCalendarDateParts,
  type WeekDayDescriptor,
} from "@/lib/domain/week-schedule";

export interface StatisticsOverview {
  totalFocusMinutes: number;
  totalFocusMinutesRounded: number;
  totalFocusHours: number;
  totalFocusSessionsCount: number;
  averageFocusMinutes: number;
  completedBreakSessionsCount: number;
  todayFocusMinutes: number;
  todayFocusMinutesRounded: number;
  todayFocusHours: number;
  currentWeekFocusMinutes: number;
  currentWeekFocusMinutesRounded: number;
  currentWeekFocusHours: number;
  currentMonthFocusMinutes: number;
  currentMonthFocusMinutesRounded: number;
  currentMonthFocusHours: number;
}

export interface DailyFocusStat {
  day: WeekDayDescriptor;
  focusMinutes: number;
  focusMinutesRounded: number;
  sessionsCount: number;
}

export interface WeeklyDailyStats {
  startDate: CalendarDateString;
  endDate: CalendarDateString;
  days: DailyFocusStat[];
  totalMinutes: number;
  totalMinutesRounded: number;
  totalSessionsCount: number;
  maxDailyMinutes: number;
}

export interface SubjectFocusStat {
  subjectId: EntityId | null;
  name: string;
  color: string;
  icon: SubjectIconName | null;
  isUnassigned: boolean;
  focusMinutes: number;
  focusMinutesRounded: number;
  sessionsCount: number;
  percentage: number;
}

export const UNASSIGNED_SUBJECT_LABEL = "Không có môn học";
export const UNASSIGNED_SUBJECT_COLOR = "#64748B";

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export function getMonthDateRange(anchorDate: CalendarDateString): {
  startDate: CalendarDateString;
  endDate: CalendarDateString;
} {
  const { year, month } = parseCalendarDateParts(anchorDate);
  const lastDay = getDaysInMonth(year, month);
  return {
    startDate: formatCalendarDateParts({ year, month, day: 1 }),
    endDate: formatCalendarDateParts({ year, month, day: lastDay }),
  };
}

/**
 * Strict filter for statistics:
 * type === "focus" && status === "completed" && completed === true, deduplicated by id.
 */
export function getStrictCompletedFocusSessions(
  sessions: readonly PomodoroSession[],
): PomodoroSession[] {
  return getUniqueCompletedFocusSessions(sessions).filter(
    (session) => session.status === "completed",
  );
}

function countCompletedBreakSessions(
  sessions: readonly PomodoroSession[],
): number {
  const seenIds = new Set<string>();
  let count = 0;

  for (const session of sessions) {
    if (seenIds.has(session.id)) {
      continue;
    }
    if (
      (session.type === "short_break" || session.type === "long_break") &&
      session.status === "completed" &&
      session.completed
    ) {
      seenIds.add(session.id);
      count += 1;
    }
  }

  return count;
}

function roundHours1(minutes: number): number {
  return Math.round((minutes / 60) * 10) / 10;
}

function filterSessionsByDateRange(
  strictFocusSessions: readonly PomodoroSession[],
  startDate: CalendarDateString,
  endDate: CalendarDateString,
  timezone: string,
): PomodoroSession[] {
  return strictFocusSessions.filter((session) => {
    const date = toCalendarDateInTimezone(
      session.endedAt ?? session.startedAt,
      timezone,
    );
    return date >= startDate && date <= endDate;
  });
}

export function getStatisticsOverview(
  sessions: readonly PomodoroSession[],
  todayDate: CalendarDateString,
  timezone: string,
): StatisticsOverview {
  const strictFocus = getStrictCompletedFocusSessions(sessions);
  const totalFocusMinutes = calculateCompletedFocusMinutes(strictFocus);
  const totalFocusSessionsCount = strictFocus.length;
  const averageFocusMinutes =
    totalFocusSessionsCount > 0
      ? Math.round((totalFocusMinutes / totalFocusSessionsCount) * 10) / 10
      : 0;

  const todaySessions = filterSessionsByDateRange(
    strictFocus,
    todayDate,
    todayDate,
    timezone,
  );
  const todayFocusMinutes = calculateCompletedFocusMinutes(todaySessions);

  const week = getWeekRange(todayDate);
  const weekSessions = filterSessionsByDateRange(
    strictFocus,
    week.startDate,
    week.endDate,
    timezone,
  );
  const currentWeekFocusMinutes = calculateCompletedFocusMinutes(weekSessions);

  const month = getMonthDateRange(todayDate);
  const monthSessions = filterSessionsByDateRange(
    strictFocus,
    month.startDate,
    month.endDate,
    timezone,
  );
  const currentMonthFocusMinutes =
    calculateCompletedFocusMinutes(monthSessions);

  return {
    totalFocusMinutes,
    totalFocusMinutesRounded: Math.round(totalFocusMinutes),
    totalFocusHours: roundHours1(totalFocusMinutes),
    totalFocusSessionsCount,
    averageFocusMinutes,
    completedBreakSessionsCount: countCompletedBreakSessions(sessions),
    todayFocusMinutes,
    todayFocusMinutesRounded: Math.round(todayFocusMinutes),
    todayFocusHours: roundHours1(todayFocusMinutes),
    currentWeekFocusMinutes,
    currentWeekFocusMinutesRounded: Math.round(currentWeekFocusMinutes),
    currentWeekFocusHours: roundHours1(currentWeekFocusMinutes),
    currentMonthFocusMinutes,
    currentMonthFocusMinutesRounded: Math.round(currentMonthFocusMinutes),
    currentMonthFocusHours: roundHours1(currentMonthFocusMinutes),
  };
}

export function getDailyFocusStatsForWeek(
  sessions: readonly PomodoroSession[],
  weekAnchorDate: CalendarDateString,
  timezone: string,
): WeeklyDailyStats {
  const week = getWeekRange(weekAnchorDate);
  const strictFocus = getStrictCompletedFocusSessions(sessions);

  const sessionsByDate = new Map<CalendarDateString, PomodoroSession[]>();
  for (const day of week.days) {
    sessionsByDate.set(day.date, []);
  }

  for (const session of strictFocus) {
    const date = toCalendarDateInTimezone(
      session.endedAt ?? session.startedAt,
      timezone,
    );
    const bucket = sessionsByDate.get(date);
    if (bucket) {
      bucket.push(session);
    }
  }

  let totalMinutes = 0;
  let totalSessionsCount = 0;
  let maxDailyMinutes = 0;

  const days: DailyFocusStat[] = week.days.map((day) => {
    const daySessions = sessionsByDate.get(day.date) ?? [];
    const focusMinutes = calculateCompletedFocusMinutes(daySessions);
    totalMinutes += focusMinutes;
    totalSessionsCount += daySessions.length;
    if (focusMinutes > maxDailyMinutes) {
      maxDailyMinutes = focusMinutes;
    }
    return {
      day,
      focusMinutes,
      focusMinutesRounded: Math.round(focusMinutes),
      sessionsCount: daySessions.length,
    };
  });

  const roundedTotal = Math.round(totalMinutes * 100) / 100;

  return {
    startDate: week.startDate,
    endDate: week.endDate,
    days,
    totalMinutes: roundedTotal,
    totalMinutesRounded: Math.round(roundedTotal),
    totalSessionsCount,
    maxDailyMinutes,
  };
}

export function getSubjectFocusDistribution(
  sessions: readonly PomodoroSession[],
  subjects: readonly Subject[],
): SubjectFocusStat[] {
  const strictFocus = getStrictCompletedFocusSessions(sessions);
  if (strictFocus.length === 0) {
    return [];
  }

  const totalFocusMinutes = calculateCompletedFocusMinutes(strictFocus);
  const subjectsById = new Map(
    subjects.map((subject) => [subject.id, subject]),
  );

  const grouped = new Map<string, PomodoroSession[]>();
  const UNASSIGNED_KEY = "__unassigned__";

  for (const session of strictFocus) {
    const key =
      session.subjectId !== null && subjectsById.has(session.subjectId)
        ? session.subjectId
        : UNASSIGNED_KEY;
    const list = grouped.get(key) ?? [];
    list.push(session);
    grouped.set(key, list);
  }

  const stats: SubjectFocusStat[] = [];
  for (const [key, groupSessions] of grouped.entries()) {
    const focusMinutes = calculateCompletedFocusMinutes(groupSessions);
    const percentage =
      totalFocusMinutes > 0
        ? Math.round((focusMinutes / totalFocusMinutes) * 1000) / 10
        : 0;

    if (key === UNASSIGNED_KEY) {
      stats.push({
        subjectId: null,
        name: UNASSIGNED_SUBJECT_LABEL,
        color: UNASSIGNED_SUBJECT_COLOR,
        icon: null,
        isUnassigned: true,
        focusMinutes,
        focusMinutesRounded: Math.round(focusMinutes),
        sessionsCount: groupSessions.length,
        percentage,
      });
    } else {
      const subject = subjectsById.get(key)!;
      stats.push({
        subjectId: subject.id,
        name: subject.name,
        color: subject.color,
        icon: subject.icon,
        isUnassigned: false,
        focusMinutes,
        focusMinutesRounded: Math.round(focusMinutes),
        sessionsCount: groupSessions.length,
        percentage,
      });
    }
  }

  return stats.sort((a, b) => {
    if (b.focusMinutes !== a.focusMinutes) {
      return b.focusMinutes - a.focusMinutes;
    }
    if (a.isUnassigned !== b.isUnassigned) {
      return a.isUnassigned ? 1 : -1;
    }
    return a.name.localeCompare(b.name, "vi");
  });
}
