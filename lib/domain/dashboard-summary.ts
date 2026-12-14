import { toCalendarDateInTimezone } from "@/lib/domain/date-time";
import { calculateCompletedFocusMinutes } from "@/lib/domain/study-metrics";
import type {
  CalendarDateString,
  PomodoroSession,
  Settings,
  Subject,
  Task,
} from "@/lib/domain/types";
import { getWeekRange, sortTasksForSchedule } from "@/lib/domain/week-schedule";

export interface TodayTaskSummary {
  totalCount: number;
  completedCount: number;
  remainingCount: number;
}

export interface TodayStudySummary {
  todayDate: CalendarDateString;
  focusMinutes: number;
  focusMinutesRounded: number;
  focusHours: number;
  focusSessionsCount: number;
  dailyGoalMinutes: number;
  goalCompletionPercent: number;
  hasDailyGoal: boolean;
  hasReachedDailyGoal: boolean;
  tasks: TodayTaskSummary;
}

export interface AllTimeProgressSummary {
  totalFocusMinutes: number;
  totalFocusMinutesRounded: number;
  totalFocusHours: number;
  totalFocusSessionsCount: number;
}

export interface TopSubjectSummary {
  subject: Subject;
  minutes: number;
  minutesRounded: number;
}

export interface WeeklyStudySummary {
  weekStartDate: CalendarDateString;
  weekEndDate: CalendarDateString;
  studiedDaysCount: number;
  completedTasksCount: number;
  weeklyFocusMinutes: number;
  weeklyFocusMinutesRounded: number;
  subjectsCount: number;
  topSubject: TopSubjectSummary | null;
}

/**
 * Deduplicates by session ID and keeps strictly completed Focus sessions.
 * Cancelled sessions, breaks, and duplicate IDs are excluded.
 */
export function getUniqueCompletedFocusSessions(
  sessions: readonly PomodoroSession[],
): PomodoroSession[] {
  const seenIds = new Set<string>();
  const result: PomodoroSession[] = [];

  for (const session of sessions) {
    if (seenIds.has(session.id)) {
      continue;
    }
    if (
      session.type === "focus" &&
      session.completed &&
      session.status !== "cancelled"
    ) {
      seenIds.add(session.id);
      result.push(session);
    }
  }

  return result;
}

export function getCompletedFocusSessionsInRange(
  sessions: readonly PomodoroSession[],
  startDate: CalendarDateString,
  endDate: CalendarDateString,
  timezone: string,
): PomodoroSession[] {
  const uniqueFocus = getUniqueCompletedFocusSessions(sessions);

  return uniqueFocus.filter((session) => {
    const sessionDate = toCalendarDateInTimezone(
      session.endedAt ?? session.startedAt,
      timezone,
    );
    return sessionDate >= startDate && sessionDate <= endDate;
  });
}

export function getCompletedFocusMinutesInRange(
  sessions: readonly PomodoroSession[],
  startDate: CalendarDateString,
  endDate: CalendarDateString,
  timezone: string,
): number {
  const inRange = getCompletedFocusSessionsInRange(
    sessions,
    startDate,
    endDate,
    timezone,
  );
  return calculateCompletedFocusMinutes(inRange);
}

export function getTodayTaskSummary(
  tasks: readonly Task[],
  todayDate: CalendarDateString,
): TodayTaskSummary {
  let totalCount = 0;
  let completedCount = 0;

  for (const task of tasks) {
    if (task.scheduledDate !== todayDate) {
      continue;
    }
    totalCount += 1;
    if (task.status === "done") {
      completedCount += 1;
    }
  }

  return {
    totalCount,
    completedCount,
    remainingCount: totalCount - completedCount,
  };
}

