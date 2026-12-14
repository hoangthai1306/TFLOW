import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { StatisticsView } from "@/components/statistics/statistics-view";

export const metadata: Metadata = {
  title: "Statistics",
};

export default function StatisticsPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Statistics"
        description=""
        showPlaceholderNotice={false}
      />

      <StatisticsView />
    </div>
  );
}
