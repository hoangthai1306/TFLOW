import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { WeeklySchedule } from "@/components/schedule/weekly-schedule";

export const metadata: Metadata = {
  title: "Schedule",
};

export default function SchedulePage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Schedule"
        description=""
        showPlaceholderNotice={false}
      />

      <WeeklySchedule />
    </div>
  );
}
