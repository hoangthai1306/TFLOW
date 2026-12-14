import type { SVGProps } from "react";
import type { SubjectIconName } from "@/lib/domain/subject-presets";
import type { NavIconName } from "@/lib/navigation";

export type SolarIconName =
  | NavIconName
  | SubjectIconName
  | "play"
  | "pause"
  | "stop"
  | "plus"
  | "empty"
  | "warning"
  | "refresh"
  | "edit"
  | "trash"
  | "check"
  | "chevron-left"
  | "chevron-right";

interface SolarIconProps extends SVGProps<SVGSVGElement> {
  name: SolarIconName;
  active?: boolean;
}

/**
 * Cohesive icon set following the Iconify Solar Duotone Bold visual grammar:
 * - Rounded bold geometric primary silhouette (currentColor)
 * - Soft duotone secondary fill layer (opacity 0.24 default, 0.36 when active)
 * - Consistent 24x24 viewBox across all controls
 */
export function SolarIcon({
  name,
  active = false,
  className = "size-5 shrink-0",
  ...props
}: SolarIconProps) {
  const toneOpacity = active ? 0.36 : 0.24;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...props}
    >
      {renderGlyph(name, toneOpacity)}
    </svg>
  );
}

function renderGlyph(name: SolarIconName, toneOpacity: number) {
  switch (name) {
    case "dashboard":
      return (
        <>
          <rect
            x="3"
            y="3"
            width="8.5"
            height="10.5"
            rx="2.75"
            fill="currentColor"
          />
          <rect
            x="13"
            y="3"
            width="8"
            height="6.5"
            rx="2.5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <rect
            x="13"
            y="11"
            width="8"
            height="10"
            rx="2.75"
            fill="currentColor"
          />
          <rect
            x="3"
            y="15"
            width="8.5"
            height="6"
            rx="2.5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
        </>
      );

    case "schedule":
      return (
        <>
          <path
            d="M3 10.5C3 7.672 3 6.257 3.879 5.379C4.757 4.5 6.172 4.5 9 4.5H15C17.828 4.5 19.243 4.5 20.121 5.379C21 6.257 21 7.672 21 10.5V15C21 17.828 21 19.243 20.121 20.121C19.243 21 17.828 21 15 21H9C6.172 21 4.757 21 3.879 20.121C3 19.243 3 17.828 3 15V10.5Z"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M8 2.75C8.552 2.75 9 3.198 9 3.75V5.25C9 5.802 8.552 6.25 8 6.25C7.448 6.25 7 5.802 7 5.25V3.75C7 3.198 7.448 2.75 8 2.75ZM16 2.75C16.552 2.75 17 3.198 17 3.75V5.25C17 5.802 16.552 6.25 16 6.25C15.448 6.25 15 5.802 15 5.25V3.75C15 3.198 15.448 2.75 16 2.75Z"
            fill="currentColor"
          />
          <path d="M3.25 9.25H20.75V10.75H3.25V9.25Z" fill="currentColor" />
          <circle cx="8.25" cy="14" r="1.35" fill="currentColor" />
          <circle cx="12" cy="14" r="1.35" fill="currentColor" />
          <circle cx="15.75" cy="14" r="1.35" fill="currentColor" />
          <circle cx="8.25" cy="17.5" r="1.35" fill="currentColor" />
        </>
      );

    case "focus":
      return (
        <>
          <circle
            cx="12"
            cy="13"
            r="8.5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M9.5 2.25H14.5C15.052 2.25 15.5 2.698 15.5 3.25C15.5 3.802 15.052 4.25 14.5 4.25H9.5C8.948 4.25 8.5 3.802 8.5 3.25C8.5 2.698 8.948 2.25 9.5 2.25Z"
            fill="currentColor"
          />
          <path
            d="M12 8.25C12.552 8.25 13 8.698 13 9.25V12.586L15.121 14.707C15.512 15.098 15.512 15.731 15.121 16.121C14.731 16.512 14.098 16.512 13.707 16.121L11.293 13.707C11.105 13.52 11 13.265 11 13V9.25C11 8.698 11.448 8.25 12 8.25Z"
            fill="currentColor"
          />
        </>
      );

    case "statistics":
    case "chart":
      return (
        <>
          <rect
            x="3.5"
            y="12"
            width="4.25"
            height="8.5"
            rx="1.75"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <rect
            x="9.875"
            y="7.5"
            width="4.25"
            height="13"
            rx="1.75"
            fill="currentColor"
          />
          <rect
            x="16.25"
            y="4"
            width="4.25"
            height="16.5"
            rx="1.75"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M3 20.25H21C21.414 20.25 21.75 20.586 21.75 21C21.75 21.414 21.414 21.75 21 21.75H3C2.586 21.75 2.25 21.414 2.25 21C2.25 20.586 2.586 20.25 3 20.25Z"
            fill="currentColor"
          />
        </>
      );

    case "settings":
      return (
        <>
          <path
            d="M10.45 3.42C10.89 2.53 13.11 2.53 13.55 3.42L14.12 4.56C14.43 5.17 15.12 5.46 15.77 5.25L16.99 4.85C17.93 4.54 19.5 6.11 19.19 7.05L18.79 8.27C18.58 8.92 18.87 9.61 19.48 9.92L20.62 10.49C21.51 10.93 21.51 13.15 20.62 13.59L19.48 14.16C18.87 14.47 18.58 15.16 18.79 15.81L19.19 17.03C19.5 17.97 17.93 19.54 17 19.23L15.77 18.83C15.12 18.62 14.43 18.91 14.12 19.52L13.55 20.66C13.11 21.55 10.89 21.55 10.45 20.66L9.88 19.52C9.57 18.91 8.88 18.62 8.23 18.83L7.01 19.23C6.07 19.54 4.5 17.97 4.81 17.03L5.21 15.81C5.42 15.16 5.13 14.47 4.52 14.16L3.38 13.59C2.49 13.15 2.49 10.93 3.38 10.49L4.52 9.92C5.13 9.61 5.42 8.92 5.21 8.27L4.81 7.05C4.5 6.11 6.07 4.54 7.01 4.85L8.23 5.25C8.88 5.46 9.57 5.17 9.88 4.56L10.45 3.42Z"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <circle cx="12" cy="12" r="3.5" fill="currentColor" />
        </>
      );

    case "book":
      return (
        <>
          <rect
            x="4"
            y="3"
            width="16"
            height="18"
            rx="3.25"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M7 3H9.25V21H7C5.343 21 4 19.657 4 18V6C4 4.343 5.343 3 7 3Z"
            fill="currentColor"
          />
          <rect
            x="11.5"
            y="7.25"
            width="5.5"
            height="2"
            rx="1"
            fill="currentColor"
          />
          <rect
            x="11.5"
            y="11"
            width="4"
            height="2"
            rx="1"
            fill="currentColor"
          />
        </>
      );

    case "code":
      return (
        <>
          <rect
            x="3"
            y="4"
            width="18"
            height="16"
            rx="3.5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M9.53 8.97C9.823 9.263 9.823 9.737 9.53 10.03L7.561 12L9.53 13.97C9.823 14.263 9.823 14.737 9.53 15.03C9.237 15.323 8.763 15.323 8.47 15.03L5.97 12.53C5.677 12.237 5.677 11.763 5.97 11.47L8.47 8.97C8.763 8.677 9.237 8.677 9.53 8.97ZM14.47 8.97C14.763 8.677 15.237 8.677 15.53 8.97L18.03 11.47C18.323 11.763 18.323 12.237 18.03 12.53L15.53 15.03C15.237 15.323 14.763 15.323 14.47 15.03C14.177 14.737 14.177 14.263 14.47 13.97L16.439 12L14.47 10.03C14.177 9.737 14.177 9.263 14.47 8.97Z"
            fill="currentColor"
          />
        </>
      );

    case "calculator":
      return (
        <>
          <rect
            x="4"
            y="2.75"
            width="16"
            height="18.5"
            rx="3.5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <rect
            x="7"
            y="5.75"
            width="10"
            height="3.75"
            rx="1.25"
            fill="currentColor"
          />
          <circle cx="8.25" cy="13" r="1.25" fill="currentColor" />
          <circle cx="12" cy="13" r="1.25" fill="currentColor" />
          <circle cx="15.75" cy="13" r="1.25" fill="currentColor" />
          <circle cx="8.25" cy="17" r="1.25" fill="currentColor" />
          <rect
            x="11"
            y="15.75"
            width="6"
            height="2.5"
            rx="1.25"
            fill="currentColor"
          />
        </>
      );

    case "flask":
      return (
        <>
          <path
            d="M9.5 4H14.5V8.4L18.92 16.36C19.81 17.96 18.65 19.93 16.82 19.93H7.18C5.35 19.93 4.19 17.96 5.08 16.36L9.5 8.4V4Z"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <rect
            x="8"
            y="2.75"
            width="8"
            height="2"
            rx="1"
            fill="currentColor"
          />
          <path
            d="M6.8 14.25H17.2L18.92 17.1C19.55 18.15 18.79 19.5 17.56 19.5H6.44C5.21 19.5 4.45 18.15 5.08 17.1L6.8 14.25Z"
            fill="currentColor"
          />
        </>
      );

    case "globe":
      return (
        <>
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M12 3C14.3 5.4 15.6 8.6 15.6 12C15.6 15.4 14.3 18.6 12 21C9.7 18.6 8.4 15.4 8.4 12C8.4 8.6 9.7 5.4 12 3Z"
            stroke="currentColor"
            strokeWidth="1.9"
          />
          <path
            d="M3.6 9.25H20.4M3.6 14.75H20.4"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </>
      );

    case "pen":
    case "edit":
      return (
        <>
          <rect
            x="3.5"
            y="4"
            width="16.5"
            height="16.5"
            rx="3.5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M15.42 6.58C16.2 5.8 17.47 5.8 18.25 6.58C19.03 7.36 19.03 8.63 18.25 9.41L11.16 16.5L7.75 17.25L8.5 13.84L15.42 6.58Z"
            fill="currentColor"
          />
        </>
      );

    case "trash":
      return (
        <>
          <path
            d="M6.25 7.5H17.75L16.95 18.7C16.84 20.13 15.65 21.25 14.21 21.25H9.79C8.35 21.25 7.16 20.13 7.05 18.7L6.25 7.5Z"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M9.25 3.75C9.25 3.2 9.7 2.75 10.25 2.75H13.75C14.3 2.75 14.75 3.2 14.75 3.75V5.25H19C19.55 5.25 20 5.7 20 6.25C20 6.8 19.55 7.25 19 7.25H5C4.45 7.25 4 6.8 4 6.25C4 5.7 4.45 5.25 5 5.25H9.25V3.75Z"
            fill="currentColor"
          />
          <rect
            x="9.75"
            y="10.25"
            width="1.6"
            height="7"
            rx="0.8"
            fill="currentColor"
          />
          <rect
            x="12.65"
            y="10.25"
            width="1.6"
            height="7"
            rx="0.8"
            fill="currentColor"
          />
        </>
      );

    case "check":
      return (
        <>
          <circle
            cx="12"
            cy="12"
            r="9.25"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M16.28 9.22C16.67 9.61 16.67 10.24 16.28 10.63L11.28 15.63C10.89 16.02 10.26 16.02 9.87 15.63L7.62 13.38C7.23 12.99 7.23 12.36 7.62 11.97C8.01 11.58 8.64 11.58 9.03 11.97L10.58 13.52L14.87 9.22C15.26 8.83 15.89 8.83 16.28 9.22Z"
            fill="currentColor"
          />
        </>
      );

    case "play":
      return (
        <>
          <circle
            cx="12"
            cy="12"
            r="9.25"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M10.1 8.65C10.1 7.94 10.88 7.51 11.49 7.89L16.34 10.91C16.91 11.27 16.91 12.1 16.34 12.46L11.49 15.48C10.88 15.86 10.1 15.43 10.1 14.72V8.65Z"
            fill="currentColor"
          />
        </>
      );

    case "pause":
      return (
        <>
          <circle
            cx="12"
            cy="12"
            r="9.25"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <rect
            x="8.25"
            y="7.75"
            width="2.75"
            height="8.5"
            rx="1.2"
            fill="currentColor"
          />
          <rect
            x="13"
            y="7.75"
            width="2.75"
            height="8.5"
            rx="1.2"
            fill="currentColor"
          />
        </>
      );

    case "stop":
      return (
        <>
          <circle
            cx="12"
            cy="12"
            r="9.25"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <rect
            x="8.25"
            y="8.25"
            width="7.5"
            height="7.5"
            rx="1.75"
            fill="currentColor"
          />
        </>
      );

    case "plus":
      return (
        <>
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M12 7.75C12.552 7.75 13 8.198 13 8.75V11H15.25C15.802 11 16.25 11.448 16.25 12C16.25 12.552 15.802 13 15.25 13H13V15.25C13 15.802 12.552 16.25 12 16.25C11.448 16.25 11 15.802 11 15.25V13H8.75C8.198 13 7.75 12.552 7.75 12C7.75 11.448 8.198 11 8.75 11H11V8.75C11 8.198 11.448 7.75 12 7.75Z"
            fill="currentColor"
          />
        </>
      );

    case "empty":
      return (
        <>
          <rect
            x="3.5"
            y="4.5"
            width="17"
            height="15"
            rx="3.5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M8 10C8 9.448 8.448 9 9 9H15C15.552 9 16 9.448 16 10C16 10.552 15.552 11 15 11H9C8.448 11 8 10.552 8 10ZM8 14C8 13.448 8.448 13 9 13H12.5C13.052 13 13.5 13.448 13.5 14C13.5 14.552 13.052 15 12.5 15H9C8.448 15 8 14.552 8 14Z"
            fill="currentColor"
          />
        </>
      );

    case "warning":
      return (
        <>
          <path
            d="M10.42 4.38C11.13 3.11 12.87 3.11 13.58 4.38L20.47 16.66C21.17 17.91 20.27 19.5 18.89 19.5H5.11C3.73 19.5 2.83 17.91 3.53 16.66L10.42 4.38Z"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M12 8.75C12.552 8.75 13 9.198 13 9.75V13.25C13 13.802 12.552 14.25 12 14.25C11.448 14.25 11 13.802 11 13.25V9.75C11 9.198 11.448 8.75 12 8.75ZM12 17.25C12.621 17.25 13.125 16.746 13.125 16.125C13.125 15.504 12.621 15 12 15C11.379 15 10.875 15.504 10.875 16.125C10.875 16.746 11.379 17.25 12 17.25Z"
            fill="currentColor"
          />
        </>
      );

    case "chevron-left":
      return (
        <>
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M13.78 8.22C14.073 8.513 14.073 8.987 13.78 9.28L11.06 12L13.78 14.72C14.073 15.013 14.073 15.487 13.78 15.78C13.487 16.073 13.013 16.073 12.72 15.78L9.47 12.53C9.177 12.237 9.177 11.763 9.47 11.47L12.72 8.22C13.013 7.927 13.487 7.927 13.78 8.22Z"
            fill="currentColor"
          />
        </>
      );

    case "chevron-right":
      return (
        <>
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="5"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M10.22 8.22C10.513 7.927 10.987 7.927 11.28 8.22L14.53 11.47C14.823 11.763 14.823 12.237 14.53 12.53L11.28 15.78C10.987 16.073 10.513 16.073 10.22 15.78C9.927 15.487 9.927 15.013 10.22 14.72L12.94 12L10.22 9.28C9.927 8.987 9.927 8.513 10.22 8.22Z"
            fill="currentColor"
          />
        </>
      );

    case "refresh":
      return (
        <>
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="currentColor"
            fillOpacity={toneOpacity}
          />
          <path
            d="M15.8 9.2H13.5C13.086 9.2 12.75 8.864 12.75 8.45C12.75 8.036 13.086 7.7 13.5 7.7H17.25C17.664 7.7 18 8.036 18 8.45V12.2C18 12.614 17.664 12.95 17.25 12.95C16.836 12.95 16.5 12.614 16.5 12.2V10.32C15.59 11.98 13.91 13.1 12 13.1C9.515 13.1 7.5 11.085 7.5 8.6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      );
  }
}
