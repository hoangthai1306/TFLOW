"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import {
  FOCUS_RING_CLASSES,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";
import {
  BackupConflictError,
  buildBackupFilename,
  DataValidationError,
  exportDatabaseToJson,
  getLocalDataCounts,
  importDatabaseFromJson,
  previewBackupFromJson,
  RESET_CONFIRMATION_TOKEN,
  resetAllLocalData,
  settingsRepository,
  type BackupPreviewSummary,
  type ImportDatabaseOptions,
  type ImportDatabaseSummary,
  type LocalDataCounts,
} from "@/lib/db";
import { nowIsoUtc } from "@/lib/domain/date-time";
import type { IsoUtcTimestamp } from "@/lib/domain/types";

type ImportStrategyChoice =
  "merge_reject" | "merge_skip" | "merge_overwrite" | "replace";

export interface BackupResetPanelProps {
  exportToJson?: () => Promise<string>;
  importFromJson?: (
    rawJson: string,
    options?: ImportDatabaseOptions,
  ) => Promise<ImportDatabaseSummary>;
  previewFromJson?: (rawJson: string) => BackupPreviewSummary;
  getCounts?: () => Promise<LocalDataCounts>;
  resetLocalData?: (options: { confirmationToken: string }) => Promise<void>;
  getSettingsTimezone?: () => Promise<string>;
  triggerDownload?: (filename: string, content: string) => void;
  nowProvider?: () => IsoUtcTimestamp;
  revision?: number;
  onDataChanged?: () => void;
}

const IMPORT_STRATEGY_OPTIONS: readonly {
  id: ImportStrategyChoice;
  label: string;
  description: string;
}[] = [
  {
    id: "merge_reject",
    label: "Gộp dữ liệu — Dừng nếu trùng ID (Mặc định an toàn)",
    description:
      "Giữ nguyên dữ liệu hiện có, thêm bản ghi mới và báo lỗi nếu phát hiện ID đã tồn tại.",
  },
  {
    id: "merge_skip",
    label: "Gộp dữ liệu — Bỏ qua bản ghi trùng ID",
    description:
      "Giữ nguyên bản ghi hiện có nếu trùng ID, chỉ nhập thêm các bản ghi chưa có.",
  },
  {
    id: "merge_overwrite",
    label: "Gộp dữ liệu — Cập nhật bản ghi trùng ID",
    description:
      "Giữ các bản ghi không trùng và cập nhật bản ghi trùng ID cùng Settings từ file backup.",
  },
  {
    id: "replace",
    label: "Thay thế toàn bộ dữ liệu hiện tại",
    description:
      "Xóa dữ liệu cũ và nạp nguyên trạng toàn bộ 4 bảng từ file backup trong 1 transaction nguyên tử.",
  },
];

function strategyToImportOptions(
  choice: ImportStrategyChoice,
): ImportDatabaseOptions {
  switch (choice) {
    case "merge_reject":
      return { mode: "merge", onConflict: "reject" };
    case "merge_skip":
      return { mode: "merge", onConflict: "skip" };
    case "merge_overwrite":
      return { mode: "merge", onConflict: "overwrite" };
    case "replace":
      return { mode: "replace", confirmReplace: true };
  }
}

function defaultTriggerBrowserDownload(
  filename: string,
  content: string,
): void {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
}

async function readUploadedFileText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () =>
      reject(new Error("Không thể đọc nội dung file đã chọn."));
    reader.readAsText(file);
  });
}

