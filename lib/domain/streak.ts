import { toCalendarDateInTimezone } from "@/lib/domain/date-time";
import { getStrictCompletedFocusSessions } from "@/lib/domain/statistics";
import type { CalendarDateString, PomodoroSession } from "@/lib/domain/types";
import {
  addDaysToCalendarDate,
  calendarDateToEpochDay,
} from "@/lib/domain/week-schedule";

export type StreakStatus = "active_today" | "at_risk_today" | "broken";

export interface StreakSummary {
  readonly currentStreakDays: number;
  readonly longestStreakDays: number;
  readonly todayStudied: boolean;
  readonly lastStudyDate: CalendarDateString | null;
  readonly studyDates: readonly CalendarDateString[];
  readonly currentStreakStartDate: CalendarDateString | null;
  readonly currentStreakEndDate: CalendarDateString | null;
  readonly status: StreakStatus;
}

/**
 * Extracts unique sorted ascending YYYY-MM-DD study dates from strict completed Focus sessions
 * in the given timezone. Multiple sessions on the same day count as a single study date.
 * When `maxDate` is provided, dates strictly in the future (`date > maxDate`) are excluded.
 */
export function getStudyDates(
  sessions: readonly PomodoroSession[],
  timezone: string,
  maxDate?: CalendarDateString,
): CalendarDateString[] {
  const strictFocus = getStrictCompletedFocusSessions(sessions);
  const dateSet = new Set<CalendarDateString>();

  for (const session of strictFocus) {
    const calendarDate = toCalendarDateInTimezone(
      session.endedAt ?? session.startedAt,
      timezone,
    );
    if (maxDate !== undefined && calendarDate > maxDate) {
      continue;
    }
    dateSet.add(calendarDate);
  }

  return Array.from(dateSet).sort();
}

/**
 * Calculates current consecutive-day streak relative to `todayDate`:
 * - Future dates (`> todayDate`) are ignored.
 * - If `todayDate` has a completed Focus session: count consecutively backward from `todayDate`.
 * - Else if yesterday has a completed Focus session: keep current streak alive during today.
 * - Else (last study date is before yesterday or none): return 0.
 */
export function calculateCurrentStreak(
  studyDates: readonly CalendarDateString[],
  todayDate: CalendarDateString,
): number {
  const eligible = studyDates.filter((date) => date <= todayDate);
  if (eligible.length === 0) {
    return 0;
  }

  const dateSet = new Set(eligible);
  const yesterdayDate = addDaysToCalendarDate(todayDate, -1);

  let cursor: CalendarDateString;
  if (dateSet.has(todayDate)) {
    cursor = todayDate;
  } else if (dateSet.has(yesterdayDate)) {
    cursor = yesterdayDate;
  } else {
    return 0;
  }

  let streak = 0;
  while (dateSet.has(cursor)) {
    streak += 1;
    cursor = addDaysToCalendarDate(cursor, -1);
  }

  return streak;
}

/**
 * Calculates the longest consecutive-day streak across `studyDates` (order-independent).
 * Uses pure integer epoch-day math (no `Date` parsing, handles leap years & year rollovers).
 */
export function calculateLongestStreak(
  studyDates: readonly CalendarDateString[],
): number {
  if (studyDates.length === 0) {
    return 0;
  }

  const uniqueSorted = Array.from(new Set(studyDates)).sort();
  let longest = 1;
  let currentRun = 1;
  let prevEpochDay = calendarDateToEpochDay(uniqueSorted[0]);

  for (let i = 1; i < uniqueSorted.length; i += 1) {
    const epochDay = calendarDateToEpochDay(uniqueSorted[i]);
    if (epochDay === prevEpochDay + 1) {
      currentRun += 1;
      if (currentRun > longest) {
        longest = currentRun;
      }
    } else {
      currentRun = 1;
    }
    prevEpochDay = epochDay;
  }

  return longest;
}

export function getStreakSummary(
  sessions: readonly PomodoroSession[],
  timezone: string,
  todayDate: CalendarDateString,
): StreakSummary {
  const studyDates = getStudyDates(sessions, timezone, todayDate);
  const dateSet = new Set(studyDates);
  const todayStudied = dateSet.has(todayDate);
  const currentStreakDays = calculateCurrentStreak(studyDates, todayDate);
  const longestStreakDays = calculateLongestStreak(studyDates);
  const lastStudyDate =
    studyDates.length > 0 ? studyDates[studyDates.length - 1] : null;

  let currentStreakEndDate: CalendarDateString | null = null;
  let currentStreakStartDate: CalendarDateString | null = null;

  if (currentStreakDays > 0) {
    currentStreakEndDate = todayStudied
      ? todayDate
      : addDaysToCalendarDate(todayDate, -1);
    currentStreakStartDate = addDaysToCalendarDate(
      currentStreakEndDate,
      -(currentStreakDays - 1),
    );
  }

  const status: StreakStatus = todayStudied
    ? "active_today"
    : currentStreakDays > 0
      ? "at_risk_today"
      : "broken";

  return {
    currentStreakDays,
    longestStreakDays,
    todayStudied,
    lastStudyDate,
    studyDates,
    currentStreakStartDate,
    currentStreakEndDate,
    status,
  };
}
