import type { CSSProperties } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import {
  formatLevelHours,
  formatRemainingToNextLevel,
  LEVEL_TIERS,
  type LevelProgress,
  type LevelVisual,
} from "@/lib/domain/level";

export interface LevelProgressPanelProps {
  progress: LevelProgress;
  showTierLadder?: boolean;
  headingId?: string;
}

export function buildRankCssVars(visual: LevelVisual): CSSProperties {
  return {
    "--rank-accent-l": visual.light.accent,
    "--rank-surface-l": visual.light.surface,
    "--rank-border-l": visual.light.border,
    "--rank-text-l": visual.light.text,
    "--rank-badge-bg-l": visual.light.badgeBg,
    "--rank-badge-text-l": visual.light.badgeText,
    "--rank-accent-d": visual.dark.accent,
    "--rank-surface-d": visual.dark.surface,
    "--rank-border-d": visual.dark.border,
    "--rank-text-d": visual.dark.text,
    "--rank-badge-bg-d": visual.dark.badgeBg,
    "--rank-badge-text-d": visual.dark.badgeText,
  } as CSSProperties;
}

export function LevelProgressPanel({
  progress,
  showTierLadder = false,
  headingId = "level-rank-heading",
}: LevelProgressPanelProps) {
  const ratio = Math.min(1, Math.max(0, progress.progressPercent / 100));
  const rankVars = buildRankCssVars(progress.visual);

  return (
    <section
      aria-labelledby={headingId}
      data-rank={progress.name}
      data-rank-color={progress.visual.colorName}
      style={{
        ...rankVars,
        borderColor: "var(--rank-border)",
        borderLeftColor: "var(--rank-accent)",
        ...(progress.isMaxLevel
          ? { borderTopColor: "var(--rank-accent)" }
          : {}),
      }}
      className={`rank-themed border border-l-4 bg-white p-6 ${
        progress.isMaxLevel ? "border-t-2" : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            aria-hidden="true"
            style={{
              backgroundColor: "var(--rank-surface)",
              borderColor: "var(--rank-border)",
              color: "var(--rank-accent)",
            }}
            className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg border"
          >
            <SolarIcon name={progress.visual.icon} active className="size-5" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id={headingId}
                className="text-sm font-semibold text-slate-950"
              >
                Ranking
              </h2>
              <span
                style={{
                  backgroundColor: "var(--rank-badge-bg)",
                  color: "var(--rank-badge-text)",
                }}
                className="rounded px-2 py-0.5 text-xs font-semibold tabular-nums"
              >
                Cấp {progress.rankIndex} / {LEVEL_TIERS.length}
              </span>
            </div>
            <p
              data-testid="current-rank-name"
              style={{ color: "var(--rank-text)" }}
              className="mt-1 text-2xl font-semibold tracking-tight"
            >
              {progress.name}
            </p>
          </div>
        </div>

        <div className="text-right tabular-nums">
          <p
            data-testid="rank-total-hours"
            style={{ color: "var(--rank-text)" }}
            className="text-sm font-semibold"
          >
            {formatLevelHours(progress.totalFocusMinutes)} Focus
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {progress.totalFocusMinutesRounded} phút tích lũy
          </p>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs tabular-nums">
          <span
            data-testid="rank-next-summary"
            className="font-medium text-slate-700"
          >
            {progress.isMaxLevel
              ? "Đã đạt cấp tối đa (Max level · 1000+ giờ)"
              : `Còn thiếu ${formatRemainingToNextLevel(progress.minutesToNextLevel)} tới cấp ${progress.nextLevelName}`}
          </span>
          <span
            data-testid="rank-progress-percent"
            className="shrink-0 font-semibold text-slate-900"
          >
            {progress.progressPercent}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Tiến độ cấp bậc hiện tại"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.progressPercent)}
          className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
        >
          <div
            data-testid="rank-progress-fill"
            className="h-full w-full origin-left rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none"
            style={{
              backgroundColor: "var(--rank-accent)",
              transform: `scaleX(${ratio})`,
            }}
          />
        </div>

        {!progress.isMaxLevel ? (
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Mốc hiện tại: {progress.tier.hoursRangeLabel} · Còn{" "}
            {Math.ceil(progress.minutesToNextLevel)} phút Focus để lên{" "}
            {progress.nextLevelName}
          </p>
        ) : null}
      </div>

      {showTierLadder ? (
        <dl
          aria-label="Bảng mốc cấp bậc từ Beginner đến Grandmaster"
          className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 text-xs xl:grid-cols-3"
        >
          {LEVEL_TIERS.map((tier) => {
            const isCurrent = tier.name === progress.name;
            const isUnlocked = progress.totalFocusMinutes >= tier.minMinutes;
            const tierVars = buildRankCssVars(tier.visual);
            const tierState = isCurrent
              ? "current"
              : isUnlocked
                ? "unlocked"
                : "locked";

            return (
              <div
                key={tier.name}
                data-tier={tier.name}
                data-tier-state={tierState}
                style={
                  isCurrent
                    ? {
                        ...tierVars,
                        backgroundColor: "var(--rank-surface)",
                        borderColor: "var(--rank-accent)",
                      }
                    : isUnlocked
                      ? {
                          ...tierVars,
                          borderColor: "var(--rank-border)",
                        }
                      : tierVars
                }
                className={`rank-themed rounded-lg border px-3 py-2 ${
                  isCurrent
                    ? "border-2"
                    : isUnlocked
                      ? "bg-slate-50/60"
                      : "border-slate-200 bg-white opacity-75"
                }`}
              >
                <dt className="flex flex-wrap items-center justify-between gap-1 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: "var(--rank-accent)" }}
                      className="size-2 shrink-0 rounded-full"
                    />
                    <span
                      style={
                        isCurrent || isUnlocked
                          ? { color: "var(--rank-text)" }
                          : undefined
                      }
                      className={
                        isCurrent || isUnlocked ? undefined : "text-slate-700"
                      }
                    >
                      {tier.name}
                    </span>
                  </span>

                  {isCurrent ? (
                    <span
                      style={{
                        backgroundColor: "var(--rank-badge-bg)",
                        color: "var(--rank-badge-text)",
                      }}
                      className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    >
                      Hiện tại
                    </span>
                  ) : isUnlocked ? (
                    <span
                      style={{ color: "var(--rank-text)" }}
                      className="shrink-0 whitespace-nowrap text-[10px] font-semibold"
                    >
                      Đã đạt
                    </span>
                  ) : (
                    <span className="shrink-0 whitespace-nowrap text-[10px] font-medium text-slate-500">
                      Chưa đạt
                    </span>
                  )}
                </dt>
                <dd className="mt-0.5 tabular-nums text-slate-500">
                  Cấp {tier.rankIndex} · {tier.hoursRangeLabel}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </section>
  );
}
