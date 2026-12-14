import { isValidCalendarDate } from "@/lib/domain/date-time";
import type { CalendarDateString, Task } from "@/lib/domain/types";

export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

export interface WeekDayDescriptor {
  date: CalendarDateString;
  weekdayIndex: number; // 0 = Monday .. 6 = Sunday
  weekdayLabel: string;
  shortWeekdayLabel: string;
  dayOfMonth: number;
  month: number;
  year: number;
}

export interface WeekRange {
  startDate: CalendarDateString;
  endDate: CalendarDateString;
  days: readonly WeekDayDescriptor[];
}

export interface DayTaskBuckets {
  timed: Task[];
  untimed: Task[];
}

const WEEKDAY_LABELS_VI = [
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
  "Chủ nhật",
] as const;

const SHORT_WEEKDAY_LABELS_VI = [
  "T2",
  "T3",
  "T4",
  "T5",
  "T6",
  "T7",
  "CN",
] as const;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function pad4(value: number): string {
  return String(value).padStart(4, "0");
}

export function parseCalendarDateParts(
  date: CalendarDateString,
): CalendarDateParts {
  if (!isValidCalendarDate(date)) {
    throw new Error(`Invalid calendar date (expected YYYY-MM-DD): ${date}`);
  }

  const [yearStr, monthStr, dayStr] = date.split("-");
  return {
    year: Number(yearStr),
    month: Number(monthStr),
    day: Number(dayStr),
  };
}

