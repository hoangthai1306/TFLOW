export const SUBJECT_ICON_NAMES = [
  "book",
  "code",
  "chart",
  "calculator",
  "flask",
  "globe",
  "pen",
] as const;

export type SubjectIconName = (typeof SUBJECT_ICON_NAMES)[number];

export const DEFAULT_SUBJECT_DISPLAY_ICON: SubjectIconName = "book";

export interface SubjectIconOption {
  value: SubjectIconName;
  label: string;
}

export const SUBJECT_ICON_OPTIONS: readonly SubjectIconOption[] = [
  { value: "book", label: "Sách giáo trình" },
  { value: "code", label: "Lập trình" },
  { value: "chart", label: "Phân tích & Thống kê" },
  { value: "calculator", label: "Toán & Tính toán" },
  { value: "flask", label: "Khoa học & Thí nghiệm" },
  { value: "globe", label: "Ngoại ngữ & Xã hội" },
  { value: "pen", label: "Viết & Ghi chú" },
] as const;

export interface SubjectColorOption {
  value: string;
  label: string;
}

/**
 * Curated desktop palette with >= 4.5:1 contrast against white surfaces (no neon accents).
 */
export const SUBJECT_COLOR_OPTIONS: readonly SubjectColorOption[] = [
  { value: "#0F766E", label: "Xanh thông" },
  { value: "#1D4ED8", label: "Xanh dương" },
  { value: "#4338CA", label: "Chàm" },
  { value: "#7E22CE", label: "Tím trầm" },
  { value: "#BE123C", label: "Đỏ thẫm" },
  { value: "#B45309", label: "Hổ phách" },
  { value: "#15803D", label: "Xanh rừng" },
  { value: "#334155", label: "Xám đá" },
] as const;

export const DEFAULT_SUBJECT_COLOR = SUBJECT_COLOR_OPTIONS[0].value;

export function getSubjectColorLabel(hex: string): string {
  const normalized = hex.toUpperCase();
  const matched = SUBJECT_COLOR_OPTIONS.find(
    (item) => item.value.toUpperCase() === normalized,
  );
  return matched ? matched.label : hex;
}

export function isSupportedSubjectIcon(
  icon: string | null | undefined,
): icon is SubjectIconName {
  if (!icon) return false;
  return (SUBJECT_ICON_NAMES as readonly string[]).includes(icon);
}