export function getTodayStudySummary(
  sessions: readonly PomodoroSession[],
  tasks: readonly Task[],
  settings: Pick<Settings, "dailyGoalMinutes" | "timezone">,
  todayDate: CalendarDateString,
): TodayStudySummary {
  const todaySessions = getCompletedFocusSessionsInRange(
    sessions,
    todayDate,
    todayDate,
    settings.timezone,
  );
  const focusMinutes = calculateCompletedFocusMinutes(todaySessions);
  const focusMinutesRounded = Math.round(focusMinutes);
  const focusHours = Math.round((focusMinutes / 60) * 10) / 10;

  const dailyGoalMinutes = Math.max(0, settings.dailyGoalMinutes);
  const hasDailyGoal = dailyGoalMinutes > 0;
  const goalCompletionPercent = hasDailyGoal
    ? Math.min(
        100,
        Math.max(0, Math.round((focusMinutes / dailyGoalMinutes) * 100)),
      )
    : 0;

  return {
    todayDate,
    focusMinutes,
    focusMinutesRounded,
    focusHours,
    focusSessionsCount: todaySessions.length,
    dailyGoalMinutes,
    goalCompletionPercent,
    hasDailyGoal,
    hasReachedDailyGoal: hasDailyGoal && focusMinutes >= dailyGoalMinutes,
    tasks: getTodayTaskSummary(tasks, todayDate),
  };
}

export function getUpcomingTasks(
  tasks: readonly Task[],
  todayDate: CalendarDateString,
  limit = 8,
): Task[] {
  const pendingUpcoming = tasks.filter(
    (task) => task.status !== "done" && task.scheduledDate >= todayDate,
  );
  return sortTasksForSchedule(pendingUpcoming).slice(0, Math.max(0, limit));
}

export function getAllTimeProgressSummary(
  sessions: readonly PomodoroSession[],
): AllTimeProgressSummary {
  const uniqueFocus = getUniqueCompletedFocusSessions(sessions);
  const totalFocusMinutes = calculateCompletedFocusMinutes(uniqueFocus);

  return {
    totalFocusMinutes,
    totalFocusMinutesRounded: Math.round(totalFocusMinutes),
    totalFocusHours: Math.round((totalFocusMinutes / 60) * 10) / 10,
    totalFocusSessionsCount: uniqueFocus.length,
  };
}

export function getWeeklyStudySummary(
  sessions: readonly PomodoroSession[],
  tasks: readonly Task[],
  subjects: readonly Subject[],
  todayDate: CalendarDateString,
  timezone: string,
): WeeklyStudySummary {
  const week = getWeekRange(todayDate);
  const weeklySessions = getCompletedFocusSessionsInRange(
    sessions,
    week.startDate,
    week.endDate,
    timezone,
  );

  const studiedDateSet = new Set<CalendarDateString>();
  for (const session of weeklySessions) {
    studiedDateSet.add(
      toCalendarDateInTimezone(session.endedAt ?? session.startedAt, timezone),
    );
  }

  let completedTasksCount = 0;
  for (const task of tasks) {
    if (
      task.status === "done" &&
      task.scheduledDate >= week.startDate &&
      task.scheduledDate <= week.endDate
    ) {
      completedTasksCount += 1;
    }
  }

  const weeklyFocusMinutes = calculateCompletedFocusMinutes(weeklySessions);

  // Top subject across all completed focus sessions linked to an existing subject
  const allUniqueFocus = getUniqueCompletedFocusSessions(sessions);
  const sessionsBySubjectId = new Map<string, PomodoroSession[]>();
  for (const session of allUniqueFocus) {
    if (session.subjectId === null) {
      continue;
    }
    const list = sessionsBySubjectId.get(session.subjectId) ?? [];
    list.push(session);
    sessionsBySubjectId.set(session.subjectId, list);
  }

  let topSubject: TopSubjectSummary | null = null;
  for (const subject of subjects) {
    const subjectSessions = sessionsBySubjectId.get(subject.id);
    if (!subjectSessions || subjectSessions.length === 0) {
      continue;
    }
    const minutes = calculateCompletedFocusMinutes(subjectSessions);
    if (minutes <= 0) {
      continue;
    }
    if (!topSubject || minutes > topSubject.minutes) {
      topSubject = {
        subject,
        minutes,
        minutesRounded: Math.round(minutes),
      };
    }
  }

  return {
    weekStartDate: week.startDate,
    weekEndDate: week.endDate,
    studiedDaysCount: studiedDateSet.size,
    completedTasksCount,
    weeklyFocusMinutes,
    weeklyFocusMinutesRounded: Math.round(weeklyFocusMinutes),
    subjectsCount: subjects.length,
    topSubject,
  };
}

export function formatHoursDecimal(hours: number): string {
  const safe = Number.isFinite(hours) ? Math.max(0, hours) : 0;
  return Number.isInteger(safe) ? `${safe} giờ` : `${safe.toFixed(1)} giờ`;
}
