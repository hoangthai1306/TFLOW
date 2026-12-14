import { SolarIcon } from "@/components/icons/solar-icons";
import type { StreakSummary } from "@/lib/domain/streak";

export interface StreakPanelProps {
  streak: StreakSummary;
  headingId?: string;
}

export function StreakPanel({
  streak,
  headingId = "streak-summary-heading",
}: StreakPanelProps) {
  const statusMeta = (() => {
    if (streak.todayStudied) {
      return {
        label: "Hôm nay đã học",
        classes: "border-emerald-200 bg-emerald-50 text-emerald-800",
        icon: "check" as const,
        hint: "Bạn đã hoàn thành ít nhất 1 phiên Focus trong hôm nay.",
      };
    }

    if (streak.currentStreakDays > 0) {
      return {
        label: "Chưa học hôm nay",
        classes: "border-amber-200 bg-amber-50 text-amber-800",
        icon: "focus" as const,
        hint: "Chuỗi từ hôm qua vẫn đang được giữ trong hôm nay. Hoàn thành 1 phiên Focus để nối tiếp.",
      };
    }

    return {
      label: "Chưa học hôm nay",
      classes: "border-slate-200 bg-slate-50 text-slate-700",
      icon: "focus" as const,
      hint: "Hoàn thành ít nhất 1 phiên Focus hôm nay để bắt đầu chuỗi ngày học liên tiếp.",
    };
  })();

  return (
    <section
      aria-labelledby={headingId}
      className="border border-slate-200 bg-white p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-sm font-semibold text-slate-950">
            Chuỗi ngày học (Streak)
          </h2>
          <p
            data-testid="current-streak-days"
            className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-950"
          >
            {streak.currentStreakDays} ngày
          </p>
        </div>

        <span
          data-testid="streak-today-status"
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusMeta.classes}`}
        >
          <SolarIcon name={statusMeta.icon} className="size-3.5" />
          <span>{statusMeta.label}</span>
        </span>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-600">
        {statusMeta.hint}
      </p>

      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-200 pt-4 text-xs">
        <div className="min-w-0">
          <dt className="text-slate-500">Chuỗi dài nhất</dt>
          <dd
            data-testid="longest-streak-days"
            className="mt-0.5 font-semibold tabular-nums text-slate-900"
          >
            {streak.longestStreakDays} ngày
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-slate-500">Tổng ngày học</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
            {streak.studyDates.length} ngày
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-slate-500">Học gần nhất</dt>
          <dd
            data-testid="last-study-date"
            className="mt-0.5 font-semibold tabular-nums text-slate-900"
          >
            {streak.lastStudyDate ?? "Chưa có"}
          </dd>
        </div>
      </dl>
    </section>
  );
}
