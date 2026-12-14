import { getLocalDb, type TflowDatabase } from "@/lib/db/database";
import { DataValidationError } from "@/lib/db/errors";
import { detectSystemTimezone, nowIsoUtc } from "@/lib/domain/date-time";
import {
  DEFAULT_SETTINGS_VALUES,
  LEGACY_DEFAULT_SETTINGS_VALUES,
  SETTINGS_SINGLETON_ID,
  type IsoUtcTimestamp,
  type Settings,
  type SettingsRecord,
  type ThemeMode,
  type UpdateSettingsInput,
} from "@/lib/domain/types";
import {
  settingsRecordSchema,
  updateSettingsInputSchema,
} from "@/lib/validation/schemas";

export function buildDefaultSettings(
  updatedAt: IsoUtcTimestamp = nowIsoUtc(),
): Settings {
  return {
    focusMinutes: DEFAULT_SETTINGS_VALUES.focusMinutes,
    shortBreakMinutes: DEFAULT_SETTINGS_VALUES.shortBreakMinutes,
    longBreakMinutes: DEFAULT_SETTINGS_VALUES.longBreakMinutes,
    dailyGoalMinutes: DEFAULT_SETTINGS_VALUES.dailyGoalMinutes,
    timezone: detectSystemTimezone(),
    theme: DEFAULT_SETTINGS_VALUES.theme,
    updatedAt,
  };
}

export interface LegacySettingsRecordLike {
  id: typeof SETTINGS_SINGLETON_ID;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  dailyGoalMinutes: number;
  timezone: string;
  theme?: ThemeMode;
  updatedAt: IsoUtcTimestamp;
}

/**
 * Safely migrates a pre-upgrade settings record (DEC-022 & DEC-023):
 * - If `theme` is missing AND all 4 durations match the exact legacy factory defaults
 *   (25 / 5 / 15 / 120), upgrades to 50 / 10 / 15 / 120 with `theme: "light"`.
 * - If `theme` is missing AND any duration was customized by the user, preserves all
 *   user-customized durations and only appends `theme: "light"`.
 * - If `theme` is already present, returns the record unchanged.
 */
export function migrateLegacySettingsRecord(record: LegacySettingsRecordLike): {
  settings: Settings;
  didMigrate: boolean;
} {
  if (record.theme === "light" || record.theme === "dark") {
    return {
      settings: {
        focusMinutes: record.focusMinutes,
        shortBreakMinutes: record.shortBreakMinutes,
        longBreakMinutes: record.longBreakMinutes,
        dailyGoalMinutes: record.dailyGoalMinutes,
        timezone: record.timezone,
        theme: record.theme,
        updatedAt: record.updatedAt,
      },
      didMigrate: false,
    };
  }

  const isExactLegacyFactoryDefault =
    record.focusMinutes === LEGACY_DEFAULT_SETTINGS_VALUES.focusMinutes &&
    record.shortBreakMinutes ===
      LEGACY_DEFAULT_SETTINGS_VALUES.shortBreakMinutes &&
    record.longBreakMinutes ===
      LEGACY_DEFAULT_SETTINGS_VALUES.longBreakMinutes &&
    record.dailyGoalMinutes === LEGACY_DEFAULT_SETTINGS_VALUES.dailyGoalMinutes;

  return {
    settings: {
      focusMinutes: isExactLegacyFactoryDefault
        ? DEFAULT_SETTINGS_VALUES.focusMinutes
        : record.focusMinutes,
      shortBreakMinutes: isExactLegacyFactoryDefault
        ? DEFAULT_SETTINGS_VALUES.shortBreakMinutes
        : record.shortBreakMinutes,
      longBreakMinutes: record.longBreakMinutes,
      dailyGoalMinutes: record.dailyGoalMinutes,
      timezone: record.timezone,
      theme: DEFAULT_SETTINGS_VALUES.theme,
      updatedAt: record.updatedAt,
    },
    didMigrate: true,
  };
}

function stripRecordId(record: SettingsRecord): Settings {
  return {
    focusMinutes: record.focusMinutes,
    shortBreakMinutes: record.shortBreakMinutes,
    longBreakMinutes: record.longBreakMinutes,
    dailyGoalMinutes: record.dailyGoalMinutes,
    timezone: record.timezone,
    theme: record.theme,
    updatedAt: record.updatedAt,
  };
}

export function createSettingsRepository(
  resolveDb: () => TflowDatabase = getLocalDb,
) {
  return {
    async get(): Promise<Settings> {
      const db = resolveDb();
      const existing = (await db.settings.get(SETTINGS_SINGLETON_ID)) as
        LegacySettingsRecordLike | undefined;
      if (!existing) {
        return buildDefaultSettings();
      }

      const { settings, didMigrate } = migrateLegacySettingsRecord(existing);
      if (didMigrate) {
        const migratedRecord: SettingsRecord = {
          id: SETTINGS_SINGLETON_ID,
          ...settings,
        };
        const validated = settingsRecordSchema.safeParse(migratedRecord);
        if (validated.success) {
          await db.settings.put(validated.data);
          return stripRecordId(validated.data);
        }
      }

      return settings;
    },

    async update(patch: UpdateSettingsInput): Promise<Settings> {
      const parsedPatch = updateSettingsInputSchema.safeParse(patch);
      if (!parsedPatch.success) {
        throw new DataValidationError(
          "Cấu hình settings không hợp lệ.",
          parsedPatch.error.issues,
        );
      }

      const db = resolveDb();
      let updatedSettings!: Settings;

      await db.transaction("rw", db.settings, async () => {
        const current = (await db.settings.get(SETTINGS_SINGLETON_ID)) as
          LegacySettingsRecordLike | undefined;
        const base = current
          ? migrateLegacySettingsRecord(current).settings
          : buildDefaultSettings();

        const candidate: SettingsRecord = {
          id: SETTINGS_SINGLETON_ID,
          focusMinutes: parsedPatch.data.focusMinutes ?? base.focusMinutes,
          shortBreakMinutes:
            parsedPatch.data.shortBreakMinutes ?? base.shortBreakMinutes,
          longBreakMinutes:
            parsedPatch.data.longBreakMinutes ?? base.longBreakMinutes,
          dailyGoalMinutes:
            parsedPatch.data.dailyGoalMinutes ?? base.dailyGoalMinutes,
          timezone: parsedPatch.data.timezone ?? base.timezone,
          theme: parsedPatch.data.theme ?? base.theme,
          updatedAt: nowIsoUtc(),
        };

        const validated = settingsRecordSchema.safeParse(candidate);
        if (!validated.success) {
          throw new DataValidationError(
            "Bản ghi settings không hợp lệ.",
            validated.error.issues,
          );
        }

        await db.settings.put(validated.data);
        updatedSettings = stripRecordId(validated.data);
      });

      return updatedSettings;
    },
  };
}

export const settingsRepository = createSettingsRepository();