function formatDetailedError(error: unknown, fallback: string): string {
  if (error instanceof DataValidationError && error.issues.length > 0) {
    const firstIssue = error.issues[0];
    const path =
      firstIssue.path.length > 0 ? `${firstIssue.path.join(".")}: ` : "";
    return `${error.message} (${path}${firstIssue.message})`;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function BackupResetPanel({
  exportToJson = () => exportDatabaseToJson(),
  importFromJson = (rawJson, options) =>
    importDatabaseFromJson(rawJson, options),
  previewFromJson = previewBackupFromJson,
  getCounts = () => getLocalDataCounts(),
  resetLocalData = (options) => resetAllLocalData(options),
  getSettingsTimezone = async () => (await settingsRepository.get()).timezone,
  triggerDownload = defaultTriggerBrowserDownload,
  nowProvider = nowIsoUtc,
  revision = 0,
  onDataChanged,
}: BackupResetPanelProps) {
  const [counts, setCounts] = useState<LocalDataCounts | null>(null);
  const [countsNonce, setCountsNonce] = useState(0);

  // Export state
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [pendingRawJson, setPendingRawJson] = useState<string | null>(null);
  const [preview, setPreview] = useState<BackupPreviewSummary | null>(null);
  const [importStrategy, setImportStrategy] =
    useState<ImportStrategyChoice>("merge_reject");
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importConflictError, setImportConflictError] = useState<string | null>(
    null,
  );
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  // Reset state
  const resetDialogRef = useRef<HTMLDialogElement>(null);
  const resetInputRef = useRef<HTMLInputElement>(null);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [resetConfirmationInput, setResetConfirmationInput] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadCounts() {
      try {
        const nextCounts = await getCounts();
        if (!cancelled) {
          setCounts(nextCounts);
        }
      } catch {
        if (!cancelled) {
          setCounts(null);
        }
      }
    }

    void loadCounts();
    return () => {
      cancelled = true;
    };
  }, [countsNonce, getCounts, revision]);

  useEffect(() => {
    const dialog = resetDialogRef.current;
    if (!dialog) {
      return;
    }

    if (isResetDialogOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "true");
        }
      }
      resetInputRef.current?.focus();
    } else if (dialog.open || dialog.hasAttribute("open")) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
  }, [isResetDialogOpen]);

  const handleExport = async () => {
    if (isExporting) {
      return;
    }

    setIsExporting(true);
    setExportSuccess(null);
    setExportError(null);

    try {
      const [jsonContent, timezone] = await Promise.all([
        exportToJson(),
        getSettingsTimezone(),
      ]);
      const filename = buildBackupFilename(nowProvider(), timezone);
      triggerDownload(filename, jsonContent);
      setExportSuccess(
        `Đã xuất file sao lưu "${filename}" thành công (chỉ xử lý cục bộ trên máy).`,
      );
    } catch (error) {
      setExportError(
        formatDetailedError(
          error,
          "Không thể xuất dữ liệu cục bộ ra file JSON.",
        ),
      );
    } finally {
      setIsExporting(false);
    }
  };

  const resetImportSelection = () => {
    setSelectedFileName(null);
    setPendingRawJson(null);
    setPreview(null);
    setImportConflictError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportConflictError(null);
    setImportSuccess(null);

    const file = event.target.files?.[0];
    if (!file) {
      resetImportSelection();
      return;
    }

    try {
      const rawText = await readUploadedFileText(file);
      const parsedPreview = previewFromJson(rawText);
      setSelectedFileName(file.name);
      setPendingRawJson(rawText);
      setPreview(parsedPreview);
    } catch (error) {
      resetImportSelection();
      setImportError(
        formatDetailedError(
          error,
          "File backup không hợp lệ. Dữ liệu hiện tại không bị thay đổi.",
        ),
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingRawJson || isImporting) {
      return;
    }

    setIsImporting(true);
    setImportError(null);
    setImportConflictError(null);
    setImportSuccess(null);

    try {
      const options = strategyToImportOptions(importStrategy);
      const summary = await importFromJson(pendingRawJson, options);
      resetImportSelection();
      setImportSuccess(
        `Nhập dữ liệu thành công: ${summary.subjectsImported} môn học, ${summary.tasksImported} công việc, ${summary.pomodoroSessionsImported} phiên Pomodoro${
          summary.settingsUpdated ? ", đã cập nhật Settings" : ""
        }.`,
      );
      setCountsNonce((n) => n + 1);
      onDataChanged?.();
    } catch (error) {
      if (error instanceof BackupConflictError) {
        setImportConflictError(
          `${error.message} Hãy chọn chiến lược "Bỏ qua", "Cập nhật" hoặc "Thay thế toàn bộ" nếu bạn muốn tiếp tục.`,
        );
      } else {
        setImportError(
          formatDetailedError(
            error,
            "Nhập dữ liệu thất bại. Dữ liệu hiện tại vẫn được giữ nguyên.",
          ),
        );
      }
    } finally {
      setIsImporting(false);
    }
  };

  const handleOpenResetDialog = () => {
    setResetError(null);
    setResetSuccess(null);
    setResetConfirmationInput("");
    setIsResetDialogOpen(true);
  };

  const handleCloseResetDialog = () => {
    if (isResetting) {
      return;
    }
    setIsResetDialogOpen(false);
    setResetConfirmationInput("");
  };

  const isResetTokenMatched =
    resetConfirmationInput.trim() === RESET_CONFIRMATION_TOKEN;

  const handleConfirmReset = async () => {
    if (!isResetTokenMatched || isResetting) {
      return;
    }

    setIsResetting(true);
    setResetError(null);
    setResetSuccess(null);

    try {
      await resetLocalData({
        confirmationToken: resetConfirmationInput.trim(),
      });
      setIsResetDialogOpen(false);
      setResetConfirmationInput("");
      setResetSuccess(
        "Đã xóa toàn bộ dữ liệu cục bộ và khôi phục cấu hình về giá trị mặc định.",
      );
      setCountsNonce((n) => n + 1);
      onDataChanged?.();
    } catch (error) {
      setIsResetDialogOpen(false);
      setResetError(
        formatDetailedError(
          error,
          "Không thể xóa dữ liệu cục bộ. Dữ liệu hiện tại được giữ nguyên.",
        ),
      );
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Backup & Restore Section */}
      <section
        aria-labelledby="backup-restore-heading"
        className="space-y-5 border-t border-slate-200 pt-8"
      >
        <div>
          <h2
            id="backup-restore-heading"
            className="text-lg font-semibold tracking-tight text-slate-950"
          >
            Sao lưu &amp; Khôi phục dữ liệu (JSON cục bộ)
          </h2>
          <p className="mt-1 text-sm text-slate-600"></p>
        </div>

        <div className="grid grid-cols-2 items-start gap-6">
          {/* Export Card */}
          <div className="border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-semibold text-slate-950">
              Xuất dữ liệu sao lưu
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Tạo file{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px] text-slate-800">
                tflow-backup-YYYY-MM-DD.json
              </code>{" "}
              chứa đầy đủ schemaVersion, appName, exportedAt và toàn bộ dữ liệu
              học tập hiện có.
            </p>

            {counts ? (
              <p className="mt-3 text-xs tabular-nums text-slate-500">
                Hiện có: {counts.subjectsCount} môn học · {counts.tasksCount}{" "}
                công việc · {counts.pomodoroSessionsCount} phiên Pomodoro.
              </p>
            ) : null}

            {exportError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 border border-rose-200 border-l-4 border-l-rose-700 bg-rose-50/70 px-3 py-2.5 text-xs text-rose-900"
              >
                <SolarIcon
                  name="warning"
                  className="mt-0.5 size-4 shrink-0 text-rose-700"
                />
                <span>{exportError}</span>
              </div>
            ) : null}

            {exportSuccess ? (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 flex items-start gap-2 border border-emerald-200 border-l-4 border-l-emerald-700 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-950"
              >
                <SolarIcon
                  name="check"
                  className="mt-0.5 size-4 shrink-0 text-emerald-700"
                />
                <span>{exportSuccess}</span>
              </div>
            ) : null}

            <div className="mt-5">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExport()}
                className={`inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
              >
                <SolarIcon name="book" className="size-4" />
                <span>
                  {isExporting ? "Đang xuất dữ liệu..." : "Xuất dữ liệu"}
                </span>
              </button>
            </div>
          </div>

          {/* Import Card */}
          <div className="border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-semibold text-slate-950">
              Nhập dữ liệu từ file JSON
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Kiểm tra cú pháp JSON, schemaVersion, appName, trùng ID nội bộ và
              khóa ngoại trước khi ghi vào IndexedDB. File lỗi sẽ không làm thay
              đổi dữ liệu hiện tại.
            </p>

            <div className="mt-4">
              <label
                htmlFor="backup-file-input"
                className="block text-xs font-medium text-slate-800"
              >
                Chọn file sao lưu TFLOW (.json)
              </label>
              <input
                ref={fileInputRef}
                id="backup-file-input"
                type="file"
                accept=".json,application/json"
                disabled={isImporting}
                onChange={(event) => void handleFileSelected(event)}
                className={`mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-slate-800 hover:file:bg-slate-200 disabled:opacity-60 ${FOCUS_RING_CLASSES}`}
              />
            </div>

            {importError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 border border-rose-200 border-l-4 border-l-rose-700 bg-rose-50/70 px-3 py-2.5 text-xs text-rose-900"
              >
                <SolarIcon
                  name="warning"
                  className="mt-0.5 size-4 shrink-0 text-rose-700"
                />
                <span>{importError}</span>
              </div>
            ) : null}

            {importConflictError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 border border-amber-300 border-l-4 border-l-amber-700 bg-amber-50 px-3 py-2.5 text-xs text-amber-950"
              >
                <SolarIcon
                  name="warning"
                  className="mt-0.5 size-4 shrink-0 text-amber-700"
                />
                <span>{importConflictError}</span>
              </div>
            ) : null}

            {importSuccess ? (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 flex items-start gap-2 border border-emerald-200 border-l-4 border-l-emerald-700 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-950"
              >
                <SolarIcon
                  name="check"
                  className="mt-0.5 size-4 shrink-0 text-emerald-700"
                />
                <span>{importSuccess}</span>
              </div>
            ) : null}

            {preview ? (
              <div
                data-testid="import-preview-panel"
                className="mt-4 space-y-4 rounded-lg border border-teal-200 bg-teal-50/40 p-4"
              >
                <div>
                  <p className="text-xs font-semibold text-teal-950">
                    Xem trước file hợp lệ: {selectedFileName}
                  </p>
                  <p className="mt-1 text-xs tabular-nums text-teal-900">
                    {preview.appName} (schema v{preview.schemaVersion}) · Xuất
                    lúc {preview.exportedAt}
                  </p>
                  <p className="mt-1 text-xs tabular-nums text-slate-700">
                    Gồm: {preview.subjectsCount} môn học · {preview.tasksCount}{" "}
                    công việc · {preview.pomodoroSessionsCount} phiên Pomodoro ·
                    Múi giờ {preview.settings.timezone}
                  </p>
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-xs font-semibold text-slate-900">
                    Chiến lược xử lý khi nhập dữ liệu
                  </legend>
                  {IMPORT_STRATEGY_OPTIONS.map((option) => (
                    <label
                      key={option.id}
                      className="flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <input
                        type="radio"
                        name="importStrategy"
                        value={option.id}
                        checked={importStrategy === option.id}
                        disabled={isImporting}
                        onChange={() => {
                          setImportStrategy(option.id);
                          setImportConflictError(null);
                        }}
                        className={`mt-0.5 ${FOCUS_RING_CLASSES}`}
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold text-slate-900">
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-slate-500">
                          {option.description}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={resetImportSelection}
                    className={`rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 ${FOCUS_RING_CLASSES}`}
                  >
                    Hủy nhập
                  </button>
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => void handleConfirmImport()}
                    className={`inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
                  >
                    <SolarIcon name="check" className="size-3.5" />
                    <span>
                      {isImporting
                        ? "Đang nhập dữ liệu..."
                        : "Xác nhận nhập dữ liệu"}
                    </span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Danger Zone — Reset Local Data */}
      <section
        aria-labelledby="reset-local-data-heading"
        className="border border-rose-200 border-l-4 border-l-rose-700 bg-rose-50/40 p-6"
      >
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-rose-900">
              <SolarIcon name="warning" className="size-5 shrink-0" />
              <h2
                id="reset-local-data-heading"
                className="text-base font-semibold"
              >
                Vùng nguy hiểm — Xóa toàn bộ dữ liệu cục bộ
              </h2>
            </div>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-rose-950/85">
              Thao tác này sẽ xóa vĩnh viễn toàn bộ dữ liệu trong cả 4 bảng
              IndexedDB (môn học, công việc, lịch sử Pomodoro và cấu hình) và{" "}
              <strong className="font-semibold">không thể hoàn tác</strong>.
              Khuyến nghị nhấn &ldquo;Xuất dữ liệu&rdquo; để sao lưu trước khi
              tiếp tục.
            </p>
            {counts ? (
              <p
                data-testid="reset-current-counts"
                className="mt-2 text-xs font-medium tabular-nums text-rose-900"
              >
                Dữ liệu sẽ bị xóa: {counts.subjectsCount} môn học ·{" "}
                {counts.tasksCount} công việc · {counts.pomodoroSessionsCount}{" "}
                phiên Pomodoro · Cấu hình cục bộ.
              </p>
            ) : null}
          </div>

          <button
            type="button"
            disabled={isResetting}
            onClick={handleOpenResetDialog}
            className={`shrink-0 inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100/70 disabled:opacity-60 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
          >
            <SolarIcon name="trash" className="size-4" />
            <span>Xóa toàn bộ dữ liệu</span>
          </button>
        </div>

        {resetError ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 border border-rose-300 bg-white px-3 py-2.5 text-xs text-rose-900"
          >
            <SolarIcon
              name="warning"
              className="mt-0.5 size-4 shrink-0 text-rose-700"
            />
            <span>{resetError}</span>
          </div>
        ) : null}

        {resetSuccess ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 flex items-start gap-2 border border-emerald-200 bg-white px-3 py-2.5 text-xs text-emerald-950"
          >
            <SolarIcon
              name="check"
              className="mt-0.5 size-4 shrink-0 text-emerald-700"
            />
            <span>{resetSuccess}</span>
          </div>
        ) : null}
      </section>

      {/* Reset Confirmation Native Dialog */}
      <dialog
        ref={resetDialogRef}
        aria-labelledby="reset-dialog-title"
        aria-describedby="reset-dialog-description"
        onCancel={(event) => {
          event.preventDefault();
          handleCloseResetDialog();
        }}
        className="m-auto w-full max-w-lg border border-slate-300 bg-white p-0 shadow-xl backdrop:bg-slate-950/45"
      >
        {isResetDialogOpen ? (
          <div className="p-6">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-lg bg-rose-50 p-2 text-rose-700">
                <SolarIcon name="warning" className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="reset-dialog-title"
                  className="text-base font-semibold text-slate-950"
                >
                  Xác nhận xóa toàn bộ dữ liệu cục bộ
                </h3>
                <p
                  id="reset-dialog-description"
                  className="mt-1.5 text-sm leading-relaxed text-slate-700"
                >
                  Toàn bộ 4 bảng{" "}
                  <strong className="font-semibold text-slate-950">
                    subjects, tasks, pomodoro_sessions và settings
                  </strong>{" "}
                  sẽ bị xóa sạch và không thể khôi phục nếu chưa có file sao lưu
                  JSON.
                </p>
                {counts ? (
                  <p className="mt-2 rounded bg-rose-50 px-3 py-2 text-xs font-medium tabular-nums text-rose-900">
                    Sẽ xóa: {counts.subjectsCount} môn học, {counts.tasksCount}{" "}
                    công việc, {counts.pomodoroSessionsCount} phiên Pomodoro và
                    cấu hình hiện tại.
                  </p>
                ) : null}

                <div className="mt-4">
                  <label
                    htmlFor="reset-confirmation-input"
                    className="block text-xs font-semibold text-slate-900"
                  >
                    Nhập chính xác mã xác nhận{" "}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-rose-800">
                      {RESET_CONFIRMATION_TOKEN}
                    </code>{" "}
                    để tiếp tục:
                  </label>
                  <input
                    ref={resetInputRef}
                    id="reset-confirmation-input"
                    type="text"
                    autoComplete="off"
                    value={resetConfirmationInput}
                    disabled={isResetting}
                    onChange={(e) => setResetConfirmationInput(e.target.value)}
                    placeholder={RESET_CONFIRMATION_TOKEN}
                    className={`mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-950 ${FOCUS_RING_CLASSES}`}
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={isResetting}
                onClick={handleCloseResetDialog}
                className={`rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 ${FOCUS_RING_CLASSES}`}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={!isResetTokenMatched || isResetting}
                onClick={() => void handleConfirmReset()}
                className={`rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING_CLASSES} ${PRESS_FEEDBACK_CLASSES}`}
              >
                {isResetting ? "Đang xóa dữ liệu..." : "Xác nhận xóa toàn bộ"}
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
