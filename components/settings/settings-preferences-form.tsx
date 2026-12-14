"use client";

import { useEffect, useState, type FormEvent } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import {
  applyThemeToDocument,
  notifyThemeChanged,
} from "@/components/theme/theme-provider";
import {
  ErrorState,
  FOCUS_RING_CLASSES,
  LoadingState,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";
import { settingsRepository } from "@/lib/db";
import {
  DEFAULT_SETTINGS_VALUES,
  type Settings,
  type ThemeMode,
} from "@/lib/domain/types";
import { updateSettingsInputSchema } from "@/lib/validation/schemas";

type SettingsPort = Pick<typeof settingsRepository, "get" | "update">;

export interface SettingsPreferencesFormProps {
  settingsRepo?: SettingsPort;
  revision?: number;
}

interface FormValues {
  focusMinutes: string;
  shortBreakMinutes: string;
  longBreakMinutes: string;
  dailyGoalMinutes: string;
  timezone: string;
  theme: ThemeMode;
}

type FieldName = Exclude<keyof FormValues, "theme">;
type FieldErrors = Partial<Record<FieldName, string>>;

const COMMON_TIMEZONES = [
  "Asia/Ho_Chi_Minh",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Seoul",
  "UTC",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "Australia/Sydney",
] as const;

const THEME_OPTIONS: readonly {
  value: ThemeMode;
  label: string;
  description: string;
}[] = [
  {
    value: "light",
    label: "Sáng",
    description: "Nền trung tính sáng, tương phản rõ cho môi trường đủ sáng.",
  },
  {
    value: "dark",
    label: "Tối",
    description: "Nền tối dịu mắt, giảm chói khi học buổi tối.",
  },
] as const;

function settingsToFormValues(settings: Settings): FormValues {
  return {
    focusMinutes: String(settings.focusMinutes),
    shortBreakMinutes: String(settings.shortBreakMinutes),
    longBreakMinutes: String(settings.longBreakMinutes),
    dailyGoalMinutes: String(settings.dailyGoalMinutes),
    timezone: settings.timezone,
    theme: settings.theme,
  };
}

function parseStrictNumberInput(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return Number.NaN;
  }
  return Number(trimmed);
}

