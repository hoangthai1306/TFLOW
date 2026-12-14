"use client";

import { useEffect, useId, useRef } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import {
  FOCUS_RING_CLASSES,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";
import type { SubjectUsageCounts } from "@/lib/db";
import { DEFAULT_SUBJECT_DISPLAY_ICON } from "@/lib/domain/subject-presets";
import type { Subject } from "@/lib/domain/types";

interface DeleteSubjectDialogProps {
  subject: Subject | null;
  usageCounts: SubjectUsageCounts;
  isDeleting: boolean;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

const MODAL_SHADOW =
  "shadow-[0_2.8px_2.2px_rgba(0,_0,_0,_0.034),_0_6.7px_5.3px_rgba(0,_0,_0,_0.048),_0_12.5px_10px_rgba(0,_0,_0,_0.06),_0_22.3px_17.9px_rgba(0,_0,_0,_0.072),_0_41.8px_33.4px_rgba(0,_0,_0,_0.086),_0_100px_80px_rgba(0,_0,_0,_0.12)]";

export function DeleteSubjectDialog({
  subject,
  usageCounts,
  isDeleting,
  onConfirm,
  onCancel,
}: DeleteSubjectDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !subject) return;

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      dialog.setAttribute("open", "");
    }

    cancelBtnRef.current?.focus();
  }, [subject]);

  if (!subject) {
    return null;
  }

  const hasLinkedRecords =
    usageCounts.taskCount > 0 || usageCounts.sessionCount > 0;
  const displayIcon = subject.icon ?? DEFAULT_SUBJECT_DISPLAY_ICON;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!isDeleting) {
          onCancel();
        }
      }}
      className={`m-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-slate-900 ${MODAL_SHADOW}`}
    >
      <div className="flex items-start gap-3.5">
        <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
          <SolarIcon name="warning" active className="size-5" />
        </div>

        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-base font-semibold text-slate-950">
            Xóa môn học này?
          </h2>

          <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <span
              className="flex size-7 shrink-0 items-center justify-center rounded-md"
              style={{
                backgroundColor: `${subject.color}18`,
                color: subject.color,
              }}
            >
              <SolarIcon name={displayIcon} active className="size-4" />
            </span>
            <span className="truncate text-sm font-semibold text-slate-950">
              {subject.name}
            </span>
          </div>

          {hasLinkedRecords ? (
            <div className="mt-3 border-l-2 border-amber-600 bg-amber-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
              <p className="font-semibold">
                Môn học đang được sử dụng bởi{" "}
                <span className="tabular-nums">{usageCounts.taskCount}</span>{" "}
                công việc và{" "}
                <span className="tabular-nums">{usageCounts.sessionCount}</span>{" "}
                phiên Pomodoro.
              </p>
              <p className="mt-1">
                Các công việc và phiên học này sẽ <strong>không bị xóa</strong>{" "}
                mà được giữ nguyên và chuyển về trạng thái chưa gắn môn học.
              </p>
            </div>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Môn học sẽ bị xóa khỏi danh sách cục bộ. Các công việc hoặc phiên
              Pomodoro (nếu có) sẽ không bị xóa.
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
        <button
          ref={cancelBtnRef}
          type="button"
          autoFocus
          disabled={isDeleting}
          onClick={onCancel}
          className={`rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
        >
          Giữ lại
        </button>

        <button
          type="button"
          disabled={isDeleting}
          onClick={() => {
            void onConfirm();
          }}
          className={`inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
        >
          <SolarIcon name="trash" active className="size-4" />
          <span>{isDeleting ? "Đang xóa..." : "Xác nhận xóa"}</span>
        </button>
      </div>
    </dialog>
  );
}