export function formatCalendarDateParts(
  parts: CalendarDateParts,
): CalendarDateString {
  return `${pad4(parts.year)}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

/**
 * Pure integer proleptic Gregorian day number relative to 1970-01-01 (Howard Hinnant's algorithm).
 * Avoids `Date` construction and timezone/DST shifts completely.
 */
export function calendarDateToEpochDay(date: CalendarDateString): number {
  const { year: rawYear, month, day } = parseCalendarDateParts(date);
  const year = rawYear - (month <= 2 ? 1 : 0);
  const era = Math.floor(year / 400);
  const yoe = year - era * 400; // [0, 399]
  const doy =
    Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1; // [0, 365]
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy; // [0, 146096]
  return era * 146097 + doe - 719468;
}

/**
 * Inverse of `calendarDateToEpochDay`: converts integer epoch day back to `YYYY-MM-DD`.
 */
export function epochDayToCalendarDate(epochDay: number): CalendarDateString {
  const z = epochDay + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097; // [0, 146096]
  const yoe = Math.floor(
    (doe -
      Math.floor(doe / 1460) +
      Math.floor(doe / 36524) -
      Math.floor(doe / 146096)) /
      365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  const year = y + (month <= 2 ? 1 : 0);

  return formatCalendarDateParts({ year, month, day });
}

export function addDaysToCalendarDate(
  date: CalendarDateString,
  deltaDays: number,
): CalendarDateString {
  if (!Number.isInteger(deltaDays)) {
    throw new Error(`deltaDays must be an integer, received ${deltaDays}`);
  }
  return epochDayToCalendarDate(calendarDateToEpochDay(date) + deltaDays);
}

/**
 * Returns 0 for Monday through 6 for Sunday.
 * 1970-01-01 (epochDay 0) was Thursday (index 3 in Monday-first numbering).
 */
export function getWeekdayIndexMondayFirst(date: CalendarDateString): number {
  const epochDay = calendarDateToEpochDay(date);
  return (((epochDay + 3) % 7) + 7) % 7;
}

export function getWeekStartMonday(
  date: CalendarDateString,
): CalendarDateString {
  const offsetFromMonday = getWeekdayIndexMondayFirst(date);
  return addDaysToCalendarDate(date, -offsetFromMonday);
}

export function getWeekRange(anchorDate: CalendarDateString): WeekRange {
  const startDate = getWeekStartMonday(anchorDate);
  const days: WeekDayDescriptor[] = [];

  for (let i = 0; i < 7; i += 1) {
    const date = addDaysToCalendarDate(startDate, i);
    const parts = parseCalendarDateParts(date);
    days.push({
      date,
      weekdayIndex: i,
      weekdayLabel: WEEKDAY_LABELS_VI[i],
      shortWeekdayLabel: SHORT_WEEKDAY_LABELS_VI[i],
      dayOfMonth: parts.day,
      month: parts.month,
      year: parts.year,
    });
  }

  return {
    startDate,
    endDate: days[6].date,
    days,
  };
}

export function shiftWeek(
  anchorDate: CalendarDateString,
  deltaWeeks: number,
): CalendarDateString {
  if (!Number.isInteger(deltaWeeks)) {
    throw new Error(`deltaWeeks must be an integer, received ${deltaWeeks}`);
  }
  return addDaysToCalendarDate(getWeekStartMonday(anchorDate), deltaWeeks * 7);
}

export function formatDayMonth(
  day: Pick<WeekDayDescriptor, "dayOfMonth" | "month">,
): string {
  return `${pad2(day.dayOfMonth)}/${pad2(day.month)}`;
}

export function formatWeekRangeLabel(
  startDate: CalendarDateString,
  endDate: CalendarDateString,
): string {
  const start = parseCalendarDateParts(startDate);
  const end = parseCalendarDateParts(endDate);

  if (start.year === end.year && start.month === end.month) {
    return `${pad2(start.day)} – ${pad2(end.day)}/${pad2(end.month)}/${end.year}`;
  }

  if (start.year === end.year) {
    return `${pad2(start.day)}/${pad2(start.month)} – ${pad2(end.day)}/${pad2(end.month)}/${end.year}`;
  }

  return `${pad2(start.day)}/${pad2(start.month)}/${start.year} – ${pad2(end.day)}/${pad2(end.month)}/${end.year}`;
}

/**
 * Deterministic Task sorting order for Weekly Schedule (DEC-012):
 * 1. `scheduledDate` ascending (`YYYY-MM-DD`).
 * 2. Tasks with `startTime` before tasks without `startTime`.
 * 3. `startTime` ascending (`HH:mm`), then `endTime` ascending (non-null first).
 * 4. `createdAt` ascending (ISO UTC).
 * 5. `title` ascending (`vi` Unicode collation), then `id` ascending.
 */
export function compareTasksForSchedule(a: Task, b: Task): number {
  if (a.scheduledDate !== b.scheduledDate) {
    return a.scheduledDate < b.scheduledDate ? -1 : 1;
  }

  const aHasStart = a.startTime !== null;
  const bHasStart = b.startTime !== null;

  if (aHasStart !== bHasStart) {
    return aHasStart ? -1 : 1;
  }

  if (a.startTime !== null && b.startTime !== null) {
    if (a.startTime !== b.startTime) {
      return a.startTime < b.startTime ? -1 : 1;
    }
  }

  if (a.endTime !== b.endTime) {
    if (a.endTime === null) return 1;
    if (b.endTime === null) return -1;
    return a.endTime < b.endTime ? -1 : 1;
  }

  if (a.createdAt !== b.createdAt) {
    return a.createdAt < b.createdAt ? -1 : 1;
  }

  const titleOrder = a.title.localeCompare(b.title, "vi");
  if (titleOrder !== 0) {
    return titleOrder;
  }

  return a.id.localeCompare(b.id);
}

export function sortTasksForSchedule(tasks: readonly Task[]): Task[] {
  return [...tasks].sort(compareTasksForSchedule);
}

export function groupTasksByWeekDay(
  tasks: readonly Task[],
  days: readonly WeekDayDescriptor[],
): Map<CalendarDateString, DayTaskBuckets> {
  const buckets = new Map<CalendarDateString, DayTaskBuckets>();
  for (const day of days) {
    buckets.set(day.date, { timed: [], untimed: [] });
  }

  for (const task of sortTasksForSchedule(tasks)) {
    const dayBucket = buckets.get(task.scheduledDate);
    if (!dayBucket) continue;

    if (task.startTime !== null) {
      dayBucket.timed.push(task);
    } else {
      dayBucket.untimed.push(task);
    }
  }

  return buckets;
}
