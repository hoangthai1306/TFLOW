"use client";

import { useEffect } from "react";
import { settingsRepository } from "@/lib/db";
import type { ThemeMode } from "@/lib/domain/types";

export const THEME_CHANGE_EVENT = "tflow:theme-change";

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.dataset.theme = theme;
}

export function notifyThemeChanged(theme: ThemeMode): void {
  applyThemeToDocument(theme);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ThemeMode>(THEME_CHANGE_EVENT, { detail: theme }),
    );
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    let cancelled = false;

    async function syncFromIndexedDb() {
      try {
        const settings = await settingsRepository.get();
        if (!cancelled) {
          applyThemeToDocument(settings.theme);
        }
      } catch {
        // Keep default light theme if IndexedDB cannot be read
      }
    }

    void syncFromIndexedDb();

    const handleThemeEvent = (event: Event) => {
      const customEvent = event as CustomEvent<ThemeMode>;
      if (customEvent.detail === "light" || customEvent.detail === "dark") {
        applyThemeToDocument(customEvent.detail);
      }
    };

    const handleWindowFocus = () => {
      void syncFromIndexedDb();
    };

    window.addEventListener(THEME_CHANGE_EVENT, handleThemeEvent);
    window.addEventListener("focus", handleWindowFocus);

    return () => {
      cancelled = true;
      window.removeEventListener(THEME_CHANGE_EVENT, handleThemeEvent);
      window.removeEventListener("focus", handleWindowFocus);
    };
  }, []);

  return <>{children}</>;
}
