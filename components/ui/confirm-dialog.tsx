"use client";

import { useEffect, useId, useRef } from "react";
import { SolarIcon, type SolarIconName } from "@/components/icons/solar-icons";
import {
  FOCUS_RING_CLASSES,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  confirmLabel: string;
  cancelLabel?: string;
  busyLabel?: string;
  isBusy?: boolean;
  icon?: SolarIconName;
  confirmIcon?: SolarIconName;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
  children: React.ReactNode;
}

const MODAL_SHADOW =
  "shadow-[0_2.8px_2.2px_rgba(0,_0,_0,_0.034),_0_6.7px_5.3px_rgba(0,_0,_0,_0.048),_0_12.5px_10px_rgba(0,_0,_0,_0.06),_0_22.3px_17.9px_rgba(0,_0,_0,_0.072),_0_41.8px_33.4px_rgba(0,_0,_0,_0.086),_0_100px_80px_rgba(0,_0,_0,_0.12)]";

export function ConfirmDialog({
  open,
  title,
  confirmLabel,
  cancelLabel = "Giữ lại",
  busyLabel = "Đang xử lý...",
  isBusy = false,
  icon = "warning",
  confirmIcon = "trash",
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      dialog.setAttribute("open", "");
    }

    cancelBtnRef.current?.focus();
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!isBusy) {
          onCancel();
        }
      }}
      className={`m-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-slate-900 ${MODAL_SHADOW}`}
    >
      <div className="flex items-start gap-3.5">
        <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
          <SolarIcon name={icon} active className="size-5" />
        </div>

        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-base font-semibold text-slate-950">
            {title}
          </h2>
          <div className="mt-3">{children}</div>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
        <button
          ref={cancelBtnRef}
          type="button"
          autoFocus
          disabled={isBusy}
          onClick={onCancel}
          className={`rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
        >
          {cancelLabel}
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => {
            void onConfirm();
          }}
          className={`inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
        >
          <SolarIcon name={confirmIcon} active className="size-4" />
          <span>{isBusy ? busyLabel : confirmLabel}</span>
        </button>
      </div>
    </dialog>
  );
}
