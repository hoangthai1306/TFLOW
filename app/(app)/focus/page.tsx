import type { Metadata } from "next";
import { FocusTimer } from "@/components/focus/focus-timer";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = {
  title: "Focus",
};

export default function FocusPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Focus" description="" showPlaceholderNotice={false} />

      <FocusTimer />
    </div>
  );
}
