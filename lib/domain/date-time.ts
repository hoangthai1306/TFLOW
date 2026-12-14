import type {
  CalendarDateString,
  ClockTimeString,
  IsoUtcTimestamp,
} from "@/lib/domain/types";

const ISO_UTC_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const CALENDAR_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK_TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const DEFAULT_FALLBACK_TIMEZONE = "Asia/Ho_Chi_Minh";

export function nowIsoUtc(): IsoUtcTimestamp {
  return new Date().toISOString();
}

export function isValidIsoUtcTimestamp(value: string): boolean {
  if (!ISO_UTC_REGEX.test(value)) {
    return false;
  }
  const parsed = Date.parse(value);
  return !Number.isNaN(parsed);
}

export function isValidCalendarDate(value: string): boolean {
  const match = CALENDAR_DATE_REGEX.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function isValidClockTime(value: string): boolean {
  return CLOCK_TIME_REGEX.test(value);
}

export function clockTimeToMinutes(clockTime: ClockTimeString): number {
  const match = CLOCK_TIME_REGEX.exec(clockTime);
  if (!match) {
    throw new Error(`Invalid clock time format: ${clockTime}`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isValidIanaTimezone(timezone: string): boolean {
  if (!timezone || timezone.trim().length === 0) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function detectSystemTimezone(
  fallback: string = DEFAULT_FALLBACK_TIMEZONE,
): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && isValidIanaTimezone(resolved)) {
      return resolved;
    }
  } catch {
    // Ignore and use fallback
  }
  return fallback;
}

/**
 * Converts an ISO UTC instant into a `YYYY-MM-DD` calendar date in the user's configured IANA timezone.
 */
export function toCalendarDateInTimezone(
  isoTimestamp: IsoUtcTimestamp,
  timezone: string,
): CalendarDateString {
  if (!isValidIsoUtcTimestamp(isoTimestamp)) {
    throw new Error(`Invalid ISO UTC timestamp: ${isoTimestamp}`);
  }
  if (!isValidIanaTimezone(timezone)) {
    throw new Error(`Invalid IANA timezone: ${timezone}`);
  }

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(new Date(isoTimestamp));
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Failed to format calendar date parts.");
  }

  return `${year}-${month}-${day}`;
}
