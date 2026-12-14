import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return (
    <div className="space-y-10">
      <PageHeader
        title="Settings"
        description=""
        showPlaceholderNotice={false}
      />

      <SettingsWorkspace />
    </div>
  );
}
