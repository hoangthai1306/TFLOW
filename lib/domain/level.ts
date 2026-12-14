import { getStrictCompletedFocusSessions } from "@/lib/domain/statistics";
import { calculateCompletedFocusMinutes } from "@/lib/domain/study-metrics";
import type { PomodoroSession } from "@/lib/domain/types";

export type RankName =
  | "Beginner"
  | "Newbie"
  | "Learner"
  | "Dedicated"
  | "Scholar"
  | "Expert"
  | "Master"
  | "Mentor"
  | "Grandmaster";

export type LevelIconKey =
  | "book"
  | "play"
  | "focus"
  | "check"
  | "pen"
  | "code"
  | "flask"
  | "globe"
  | "chart";

export interface LevelVisualPalette {
  readonly accent: string;
  readonly surface: string;
  readonly border: string;
  readonly text: string;
  readonly badgeBg: string;
  readonly badgeText: string;
}

export interface LevelVisual {
  readonly colorName: string;
  readonly icon: LevelIconKey;
  readonly light: LevelVisualPalette;
  readonly dark: LevelVisualPalette;
}

export interface LevelTier {
  readonly rankIndex: number; // 1..9
  readonly name: RankName;
  readonly minHours: number;
  readonly hoursRangeLabel: string;
  readonly minMinutes: number;
  /** Exclusive upper bound in minutes (`nextTier.minMinutes`), or `null` for Grandmaster. */
  readonly maxMinutes: number | null;
  readonly visual: LevelVisual;
}

export interface LevelProgress {
  readonly tier: LevelTier;
  readonly visual: LevelVisual;
  readonly rankIndex: number;
  readonly name: RankName;
  readonly minMinutes: number;
  readonly maxMinutes: number | null;
  readonly totalFocusMinutes: number;
  readonly totalFocusMinutesRounded: number;
  readonly minutesInCurrentLevel: number;
  readonly levelSpanMinutes: number | null;
  readonly progressPercent: number;
  readonly minutesToNextLevel: number;
  readonly nextLevelName: RankName | null;
  readonly isMaxLevel: boolean;
}

const MINUTES_PER_HOUR = 60;

