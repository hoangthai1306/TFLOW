import { PlaceholderNotice } from "@/components/ui/state-panels";

interface PageHeaderProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  placeholderLabel?: string;
  showPlaceholderNotice?: boolean;
}

export function PageHeader({
  title,
  description,
  action,
  placeholderLabel,
  showPlaceholderNotice = false,
}: PageHeaderProps) {
  return (
    <header className="border-b border-slate-200 pb-5">
      <div className="flex items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] font-semibold tracking-tight text-slate-950">
            {title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            {description}
          </p>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {showPlaceholderNotice ? (
        <div className="mt-4">
          <PlaceholderNotice label={placeholderLabel} />
        </div>
      ) : null}
    </header>
  );
}
