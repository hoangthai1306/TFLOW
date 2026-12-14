import type { Metadata } from "next";
import Link from "next/link";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { SolarIcon } from "@/components/icons/solar-icons";
import { PageHeader } from "@/components/layout/page-header";
import {
  FOCUS_RING_CLASSES,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        description=""
        showPlaceholderNotice={false}
        action={
          <Link
            href="/focus"
            className={`inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
          >
            <SolarIcon name="play" active className="size-4" />
            <span>Let&apos;s Lock in</span>
          </Link>
        }
      />

      <DashboardOverview />
    </div>
  );
}
