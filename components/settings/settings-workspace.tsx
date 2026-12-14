"use client";

import { useState } from "react";
import { BackupResetPanel } from "@/components/settings/backup-reset-panel";
import { SettingsPreferencesForm } from "@/components/settings/settings-preferences-form";
import { SubjectsManager } from "@/components/subjects/subjects-manager";

export function SettingsWorkspace() {
  const [dataRevision, setDataRevision] = useState(0);

  const handleDataChanged = () => {
    setDataRevision((prev) => prev + 1);
  };

  return (
    <div className="space-y-10">
      {/* Live Local IndexedDB Subject CRUD (re-mounts cleanly on Import / Reset) */}
      <SubjectsManager key={dataRevision} />

      {/* Live Pomodoro, Daily Goal & Timezone Settings */}
      <SettingsPreferencesForm revision={dataRevision} />

      {/* Local JSON Export / Import & Confirmed Reset */}
      <BackupResetPanel
        revision={dataRevision}
        onDataChanged={handleDataChanged}
      />
    </div>
  );
}
