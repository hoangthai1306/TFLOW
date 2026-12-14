"use client";

import { useId, useRef, useState } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import {
  FOCUS_RING_CLASSES,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";
import {
  DEFAULT_TASK_ESTIMATED_MINUTES,
  getTodayCalendarDate,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from "@/lib/domain/task-presets";
import type {
  CalendarDateString,
  ClockTimeString,
  EntityId,
  Subject,
  TaskPriority,
  TaskStatus,
} from "@/lib/domain/types";
import {
  createTaskInputSchema,
  updateTaskInputSchema,
} from "@/lib/validation/schemas";

export interface TaskFormValues {
  title: string;
  subjectId: EntityId | null;
  scheduledDate: CalendarDateString;
  startTime: ClockTimeString | null;
  endTime: ClockTimeString | null;
  estimatedMinutes: number;
  priority: TaskPriority;
  status: TaskStatus;
  description: string | null;
}

interface TaskFormProps {
  mode: "create" | "edit";
  subjects: readonly Subject[];
  initialValues?: TaskFormValues;
  isSubmitting: boolean;
  onSubmit: (values: TaskFormValues) => Promise<void> | void;
  onCancel: () => void;
  footerLeftAction?: React.ReactNode;
}

interface FieldErrors {
  title?: string;
  subjectId?: string;
  scheduledDate?: string;
  startTime?: string;
  endTime?: string;
  estimatedMinutes?: string;
  priority?: string;
  status?: string;
  description?: string;
}

const ELEVATED_FORM_SHADOW =
  "shadow-[0px_2px_3px_-1px_rgba(0,0,0,0.1),0px_1px_0px_0px_rgba(25,28,33,0.02),0px_0px_0px_1px_rgba(25,28,33,0.08)]";

export function TaskForm({
  mode,
  subjects,
  initialValues,
  isSubmitting,
  onSubmit,
  onCancel,
  footerLeftAction,
}: TaskFormProps) {
  const formHeadingId = useId();
  const titleId = useId();
  const titleErrorId = useId();
  const subjectIdField = useId();
  const subjectHintId = useId();
  const dateId = useId();
  const dateErrorId = useId();
  const startTimeId = useId();
  const startTimeErrorId = useId();
  const endTimeId = useId();
  const endTimeErrorId = useId();
  const estimatedId = useId();
  const estimatedErrorId = useId();
  const descriptionId = useId();
  const descriptionErrorId = useId();

  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const startTimeRef = useRef<HTMLInputElement>(null);
  const endTimeRef = useRef<HTMLInputElement>(null);
  const estimatedRef = useRef<HTMLInputElement>(null);

  const initialSubjectExists =
    initialValues?.subjectId != null &&
    subjects.some((item) => item.id === initialValues.subjectId);

  const [title, setTitle] = useState(initialValues?.title ?? "");
  const [subjectId, setSubjectId] = useState<string>(
    initialSubjectExists && initialValues?.subjectId
      ? initialValues.subjectId
      : "",
  );
  const [scheduledDate, setScheduledDate] = useState(
    initialValues?.scheduledDate ?? getTodayCalendarDate(),
  );
  const [startTime, setStartTime] = useState(initialValues?.startTime ?? "");
  const [endTime, setEndTime] = useState(initialValues?.endTime ?? "");
  const [estimatedMinutesInput, setEstimatedMinutesInput] = useState(
    String(initialValues?.estimatedMinutes ?? DEFAULT_TASK_ESTIMATED_MINUTES),
  );
  const [priority, setPriority] = useState<TaskPriority>(
    initialValues?.priority ?? "medium",
  );
  const [status, setStatus] = useState<TaskStatus>(
    initialValues?.status ?? "todo",
  );
  const [description, setDescription] = useState(
    initialValues?.description ?? "",
  );
  const [errors, setErrors] = useState<FieldErrors>({});

  function clearFieldError(field: keyof FieldErrors) {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsedEstimated =
      estimatedMinutesInput.trim() === ""
        ? Number.NaN
        : Number(estimatedMinutesInput);

    const normalizedDescription =
      description.trim().length > 0 ? description.trim() : null;

    const payload = {
      title,
      subjectId: subjectId === "" ? null : subjectId,
      scheduledDate,
      startTime: startTime.trim() === "" ? null : startTime.trim(),
      endTime: endTime.trim() === "" ? null : endTime.trim(),
      estimatedMinutes: parsedEstimated,
      priority,
      status,
      description: normalizedDescription,
    };

    const schema =
      mode === "create" ? createTaskInputSchema : updateTaskInputSchema;
    const parsed = schema.safeParse(payload);

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);

      if (nextErrors.title) {
        titleRef.current?.focus();
      } else if (nextErrors.scheduledDate) {
        dateRef.current?.focus();
      } else if (nextErrors.estimatedMinutes) {
        estimatedRef.current?.focus();
      } else if (nextErrors.startTime) {
        startTimeRef.current?.focus();
      } else if (nextErrors.endTime) {
        endTimeRef.current?.focus();
      }
      return;
    }

    setErrors({});
    await onSubmit({
      title: parsed.data.title ?? title.trim(),
      subjectId:
        parsed.data.subjectId !== undefined
          ? parsed.data.subjectId
          : payload.subjectId,
      scheduledDate: parsed.data.scheduledDate ?? scheduledDate,
      startTime:
        parsed.data.startTime !== undefined
          ? parsed.data.startTime
          : payload.startTime,
      endTime:
        parsed.data.endTime !== undefined
          ? parsed.data.endTime
          : payload.endTime,
      estimatedMinutes: parsed.data.estimatedMinutes ?? parsedEstimated,
      priority: parsed.data.priority ?? priority,
      status: parsed.data.status ?? status,
      description:
        parsed.data.description !== undefined
          ? parsed.data.description
          : normalizedDescription,
    });
  }

  return (
    <form
      aria-labelledby={formHeadingId}
      noValidate
      onSubmit={handleSubmit}
      className={`rounded-xl bg-white p-6 ${ELEVATED_FORM_SHADOW}`}
    >
      <div className="border-b border-slate-200 pb-4">
        <h3
          id={formHeadingId}
          className="text-base font-semibold text-slate-950"
        >
          {mode === "create" ? "Thêm task mới" : "Chỉnh sửa task"}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Nhập thông tin lịch học, thời lượng dự kiến và môn học liên quan để
          lưu cục bộ.
        </p>
      </div>

      <div className="mt-5 space-y-5">
        {/* Title + Subject Row */}
        <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(14rem,1fr)] gap-5">
          <div>
            <label
              htmlFor={titleId}
              className="block text-sm font-medium text-slate-900"
            >
              Tiêu đề task <span aria-hidden="true">*</span>
            </label>
            <input
              ref={titleRef}
              id={titleId}
              name="title"
              type="text"
              required
              maxLength={160}
              autoFocus
              disabled={isSubmitting}
              value={title}
              aria-invalid={errors.title ? "true" : undefined}
              aria-describedby={errors.title ? titleErrorId : undefined}
              placeholder="Ví dụ: Giải bài tập chương 2 Đại số tuyến tính"
              onChange={(e) => {
                setTitle(e.target.value);
                clearFieldError("title");
              }}
              className={`mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-100 ${
                errors.title
                  ? "border-rose-600 bg-rose-50/30"
                  : "border-slate-300 hover:border-slate-400"
              } ${FOCUS_RING_CLASSES}`}
            />
            {errors.title ? (
              <p
                id={titleErrorId}
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-700"
              >
                {errors.title}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={subjectIdField}
              className="block text-sm font-medium text-slate-900"
            >
              Môn học
            </label>
            <select
              id={subjectIdField}
              name="subjectId"
              disabled={isSubmitting}
              value={subjectId}
              aria-describedby={
                subjects.length === 0 ? subjectHintId : undefined
              }
              onChange={(e) => {
                setSubjectId(e.target.value);
                clearFieldError("subjectId");
              }}
              className={`mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 hover:border-slate-400 disabled:cursor-not-allowed disabled:bg-slate-100 ${FOCUS_RING_CLASSES}`}
            >
              <option value="">Không có môn học</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
            {subjects.length === 0 ? (
              <p id={subjectHintId} className="mt-1 text-xs text-slate-500">
                Chưa có môn học nào. Bạn vẫn có thể lưu task hoặc thêm môn học ở
                trang Settings.
              </p>
            ) : null}
          </div>
        </div>

        {/* Date, Time Range & Duration Row */}
        <div className="grid grid-cols-4 gap-4">
          <div>
            <label
              htmlFor={dateId}
              className="block text-sm font-medium text-slate-900"
            >
              Ngày học <span aria-hidden="true">*</span>
            </label>
            <input
              ref={dateRef}
              id={dateId}
              name="scheduledDate"
              type="date"
              required
              disabled={isSubmitting}
              value={scheduledDate}
              aria-invalid={errors.scheduledDate ? "true" : undefined}
              aria-describedby={errors.scheduledDate ? dateErrorId : undefined}
              onChange={(e) => {
                setScheduledDate(e.target.value);
                clearFieldError("scheduledDate");
              }}
              className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums text-slate-950 disabled:cursor-not-allowed disabled:bg-slate-100 ${
                errors.scheduledDate
                  ? "border-rose-600 bg-rose-50/30"
                  : "border-slate-300 hover:border-slate-400"
              } ${FOCUS_RING_CLASSES}`}
            />
            {errors.scheduledDate ? (
              <p
                id={dateErrorId}
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-700"
              >
                {errors.scheduledDate}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={estimatedId}
              className="block text-sm font-medium text-slate-900"
            >
              Dự kiến (phút) <span aria-hidden="true">*</span>
            </label>
            <input
              ref={estimatedRef}
              id={estimatedId}
              name="estimatedMinutes"
              type="number"
              min={1}
              max={1440}
              step={5}
              required
              disabled={isSubmitting}
              value={estimatedMinutesInput}
              aria-invalid={errors.estimatedMinutes ? "true" : undefined}
              aria-describedby={
                errors.estimatedMinutes ? estimatedErrorId : undefined
              }
              onChange={(e) => {
                setEstimatedMinutesInput(e.target.value);
                clearFieldError("estimatedMinutes");
              }}
              className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums text-slate-950 disabled:cursor-not-allowed disabled:bg-slate-100 ${
                errors.estimatedMinutes
                  ? "border-rose-600 bg-rose-50/30"
                  : "border-slate-300 hover:border-slate-400"
              } ${FOCUS_RING_CLASSES}`}
            />
            {errors.estimatedMinutes ? (
              <p
                id={estimatedErrorId}
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-700"
              >
                {errors.estimatedMinutes}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={startTimeId}
              className="block text-sm font-medium text-slate-900"
            >
              Giờ bắt đầu
            </label>
            <input
              ref={startTimeRef}
              id={startTimeId}
              name="startTime"
              type="time"
              disabled={isSubmitting}
              value={startTime}
              aria-invalid={errors.startTime ? "true" : undefined}
              aria-describedby={errors.startTime ? startTimeErrorId : undefined}
              onChange={(e) => {
                setStartTime(e.target.value);
                clearFieldError("startTime");
                clearFieldError("endTime");
              }}
              className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums text-slate-950 disabled:cursor-not-allowed disabled:bg-slate-100 ${
                errors.startTime
                  ? "border-rose-600 bg-rose-50/30"
                  : "border-slate-300 hover:border-slate-400"
              } ${FOCUS_RING_CLASSES}`}
            />
            {errors.startTime ? (
              <p
                id={startTimeErrorId}
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-700"
              >
                {errors.startTime}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={endTimeId}
              className="block text-sm font-medium text-slate-900"
            >
              Giờ kết thúc
            </label>
            <input
              ref={endTimeRef}
              id={endTimeId}
              name="endTime"
              type="time"
              disabled={isSubmitting}
              value={endTime}
              aria-invalid={errors.endTime ? "true" : undefined}
              aria-describedby={errors.endTime ? endTimeErrorId : undefined}
              onChange={(e) => {
                setEndTime(e.target.value);
                clearFieldError("endTime");
              }}
              className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2 text-sm tabular-nums text-slate-950 disabled:cursor-not-allowed disabled:bg-slate-100 ${
                errors.endTime
                  ? "border-rose-600 bg-rose-50/30"
                  : "border-slate-300 hover:border-slate-400"
              } ${FOCUS_RING_CLASSES}`}
            />
            {errors.endTime ? (
              <p
                id={endTimeErrorId}
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-700"
              >
                {errors.endTime}
              </p>
            ) : null}
          </div>
        </div>

        {/* Priority & Status Radio Groups */}
        <div className="grid grid-cols-2 gap-6">
          <fieldset disabled={isSubmitting}>
            <legend className="text-sm font-medium text-slate-900">
              Mức ưu tiên
            </legend>
            <div className="mt-2 flex gap-2">
              {TASK_PRIORITY_OPTIONS.map((option) => {
                const selected = priority === option.value;
                return (
                  <label
                    key={option.value}
                    className={`inline-flex cursor-pointer items-center rounded-lg border px-3 py-1.5 text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-700 ${
                      selected
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    } ${PRESS_FEEDBACK_CLASSES}`}
                  >
                    <input
                      type="radio"
                      name="priority"
                      value={option.value}
                      checked={selected}
                      onChange={() => setPriority(option.value)}
                      className="sr-only"
                    />
                    <span>{option.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset disabled={isSubmitting}>
            <legend className="text-sm font-medium text-slate-900">
              Trạng thái
            </legend>
            <div className="mt-2 flex gap-2">
              {TASK_STATUS_OPTIONS.map((option) => {
                const selected = status === option.value;
                return (
                  <label
                    key={option.value}
                    className={`inline-flex cursor-pointer items-center rounded-lg border px-3 py-1.5 text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-700 ${
                      selected
                        ? "border-teal-700 bg-teal-50/90 font-semibold text-teal-950"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    } ${PRESS_FEEDBACK_CLASSES}`}
                  >
                    <input
                      type="radio"
                      name="status"
                      value={option.value}
                      checked={selected}
                      onChange={() => setStatus(option.value)}
                      className="sr-only"
                    />
                    <span>{option.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>

        {/* Optional Description */}
        <div>
          <label
            htmlFor={descriptionId}
            className="block text-sm font-medium text-slate-900"
          >
            Mô tả chi tiết (Tùy chọn)
          </label>
          <textarea
            id={descriptionId}
            name="description"
            rows={3}
            maxLength={2000}
            disabled={isSubmitting}
            value={description}
            aria-invalid={errors.description ? "true" : undefined}
            aria-describedby={
              errors.description ? descriptionErrorId : undefined
            }
            placeholder="Ghi chú phạm vi bài học, trang sách hoặc mục tiêu đầu ra..."
            onChange={(e) => {
              setDescription(e.target.value);
              clearFieldError("description");
            }}
            className={`mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-100 ${
              errors.description
                ? "border-rose-600 bg-rose-50/30"
                : "border-slate-300 hover:border-slate-400"
            } ${FOCUS_RING_CLASSES}`}
          />
          {errors.description ? (
            <p
              id={descriptionErrorId}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {errors.description}
            </p>
          ) : null}
        </div>
      </div>

      {/* Actions */}
      <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <div>{footerLeftAction ?? null}</div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className={`rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
          >
            Hủy
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className={`inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
          >
            <SolarIcon name="check" active className="size-4" />
            <span>
              {isSubmitting
                ? "Đang lưu..."
                : mode === "create"
                  ? "Tạo task"
                  : "Lưu thay đổi"}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
