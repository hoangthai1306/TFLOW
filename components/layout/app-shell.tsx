"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import { buildRankCssVars } from "@/components/level/level-progress-panel";
import {
  FOCUS_RING_CLASSES,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";
import { pomodoroSessionsRepository } from "@/lib/db";
import {
  formatLevelHours,
  getLevelProgressFromSessions,
  type LevelProgress,
} from "@/lib/domain/level";
import {
  APP_NAME,
  APP_SUBTITLE,
  isNavItemActive,
  PRIMARY_NAV_ITEMS,
} from "@/lib/navigation";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname() ?? "/dashboard";
  const isOnFocusRoute = isNavItemActive(pathname, "/focus");
  const [sidebarLevel, setSidebarLevel] = useState<LevelProgress | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadRank() {
      try {
        const sessions = await pomodoroSessionsRepository.listAll();
        if (!cancelled) {
          setSidebarLevel(getLevelProgressFromSessions(sessions));
        }
      } catch {
        // Keep silent fallback if IndexedDB is unavailable in test environment
      }
    }

    void loadRank();

    const handleFocus = () => {
      void loadRank();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", handleFocus);
    };
  }, [pathname]);

  return (
    <div className="flex min-h-screen min-w-[960px] bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className={`sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-teal-800 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white ${FOCUS_RING_CLASSES}`}
      >
        Bỏ qua điều hướng, đến nội dung chính
      </a>

      {/* Persistent Desktop Left Sidebar */}
      <aside
        aria-label="Thanh bên ứng dụng"
        className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <Link
            href="/dashboard"
            className={`group inline-flex items-center gap-2.5 rounded-md py-1 ${FOCUS_RING_CLASSES}`}
          >
            <Image
              src="/logo.avif"
              alt=""
              aria-hidden="true"
              width={36}
              height={36}
              unoptimized
              className="tflow-brand-logo size-9 shrink-0 object-contain"
            />
            <span className="flex flex-col">
              <span className="text-base leading-none font-bold tracking-tight text-slate-950">
                {APP_NAME}
              </span>
              <span className="mt-1 text-xs leading-none text-slate-500">
                {APP_SUBTITLE}
              </span>
            </span>
          </Link>
        </div>

        <div className="px-4 pt-4 pb-2">
          <Link
            href="/focus"
            className={`flex w-full items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold ${
              isOnFocusRoute
                ? "bg-teal-800 text-white"
                : "bg-teal-700 text-white hover:bg-teal-800"
            } ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
          >
            <SolarIcon name="play" active className="size-4" />
            <span>Bắt đầu tập trung!</span>
          </Link>
        </div>

        <nav
          aria-label="Điều hướng chính"
          className="flex-1 overflow-y-auto px-3 py-3"
        >
          <ul className="space-y-1">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = isNavItemActive(pathname, item.href);

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm ${
                      active
                        ? "bg-teal-50/90 font-semibold text-teal-950 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r before:bg-teal-700"
                        : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                    } ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
                  >
                    <SolarIcon
                      name={item.icon}
                      active={active}
                      className={`size-5 shrink-0 ${
                        active ? "text-teal-700" : "text-slate-500"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div
          className="rank-themed border-t border-slate-200 px-5 py-4"
          style={
            sidebarLevel ? buildRankCssVars(sidebarLevel.visual) : undefined
          }
        >
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-slate-600">Cấp hiện tại</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
              {sidebarLevel ? (
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: "var(--rank-accent)" }}
                  className="size-2 shrink-0 rounded-full"
                />
              ) : null}
              <span
                style={sidebarLevel ? { color: "var(--rank-text)" } : undefined}
              >
                {sidebarLevel ? sidebarLevel.name : "Beginner"}
              </span>
            </span>
          </div>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            {sidebarLevel
              ? sidebarLevel.isMaxLevel
                ? `${formatLevelHours(sidebarLevel.totalFocusMinutes)} · Max level`
                : `${formatLevelHours(sidebarLevel.totalFocusMinutes)} · ${sidebarLevel.progressPercent}% tới ${sidebarLevel.nextLevelName}`
              : "Lưu cục bộ · IndexedDB"}
          </p>
        </div>
      </aside>

      {/* Desktop Workspace Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-8 py-8 outline-none xl:px-12 xl:py-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