export const LEVEL_TIERS: readonly LevelTier[] = [
  {
    rankIndex: 1,
    name: "Beginner",
    minHours: 0,
    hoursRangeLabel: "0–9 giờ",
    minMinutes: 0,
    maxMinutes: 10 * MINUTES_PER_HOUR,
    visual: {
      colorName: "Slate",
      icon: "book",
      light: {
        accent: "#475569",
        surface: "#f8fafc",
        border: "#cbd5e1",
        text: "#334155",
        badgeBg: "#e2e8f0",
        badgeText: "#1e293b",
      },
      dark: {
        accent: "#96acb3",
        surface: "#0c2128",
        border: "#23404a",
        text: "#dcf0f7",
        badgeBg: "#132930",
        badgeText: "#dcf0f7",
      },
    },
  },
  {
    rankIndex: 2,
    name: "Newbie",
    minHours: 10,
    hoursRangeLabel: "10–24 giờ",
    minMinutes: 10 * MINUTES_PER_HOUR,
    maxMinutes: 25 * MINUTES_PER_HOUR,
    visual: {
      colorName: "Sky",
      icon: "play",
      light: {
        accent: "#0284c7",
        surface: "#f0f9ff",
        border: "#7dd3fc",
        text: "#075985",
        badgeBg: "#e0f2fe",
        badgeText: "#0c4a6e",
      },
      dark: {
        accent: "#38bdf8",
        surface: "#081f2c",
        border: "#16506e",
        text: "#bae6fd",
        badgeBg: "#0d344a",
        badgeText: "#e0f2fe",
      },
    },
  },
  {
    rankIndex: 3,
    name: "Learner",
    minHours: 25,
    hoursRangeLabel: "25–49 giờ",
    minMinutes: 25 * MINUTES_PER_HOUR,
    maxMinutes: 50 * MINUTES_PER_HOUR,
    visual: {
      colorName: "Emerald",
      icon: "pen",
      light: {
        accent: "#059669",
        surface: "#ecfdf5",
        border: "#6ee7b7",
        text: "#065f46",
        badgeBg: "#d1fae5",
        badgeText: "#064e3b",
      },
      dark: {
        accent: "#34d399",
        surface: "#07231e",
        border: "#135947",
        text: "#a7f3d0",
        badgeBg: "#0c3b30",
        badgeText: "#d1fae5",
      },
    },
  },
  {
    rankIndex: 4,
    name: "Dedicated",
    minHours: 50,
    hoursRangeLabel: "50–99 giờ",
    minMinutes: 50 * MINUTES_PER_HOUR,
    maxMinutes: 100 * MINUTES_PER_HOUR,
    visual: {
      colorName: "Teal",
      icon: "focus",
      light: {
        accent: "#0f766e",
        surface: "#f0fdfa",
        border: "#5eead4",
        text: "#115e59",
        badgeBg: "#ccfbf1",
        badgeText: "#134e4a",
      },
      dark: {
        accent: "#45b8a7",
        surface: "#082423",
        border: "#1e635a",
        text: "#99f6e4",
        badgeBg: "#0f3d38",
        badgeText: "#ccfbf1",
      },
    },
  },
  {
    rankIndex: 5,
    name: "Scholar",
    minHours: 100,
    hoursRangeLabel: "100–199 giờ",
    minMinutes: 100 * MINUTES_PER_HOUR,
    maxMinutes: 200 * MINUTES_PER_HOUR,
    visual: {
      colorName: "Indigo",
      icon: "flask",
      light: {
        accent: "#4f46e5",
        surface: "#eef2ff",
        border: "#a5b4fc",
        text: "#3730a3",
        badgeBg: "#e0e7ff",
        badgeText: "#312e81",
      },
      dark: {
        accent: "#818cf8",
        surface: "#11192e",
        border: "#343b7a",
        text: "#c7d2fe",
        badgeBg: "#1e2654",
        badgeText: "#e0e7ff",
      },
    },
  },
  {
    rankIndex: 6,
    name: "Expert",
    minHours: 200,
    hoursRangeLabel: "200–399 giờ",
    minMinutes: 200 * MINUTES_PER_HOUR,
    maxMinutes: 400 * MINUTES_PER_HOUR,
    visual: {
      colorName: "Violet",
      icon: "code",
      light: {
        accent: "#7c3aed",
        surface: "#f5f3ff",
        border: "#c4b5fd",
        text: "#5b21b6",
        badgeBg: "#ede9fe",
        badgeText: "#4c1d95",
      },
      dark: {
        accent: "#a78bfa",
        surface: "#17172e",
        border: "#4c3282",
        text: "#ddd6fe",
        badgeBg: "#2c1e54",
        badgeText: "#ede9fe",
      },
    },
  },
  {
    rankIndex: 7,
    name: "Master",
    minHours: 400,
    hoursRangeLabel: "400–699 giờ",
    minMinutes: 400 * MINUTES_PER_HOUR,
    maxMinutes: 700 * MINUTES_PER_HOUR,
    visual: {
      colorName: "Orange",
      icon: "chart",
      light: {
        accent: "#ea580c",
        surface: "#fff7ed",
        border: "#fdba74",
        text: "#9a3412",
        badgeBg: "#ffedd5",
        badgeText: "#7c2d12",
      },
      dark: {
        accent: "#fb923c",
        surface: "#221810",
        border: "#7a3b18",
        text: "#fed7aa",
        badgeBg: "#4a230d",
        badgeText: "#ffedd5",
      },
    },
  },
  {
    rankIndex: 8,
    name: "Mentor",
    minHours: 700,
    hoursRangeLabel: "700–999 giờ",
    minMinutes: 700 * MINUTES_PER_HOUR,
    maxMinutes: 1000 * MINUTES_PER_HOUR,
    visual: {
      colorName: "Rose",
      icon: "globe",
      light: {
        accent: "#e11d48",
        surface: "#fff1f2",
        border: "#fda4af",
        text: "#9f1239",
        badgeBg: "#ffe4e6",
        badgeText: "#881337",
      },
      dark: {
        accent: "#fb7185",
        surface: "#24131a",
        border: "#7d2038",
        text: "#fecdd3",
        badgeBg: "#4d1424",
        badgeText: "#ffe4e6",
      },
    },
  },
  {
    rankIndex: 9,
    name: "Grandmaster",
    minHours: 1000,
    hoursRangeLabel: "1000+ giờ",
    minMinutes: 1000 * MINUTES_PER_HOUR,
    maxMinutes: null,
    visual: {
      colorName: "Gold",
      icon: "check",
      light: {
        accent: "#b45309",
        surface: "#fffbeb",
        border: "#f59e0b",
        text: "#78350f",
        badgeBg: "#fef3c7",
        badgeText: "#78350f",
      },
      dark: {
        accent: "#fbbf24",
        surface: "#211b0d",
        border: "#785310",
        text: "#fde68a",
        badgeBg: "#473109",
        badgeText: "#fef3c7",
      },
    },
  },
] as const;

export function getLevelVisual(level: LevelTier | RankName): LevelVisual {
  const name = typeof level === "string" ? level : level.name;
  const found = LEVEL_TIERS.find((tier) => tier.name === name);
  return (found ?? LEVEL_TIERS[0]).visual;
}

function assertValidMinutes(totalFocusMinutes: number): number {
  if (!Number.isFinite(totalFocusMinutes) || totalFocusMinutes < 0) {
    throw new RangeError(
      `totalFocusMinutes must be a finite non-negative number, received: ${String(totalFocusMinutes)}`,
    );
  }
  return Math.round(totalFocusMinutes * 100) / 100;
}

