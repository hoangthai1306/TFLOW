"use client";

import { useId, useRef, useState } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import {
  FOCUS_RING_CLASSES,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";
import {
  DEFAULT_SUBJECT_COLOR,
  DEFAULT_SUBJECT_DISPLAY_ICON,
  SUBJECT_COLOR_OPTIONS,
  SUBJECT_ICON_OPTIONS,
  type SubjectIconName,
} from "@/lib/domain/subject-presets";
import {
  createSubjectInputSchema,
  updateSubjectInputSchema,
} from "@/lib/validation/schemas";

export interface SubjectFormValues {
  name: string;
  color: string;
  icon: SubjectIconName | null;
}

interface SubjectFormProps {
  mode: "create" | "edit";
  initialValues?: SubjectFormValues;
  isSubmitting: boolean;
  onSubmit: (values: SubjectFormValues) => Promise<void> | void;
  onCancel: () => void;
}

interface FieldErrors {
  name?: string;
  color?: string;
  icon?: string;
}

const ELEVATED_FORM_SHADOW =
  "shadow-[0px_2px_3px_-1px_rgba(0,0,0,0.1),0px_1px_0px_0px_rgba(25,28,33,0.02),0px_0px_0px_1px_rgba(25,28,33,0.08)]";

export function SubjectForm({
  mode,
  initialValues,
  isSubmitting,
  onSubmit,
  onCancel,
}: SubjectFormProps) {
  const formHeadingId = useId();
  const nameInputId = useId();
  const nameHintId = useId();
  const nameErrorId = useId();
  const colorErrorId = useId();
  const iconErrorId = useId();

  const nameInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initialValues?.name ?? "");
  const [color, setColor] = useState(
    initialValues?.color ?? DEFAULT_SUBJECT_COLOR,
  );
  const [icon, setIcon] = useState<SubjectIconName | null>(
    initialValues?.icon ?? null,
  );
  const [errors, setErrors] = useState<FieldErrors>({});

  function validateSingleNameOnBlur() {
    if (name.length === 0) return;
    const check = createSubjectInputSchema.shape.name.safeParse(name);
    if (!check.success) {
      setErrors((prev) => ({
        ...prev,
        name: check.error.issues[0]?.message ?? "Tên môn học không hợp lệ.",
      }));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const schema =
      mode === "create" ? createSubjectInputSchema : updateSubjectInputSchema;

    const parsed = schema.safeParse({
      name,
      color,
      icon,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "name" && !nextErrors.name) {
          nextErrors.name = issue.message;
        } else if (key === "color" && !nextErrors.color) {
          nextErrors.color = issue.message;
        } else if (key === "icon" && !nextErrors.icon) {
          nextErrors.icon = issue.message;
        }
      }
      setErrors(nextErrors);

      if (nextErrors.name) {
        nameInputRef.current?.focus();
      }
      return;
    }

    setErrors({});
    await onSubmit({
      name: parsed.data.name ?? name.trim(),
      color: parsed.data.color ?? color,
      icon: parsed.data.icon !== undefined ? parsed.data.icon : icon,
    });
  }

  const previewName = name.trim() || "Tên môn học xem trước";
  const previewIcon = icon ?? DEFAULT_SUBJECT_DISPLAY_ICON;
  const nameDescribedBy = errors.name
    ? `${nameHintId} ${nameErrorId}`
    : nameHintId;

  return (
    <form
      aria-labelledby={formHeadingId}
      noValidate
      onSubmit={handleSubmit}
      className={`rounded-xl bg-white p-6 ${ELEVATED_FORM_SHADOW}`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h3
            id={formHeadingId}
            className="text-base font-semibold text-slate-950"
          >
            {mode === "create" ? "Thêm môn học mới" : "Chỉnh sửa môn học"}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Môn học giúp phân loại lịch học tuần, công việc và phiên tập trung
            Pomodoro.
          </p>
        </div>

        {/* Live Subject Badge Preview */}
        <div
          aria-label="Xem trước hiển thị môn học"
          className="inline-flex max-w-xs items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5"
        >
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-md"
            style={{
              backgroundColor: `${color}18`,
              color,
            }}
          >
            <SolarIcon name={previewIcon} active className="size-4" />
          </span>
          <span className="truncate text-xs font-semibold text-slate-900">
            {previewName}
          </span>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {/* Name Field */}
        <div>
          <label
            htmlFor={nameInputId}
            className="block text-sm font-medium text-slate-900"
          >
            Tên môn học <span aria-hidden="true">*</span>
          </label>
          <input
            ref={nameInputRef}
            id={nameInputId}
            name="name"
            type="text"
            required
            maxLength={80}
            autoFocus
            disabled={isSubmitting}
            value={name}
            aria-invalid={errors.name ? "true" : undefined}
            aria-describedby={nameDescribedBy}
            placeholder="Ví dụ: Đại số tuyến tính, Tiếng Anh học thuật..."
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) {
                setErrors((prev) => ({ ...prev, name: undefined }));
              }
            }}
            onBlur={validateSingleNameOnBlur}
            className={`mt-1.5 block w-full max-w-lg rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-100 ${
              errors.name
                ? "border-rose-600 bg-rose-50/30"
                : "border-slate-300 hover:border-slate-400"
            } ${FOCUS_RING_CLASSES}`}
          />
          <p id={nameHintId} className="mt-1 text-xs text-slate-500">
            Tối đa 80 ký tự. Khoảng trắng thừa ở hai đầu sẽ tự động được cắt
            gọn.
          </p>
          {errors.name ? (
            <p
              id={nameErrorId}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {errors.name}
            </p>
          ) : null}
        </div>

        {/* Color Fieldset */}
        <fieldset
          aria-describedby={errors.color ? colorErrorId : undefined}
          disabled={isSubmitting}
        >
          <legend className="text-sm font-medium text-slate-900">
            Màu nhận diện
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {SUBJECT_COLOR_OPTIONS.map((option) => {
              const selected =
                color.toUpperCase() === option.value.toUpperCase();
              return (
                <label
                  key={option.value}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-700 ${
                    selected
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  } ${PRESS_FEEDBACK_CLASSES}`}
                >
                  <input
                    type="radio"
                    name="color"
                    value={option.value}
                    checked={selected}
                    onChange={() => {
                      setColor(option.value);
                      if (errors.color) {
                        setErrors((prev) => ({ ...prev, color: undefined }));
                      }
                    }}
                    className="sr-only"
                  />
                  <span
                    className="size-3.5 shrink-0 rounded-full ring-1 ring-black/15"
                    style={{ backgroundColor: option.value }}
                    aria-hidden="true"
                  />
                  <span>{option.label}</span>
                </label>
              );
            })}
          </div>
          {errors.color ? (
            <p
              id={colorErrorId}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {errors.color}
            </p>
          ) : null}
        </fieldset>

        {/* Optional Icon Fieldset */}
        <fieldset
          aria-describedby={errors.icon ? iconErrorId : undefined}
          disabled={isSubmitting}
        >
          <legend className="text-sm font-medium text-slate-900">
            Biểu tượng (Tùy chọn)
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <label
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-700 ${
                icon === null
                  ? "border-teal-700 bg-teal-50/90 font-semibold text-teal-950"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
              } ${PRESS_FEEDBACK_CLASSES}`}
            >
              <input
                type="radio"
                name="icon"
                value=""
                checked={icon === null}
                onChange={() => {
                  setIcon(null);
                  if (errors.icon) {
                    setErrors((prev) => ({ ...prev, icon: undefined }));
                  }
                }}
                className="sr-only"
              />
              <SolarIcon
                name={DEFAULT_SUBJECT_DISPLAY_ICON}
                active={icon === null}
                className="size-4 text-slate-500"
              />
              <span>Mặc định</span>
            </label>

            {SUBJECT_ICON_OPTIONS.map((option) => {
              const selected = icon === option.value;
              return (
                <label
                  key={option.value}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal-700 ${
                    selected
                      ? "border-teal-700 bg-teal-50/90 font-semibold text-teal-950"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  } ${PRESS_FEEDBACK_CLASSES}`}
                >
                  <input
                    type="radio"
                    name="icon"
                    value={option.value}
                    checked={selected}
                    onChange={() => {
                      setIcon(option.value);
                      if (errors.icon) {
                        setErrors((prev) => ({ ...prev, icon: undefined }));
                      }
                    }}
                    className="sr-only"
                  />
                  <SolarIcon
                    name={option.value}
                    active={selected}
                    className={`size-4 ${
                      selected ? "text-teal-700" : "text-slate-500"
                    }`}
                  />
                  <span>{option.label}</span>
                </label>
              );
            })}
          </div>
          {errors.icon ? (
            <p
              id={iconErrorId}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {errors.icon}
            </p>
          ) : null}
        </fieldset>
      </div>

      {/* Form Actions */}
      <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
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
                ? "Tạo môn học"
                : "Lưu thay đổi"}
          </span>
        </button>
      </div>
    </form>
  );
}