function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function SettingsPreferencesForm({
  settingsRepo = settingsRepository,
  revision = 0,
}: SettingsPreferencesFormProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingTheme, setIsSavingTheme] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [values, setValues] = useState<FormValues>({
    focusMinutes: String(DEFAULT_SETTINGS_VALUES.focusMinutes),
    shortBreakMinutes: String(DEFAULT_SETTINGS_VALUES.shortBreakMinutes),
    longBreakMinutes: String(DEFAULT_SETTINGS_VALUES.longBreakMinutes),
    dailyGoalMinutes: String(DEFAULT_SETTINGS_VALUES.dailyGoalMinutes),
    timezone: "Asia/Ho_Chi_Minh",
    theme: DEFAULT_SETTINGS_VALUES.theme,
  });
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const loaded = await settingsRepo.get();
        if (cancelled) {
          return;
        }
        setValues(settingsToFormValues(loaded));
        applyThemeToDocument(loaded.theme);
        setFieldErrors({});
        setLoadError(null);
        setSaveError(null);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            extractErrorMessage(
              error,
              "Không thể tải cấu hình ứng dụng từ IndexedDB.",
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
  }, [revision, reloadNonce, settingsRepo]);

  const handleRetry = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadNonce((n) => n + 1);
  };

  const handleFieldChange = (field: FieldName, nextValue: string) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    setSaveSuccess(null);
    setSaveError(null);
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  };

  const handleThemeChange = async (nextTheme: ThemeMode) => {
    if (isSaving || isSavingTheme || values.theme === nextTheme) {
      return;
    }

    const previousTheme = values.theme;
    setValues((prev) => ({ ...prev, theme: nextTheme }));
    notifyThemeChanged(nextTheme);
    setIsSavingTheme(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const saved = await settingsRepo.update({ theme: nextTheme });
      setValues((prev) => ({ ...prev, theme: saved.theme }));
      notifyThemeChanged(saved.theme);
      setSaveSuccess(
        saved.theme === "dark"
          ? "Đã chuyển sang giao diện Tối và lưu vào IndexedDB."
          : "Đã chuyển sang giao diện Sáng và lưu vào IndexedDB.",
      );
    } catch (error) {
      setValues((prev) => ({ ...prev, theme: previousTheme }));
      notifyThemeChanged(previousTheme);
      setSaveError(
        extractErrorMessage(
          error,
          "Không thể lưu chế độ giao diện. Đã khôi phục giao diện trước đó.",
        ),
      );
    } finally {
      setIsSavingTheme(false);
    }
  };

  const handleRestoreDefaults = () => {
    setValues((prev) => ({
      ...prev,
      focusMinutes: String(DEFAULT_SETTINGS_VALUES.focusMinutes),
      shortBreakMinutes: String(DEFAULT_SETTINGS_VALUES.shortBreakMinutes),
      longBreakMinutes: String(DEFAULT_SETTINGS_VALUES.longBreakMinutes),
      dailyGoalMinutes: String(DEFAULT_SETTINGS_VALUES.dailyGoalMinutes),
    }));
    setFieldErrors({});
    setSaveError(null);
    setSaveSuccess(
      "Đã điền mặc định 50/10/15/120 phút. Nhấn Lưu cấu hình để áp dụng.",
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || isSavingTheme) {
      return;
    }

    setSaveSuccess(null);
    setSaveError(null);

    const candidate = {
      focusMinutes: parseStrictNumberInput(values.focusMinutes),
      shortBreakMinutes: parseStrictNumberInput(values.shortBreakMinutes),
      longBreakMinutes: parseStrictNumberInput(values.longBreakMinutes),
      dailyGoalMinutes: parseStrictNumberInput(values.dailyGoalMinutes),
      timezone: values.timezone.trim(),
      theme: values.theme,
    };

    const parsed = updateSettingsInputSchema.safeParse(candidate);
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as FieldName | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSaving(true);

    try {
      const saved = await settingsRepo.update(parsed.data);
      setValues(settingsToFormValues(saved));
      notifyThemeChanged(saved.theme);
      setSaveSuccess(
        "Đã lưu cấu hình Pomodoro, mục tiêu ngày, múi giờ và giao diện.",
      );
    } catch (error) {
      setSaveError(
        extractErrorMessage(
          error,
          "Không thể lưu cấu hình. Dữ liệu bạn nhập vẫn được giữ nguyên.",
        ),
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <LoadingState title="Đang tải cấu hình ứng dụng..." lines={3} />;
  }

  if (loadError) {
    return (
      <ErrorState
        title="Không thể tải cấu hình ứng dụng"
        description={loadError}
        onRetry={handleRetry}
      />
    );
  }

  const isBusy = isSaving || isSavingTheme;

  return (
    <section
      aria-labelledby="settings-preferences-heading"
      className="space-y-5 border-t border-slate-200 pt-8"
    >
      <div>
        <h2
          id="settings-preferences-heading"
          className="text-lg font-semibold tracking-tight text-slate-950"
        >
          Cấu hình Pomodoro, giao diện, mục tiêu ngày &amp; múi giờ
        </h2>
        <p className="mt-1 text-sm text-slate-600"></p>
      </div>

      {saveError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 border border-rose-200 border-l-4 border-l-rose-700 bg-rose-50/70 px-4 py-3 text-sm text-rose-900"
        >
          <SolarIcon
            name="warning"
            className="mt-0.5 size-4 shrink-0 text-rose-700"
          />
          <span>{saveError}</span>
        </div>
      ) : null}

      {saveSuccess ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 border border-emerald-200 border-l-4 border-l-emerald-700 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-950"
        >
          <SolarIcon
            name="check"
            className="size-4 shrink-0 text-emerald-700"
          />
          <span>{saveSuccess}</span>
        </div>
      ) : null}

      <form
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="border border-slate-200 bg-white p-6"
      >
        {/* Theme Selector (Light / Dark) */}
        <fieldset
          disabled={isBusy}
          className="mb-6 border-b border-slate-200 pb-6"
        >
          <legend className="text-sm font-semibold text-slate-950">
            Giao diện
          </legend>
          <p className="mt-1 text-xs text-slate-500"></p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {THEME_OPTIONS.map((option) => {
              const selected = values.theme === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-700 ${
                    selected
                      ? "border-teal-700 bg-teal-50/80 text-teal-950"
                      : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                  } ${isBusy ? "cursor-not-allowed opacity-60" : ""}`}
                >
                  <input
                    type="radio"
                    name="theme"
                    value={option.value}
                    checked={selected}
                    disabled={isBusy}
                    aria-label={`Giao diện ${option.label}`}
                    onChange={() => void handleThemeChange(option.value)}
                    className={`mt-0.5 ${FOCUS_RING_CLASSES}`}
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 font-semibold">
                      <span>{option.label}</span>
                      {selected ? (
                        <span className="rounded bg-teal-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          Đang dùng
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {option.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-6">
          {/* Focus minutes */}
          <div>
            <label
              htmlFor="settings-focus-minutes"
              className="block text-sm font-medium text-slate-900"
            >
              Thời lượng Focus (phút)
            </label>
            <input
              id="settings-focus-minutes"
              name="focusMinutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={240}
              step={1}
              value={values.focusMinutes}
              disabled={isBusy}
              aria-invalid={Boolean(fieldErrors.focusMinutes)}
              aria-describedby={
                fieldErrors.focusMinutes
                  ? "settings-focus-minutes-error"
                  : "settings-focus-minutes-hint"
              }
              onChange={(e) =>
                handleFieldChange("focusMinutes", e.target.value)
              }
              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums text-slate-950 disabled:bg-slate-50 ${
                fieldErrors.focusMinutes
                  ? "border-rose-500"
                  : "border-slate-300"
              } ${FOCUS_RING_CLASSES}`}
            />
            {fieldErrors.focusMinutes ? (
              <p
                id="settings-focus-minutes-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700"
              >
                {fieldErrors.focusMinutes}
              </p>
            ) : (
              <p
                id="settings-focus-minutes-hint"
                className="mt-1 text-xs text-slate-500"
              >
                Mặc định {DEFAULT_SETTINGS_VALUES.focusMinutes} phút (1–240
                phút).
              </p>
            )}
          </div>

          {/* Short break minutes */}
          <div>
            <label
              htmlFor="settings-short-break-minutes"
              className="block text-sm font-medium text-slate-900"
            >
              Thời lượng nghỉ ngắn (phút)
            </label>
            <input
              id="settings-short-break-minutes"
              name="shortBreakMinutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              step={1}
              value={values.shortBreakMinutes}
              disabled={isBusy}
              aria-invalid={Boolean(fieldErrors.shortBreakMinutes)}
              aria-describedby={
                fieldErrors.shortBreakMinutes
                  ? "settings-short-break-minutes-error"
                  : "settings-short-break-minutes-hint"
              }
              onChange={(e) =>
                handleFieldChange("shortBreakMinutes", e.target.value)
              }
              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums text-slate-950 disabled:bg-slate-50 ${
                fieldErrors.shortBreakMinutes
                  ? "border-rose-500"
                  : "border-slate-300"
              } ${FOCUS_RING_CLASSES}`}
            />
            {fieldErrors.shortBreakMinutes ? (
              <p
                id="settings-short-break-minutes-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700"
              >
                {fieldErrors.shortBreakMinutes}
              </p>
            ) : (
              <p
                id="settings-short-break-minutes-hint"
                className="mt-1 text-xs text-slate-500"
              >
                Mặc định {DEFAULT_SETTINGS_VALUES.shortBreakMinutes} phút (1–120
                phút).
              </p>
            )}
          </div>

          {/* Long break minutes */}
          <div>
            <label
              htmlFor="settings-long-break-minutes"
              className="block text-sm font-medium text-slate-900"
            >
              Thời lượng nghỉ dài (phút)
            </label>
            <input
              id="settings-long-break-minutes"
              name="longBreakMinutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={180}
              step={1}
              value={values.longBreakMinutes}
              disabled={isBusy}
              aria-invalid={Boolean(fieldErrors.longBreakMinutes)}
              aria-describedby={
                fieldErrors.longBreakMinutes
                  ? "settings-long-break-minutes-error"
                  : "settings-long-break-minutes-hint"
              }
              onChange={(e) =>
                handleFieldChange("longBreakMinutes", e.target.value)
              }
              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums text-slate-950 disabled:bg-slate-50 ${
                fieldErrors.longBreakMinutes
                  ? "border-rose-500"
                  : "border-slate-300"
              } ${FOCUS_RING_CLASSES}`}
            />
            {fieldErrors.longBreakMinutes ? (
              <p
                id="settings-long-break-minutes-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700"
              >
                {fieldErrors.longBreakMinutes}
              </p>
            ) : (
              <p
                id="settings-long-break-minutes-hint"
                className="mt-1 text-xs text-slate-500"
              >
                Mặc định {DEFAULT_SETTINGS_VALUES.longBreakMinutes} phút sau mỗi
                4 phiên Focus (1–180 phút).
              </p>
            )}
          </div>

          {/* Daily goal minutes */}
          <div>
            <label
              htmlFor="settings-daily-goal-minutes"
              className="block text-sm font-medium text-slate-900"
            >
              Mục tiêu học mỗi ngày (phút)
            </label>
            <input
              id="settings-daily-goal-minutes"
              name="dailyGoalMinutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={1440}
              step={1}
              value={values.dailyGoalMinutes}
              disabled={isBusy}
              aria-invalid={Boolean(fieldErrors.dailyGoalMinutes)}
              aria-describedby={
                fieldErrors.dailyGoalMinutes
                  ? "settings-daily-goal-minutes-error"
                  : "settings-daily-goal-minutes-hint"
              }
              onChange={(e) =>
                handleFieldChange("dailyGoalMinutes", e.target.value)
              }
              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums text-slate-950 disabled:bg-slate-50 ${
                fieldErrors.dailyGoalMinutes
                  ? "border-rose-500"
                  : "border-slate-300"
              } ${FOCUS_RING_CLASSES}`}
            />
            {fieldErrors.dailyGoalMinutes ? (
              <p
                id="settings-daily-goal-minutes-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700"
              >
                {fieldErrors.dailyGoalMinutes}
              </p>
            ) : (
              <p
                id="settings-daily-goal-minutes-hint"
                className="mt-1 text-xs text-slate-500"
              >
                Mặc định {DEFAULT_SETTINGS_VALUES.dailyGoalMinutes} phút (1–1440
                phút).
              </p>
            )}
          </div>

          {/* Timezone */}
          <div className="col-span-2">
            <label
              htmlFor="settings-timezone"
              className="block text-sm font-medium text-slate-900"
            >
              Múi giờ (IANA Timezone)
            </label>
            <input
              id="settings-timezone"
              name="timezone"
              type="text"
              list="tflow-iana-timezones"
              value={values.timezone}
              disabled={isBusy}
              aria-invalid={Boolean(fieldErrors.timezone)}
              aria-describedby={
                fieldErrors.timezone
                  ? "settings-timezone-error"
                  : "settings-timezone-hint"
              }
              onChange={(e) => handleFieldChange("timezone", e.target.value)}
              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-950 disabled:bg-slate-50 ${
                fieldErrors.timezone ? "border-rose-500" : "border-slate-300"
              } ${FOCUS_RING_CLASSES}`}
            />
            <datalist id="tflow-iana-timezones">
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz} />
              ))}
            </datalist>
            {fieldErrors.timezone ? (
              <p
                id="settings-timezone-error"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-700"
              >
                {fieldErrors.timezone}
              </p>
            ) : (
              <p
                id="settings-timezone-hint"
                className="mt-1 text-xs text-slate-500"
              >
                Ví dụ: Asia/Ho_Chi_Minh, UTC, Asia/Tokyo. Thay đổi múi giờ không
                chỉnh sửa các timestamp lịch sử đã lưu (startedAt, endedAt,
                createdAt, updatedAt), chỉ áp dụng khi tính ranh giới ngày học
                và Streak.
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-4 border-t border-slate-200 pt-4">
          <button
            type="button"
            disabled={isBusy}
            onClick={handleRestoreDefaults}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
          >
            <SolarIcon name="refresh" className="size-3.5" />
            <span>Khôi phục mặc định 50/10</span>
          </button>

          <button
            type="submit"
            disabled={isBusy}
            className={`inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
          >
            <SolarIcon name="check" className="size-4" />
            <span>{isSaving ? "Đang lưu..." : "Lưu cấu hình"}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