export function getLevelForMinutes(totalFocusMinutes: number): LevelTier {
  const safeMinutes = assertValidMinutes(totalFocusMinutes);

  for (let i = LEVEL_TIERS.length - 1; i >= 0; i -= 1) {
    const tier = LEVEL_TIERS[i];
    if (safeMinutes >= tier.minMinutes) {
      return tier;
    }
  }

  return LEVEL_TIERS[0];
}

export function getNextLevel(
  currentLevel: LevelTier | RankName,
): LevelTier | null {
  const name =
    typeof currentLevel === "string" ? currentLevel : currentLevel.name;
  const idx = LEVEL_TIERS.findIndex((tier) => tier.name === name);
  if (idx === -1 || idx >= LEVEL_TIERS.length - 1) {
    return null;
  }
  return LEVEL_TIERS[idx + 1];
}

export function getMinutesToNextLevel(totalFocusMinutes: number): number {
  const safeMinutes = assertValidMinutes(totalFocusMinutes);
  const current = getLevelForMinutes(safeMinutes);
  if (current.maxMinutes === null) {
    return 0;
  }
  return Math.max(
    0,
    Math.round((current.maxMinutes - safeMinutes) * 100) / 100,
  );
}

export function getLevelProgress(totalFocusMinutes: number): LevelProgress {
  const safeMinutes = assertValidMinutes(totalFocusMinutes);
  const tier = getLevelForMinutes(safeMinutes);
  const nextTier = getNextLevel(tier);

  if (tier.maxMinutes === null || nextTier === null) {
    return {
      tier,
      visual: tier.visual,
      rankIndex: tier.rankIndex,
      name: tier.name,
      minMinutes: tier.minMinutes,
      maxMinutes: null,
      totalFocusMinutes: safeMinutes,
      totalFocusMinutesRounded: Math.round(safeMinutes),
      minutesInCurrentLevel: Math.max(0, safeMinutes - tier.minMinutes),
      levelSpanMinutes: null,
      progressPercent: 100,
      minutesToNextLevel: 0,
      nextLevelName: null,
      isMaxLevel: true,
    };
  }

  const levelSpanMinutes = tier.maxMinutes - tier.minMinutes;
  const minutesInCurrentLevel = Math.max(0, safeMinutes - tier.minMinutes);
  // Floor to 1 decimal so 9h 59m (599/600 = 99.8%) never displays 100% before leveling up
  const rawPercent =
    Math.floor((minutesInCurrentLevel / levelSpanMinutes) * 1000) / 10;
  const progressPercent = Math.min(100, Math.max(0, rawPercent));
  const minutesToNextLevel = Math.max(
    0,
    Math.round((tier.maxMinutes - safeMinutes) * 100) / 100,
  );

  return {
    tier,
    visual: tier.visual,
    rankIndex: tier.rankIndex,
    name: tier.name,
    minMinutes: tier.minMinutes,
    maxMinutes: tier.maxMinutes,
    totalFocusMinutes: safeMinutes,
    totalFocusMinutesRounded: Math.round(safeMinutes),
    minutesInCurrentLevel: Math.round(minutesInCurrentLevel * 100) / 100,
    levelSpanMinutes,
    progressPercent,
    minutesToNextLevel,
    nextLevelName: nextTier.name,
    isMaxLevel: false,
  };
}

export function formatLevelHours(totalFocusMinutes: number): string {
  const safeMinutes = assertValidMinutes(totalFocusMinutes);
  const hours = Math.round((safeMinutes / MINUTES_PER_HOUR) * 10) / 10;
  return Number.isInteger(hours) ? `${hours} giờ` : `${hours.toFixed(1)} giờ`;
}

export function formatRemainingToNextLevel(minutesToNextLevel: number): string {
  const safeMinutes = Math.max(
    0,
    Math.ceil(assertValidMinutes(minutesToNextLevel)),
  );
  if (safeMinutes === 0) {
    return "0 phút";
  }
  const hours = Math.floor(safeMinutes / MINUTES_PER_HOUR);
  const remMinutes = safeMinutes % MINUTES_PER_HOUR;
  if (hours === 0) {
    return `${remMinutes} phút`;
  }
  if (remMinutes === 0) {
    return `${hours} giờ`;
  }
  return `${hours} giờ ${remMinutes} phút`;
}

/**
 * Computes LevelProgress strictly from valid completed Focus sessions
 * (reusing getStrictCompletedFocusSessions + calculateCompletedFocusMinutes).
 */
export function getLevelProgressFromSessions(
  sessions: readonly PomodoroSession[],
): LevelProgress {
  const strictFocus = getStrictCompletedFocusSessions(sessions);
  const totalFocusMinutes = calculateCompletedFocusMinutes(strictFocus);
  return getLevelProgress(totalFocusMinutes);
}
