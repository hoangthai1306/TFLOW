export type NavIconName =
  "dashboard" | "schedule" | "focus" | "statistics" | "settings";

export interface NavItem {
  href: "/dashboard" | "/schedule" | "/focus" | "/statistics" | "/settings";
  label: string;
  description: string;
  icon: NavIconName;
}

export const APP_NAME = "TFLOW";
export const APP_SUBTITLE = "Study Workspace";

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    description: "Tổng quan hôm nay, streak và phiên học kế tiếp",
    icon: "dashboard",
  },
  {
    href: "/schedule",
    label: "Schedule",
    description: "Lịch học theo tuần và phân bổ khung giờ",
    icon: "schedule",
  },
  {
    href: "/focus",
    label: "Focus",
    description: "Bộ đếm Pomodoro gắn với công việc đang học",
    icon: "focus",
  },
  {
    href: "/statistics",
    label: "Statistics",
    description: "Thống kê giờ học thực tế, môn học và cấp bậc",
    icon: "statistics",
  },
  {
    href: "/settings",
    label: "Settings",
    description: "Cấu hình thời lượng phiên, mục tiêu ngày và múi giờ",
    icon: "settings",
  },
] as const;

export function isNavItemActive(pathname: string, href: string): boolean {
  if (!pathname) return false;
  if (pathname === href) return true;
  return pathname.startsWith(`${href}/`);
}
