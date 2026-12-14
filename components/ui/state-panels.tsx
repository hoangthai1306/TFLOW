import Link from "next/link";
import { SolarIcon, type SolarIconName } from "@/components/icons/solar-icons";

export const FOCUS_RING_CLASSES =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700";

export const PRESS_FEEDBACK_CLASSES =
  "transition-[background-color,color,border-color,transform] duration-150 ease-[var(--ease-out-strong)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100";

interface PlaceholderNoticeProps {
  label?: string;
}

export function PlaceholderNotice({
  label = "Dữ liệu mẫu tạm thời (Phase 0) — chưa kết nối cơ sở dữ liệu",
}: PlaceholderNoticeProps) {
  return (
    <p className="inline-flex items-center gap-2 border-l-2 border-amber-600 bg-amber-50/80 px-3 py-1.5 text-xs font-medium text-amber-950">
      <span
        className="size-1.5 shrink-0 rounded-full bg-amber-600"
        aria-hidden="true"
      />
      <span>{label}</span>
    </p>
  );
}

interface LoadingStateProps {
  title?: string;
  lines?: number;
}

export function LoadingState({
  title = "Đang tải dữ liệu học tập...",
  lines = 3,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="border border-slate-200 bg-white p-6"
    >
      <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
        <span
          className="size-2.5 animate-pulse rounded-full bg-teal-700 motion-reduce:animate-none"
          aria-hidden="true"
        />
        <span>{title}</span>
      </div>
      <div className="mt-5 space-y-3" aria-hidden="true">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className={`h-3.5 animate-pulse rounded-sm bg-slate-200/80 motion-reduce:animate-none ${
              idx === lines - 1 ? "w-2/3" : "w-full"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: SolarIconName;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  icon = "empty",
  actionLabel,
  actionHref,
  onAction,
}: EmptyStateProps) {
  const actionClasses = `mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`;

  return (
    <div className="border border-dashed border-slate-300 bg-white px-6 py-8">
      <div className="flex items-start gap-3.5">
        <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
          <SolarIcon name={icon} className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-slate-600">
            {description}
          </p>
          {actionLabel && actionHref ? (
            <Link href={actionHref} className={actionClasses}>
              <span>{actionLabel}</span>
            </Link>
          ) : null}
          {actionLabel && !actionHref && onAction ? (
            <button type="button" onClick={onAction} className={actionClasses}>
              <span>{actionLabel}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

interface ErrorStateProps {
  title: string;
  description: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title,
  description,
  retryLabel = "Thử tải lại",
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="border border-rose-200 border-l-4 border-l-rose-700 bg-rose-50/60 px-5 py-4"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 text-rose-700">
          <SolarIcon name="warning" active className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-rose-950">{title}</h3>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-rose-900">
            {description}
          </p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className={`mt-3 inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100/60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
            >
              <SolarIcon name="refresh" className="size-4" />
              <span>{retryLabel}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
