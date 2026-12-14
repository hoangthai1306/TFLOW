"use client";

import { useCallback, useEffect, useState } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import { DeleteSubjectDialog } from "@/components/subjects/delete-subject-dialog";
import {
  SubjectForm,
  type SubjectFormValues,
} from "@/components/subjects/subject-form";
import {
  EmptyState,
  ErrorState,
  FOCUS_RING_CLASSES,
  LoadingState,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";
import { subjectsRepository, type SubjectUsageCounts } from "@/lib/db";
import {
  DEFAULT_SUBJECT_DISPLAY_ICON,
  getSubjectColorLabel,
} from "@/lib/domain/subject-presets";
import type {
  CreateSubjectInput,
  EntityId,
  Subject,
  UpdateSubjectInput,
} from "@/lib/domain/types";

export interface SubjectsRepositoryPort {
  listAll: () => Promise<Subject[]>;
  getById: (id: EntityId) => Promise<Subject | undefined>;
  create: (input: CreateSubjectInput) => Promise<Subject>;
  update: (id: EntityId, patch: UpdateSubjectInput) => Promise<Subject>;
  remove: (id: EntityId) => Promise<void>;
  getUsageCounts?: (id: EntityId) => Promise<SubjectUsageCounts>;
}

interface SubjectsManagerProps {
  repository?: SubjectsRepositoryPort;
}

type ActiveFormState =
  { mode: "closed" } | { mode: "create" } | { mode: "edit"; subject: Subject };

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function SubjectsManager({
  repository = subjectsRepository,
}: SubjectsManagerProps) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formState, setFormState] = useState<ActiveFormState>({
    mode: "closed",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<{
    subject: Subject;
    usageCounts: SubjectUsageCounts;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const reloadSubjects = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const items = await repository.listAll();
      setSubjects(items);
    } catch (error) {
      setLoadError(
        extractErrorMessage(
          error,
          "Không thể đọc danh sách môn học từ cơ sở dữ liệu cục bộ.",
        ),
      );
    } finally {
      setIsLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    let cancelled = false;

    repository
      .listAll()
      .then((items) => {
        if (!cancelled) {
          setSubjects(items);
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(
            extractErrorMessage(
              error,
              "Không thể đọc danh sách môn học từ cơ sở dữ liệu cục bộ.",
            ),
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [repository]);

  function handleOpenCreate() {
    setActionError(null);
    setSuccessMessage(null);
    setFormState({ mode: "create" });
  }

  async function handleOpenEdit(subjectId: EntityId) {
    setActionError(null);
    setSuccessMessage(null);

    try {
      const latest = await repository.getById(subjectId);
      if (!latest) {
        setActionError(
          "Môn học không còn tồn tại trong cơ sở dữ liệu. Đã làm mới danh sách.",
        );
        await reloadSubjects();
        return;
      }
      setFormState({ mode: "edit", subject: latest });
    } catch (error) {
      setActionError(
        extractErrorMessage(
          error,
          "Không thể tải chi tiết môn học để chỉnh sửa.",
        ),
      );
    }
  }

  async function handleRequestDelete(subjectId: EntityId) {
    setActionError(null);
    setSuccessMessage(null);

    try {
      const latest = await repository.getById(subjectId);
      if (!latest) {
        setActionError(
          "Môn học không còn tồn tại trong cơ sở dữ liệu. Đã làm mới danh sách.",
        );
        await reloadSubjects();
        return;
      }

      const usageCounts = repository.getUsageCounts
        ? await repository.getUsageCounts(subjectId)
        : { taskCount: 0, sessionCount: 0 };

      setPendingDelete({ subject: latest, usageCounts });
    } catch (error) {
      setActionError(
        extractErrorMessage(
          error,
          "Không thể kiểm tra thông tin môn học trước khi xóa.",
        ),
      );
    }
  }

  async function handleFormSubmit(values: SubjectFormValues) {
    setIsSubmitting(true);
    setActionError(null);
    setSuccessMessage(null);

    try {
      if (formState.mode === "create") {
        const created = await repository.create({
          name: values.name,
          color: values.color,
          icon: values.icon,
        });
        const refreshed = await repository.listAll();
        setSubjects(refreshed);
        setFormState({ mode: "closed" });
        setSuccessMessage(`Đã thêm môn học "${created.name}".`);
      } else if (formState.mode === "edit") {
        const updated = await repository.update(formState.subject.id, {
          name: values.name,
          color: values.color,
          icon: values.icon,
        });
        const refreshed = await repository.listAll();
        setSubjects(refreshed);
        setFormState({ mode: "closed" });
        setSuccessMessage(`Đã cập nhật môn học "${updated.name}".`);
      }
    } catch (error) {
      setActionError(
        extractErrorMessage(
          error,
          "Không thể lưu thông tin môn học. Dữ liệu bạn vừa nhập vẫn được giữ lại.",
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;

    setIsDeleting(true);
    setActionError(null);
    setSuccessMessage(null);

    const targetName = pendingDelete.subject.name;
    const targetId = pendingDelete.subject.id;

    try {
      await repository.remove(targetId);

      if (formState.mode === "edit" && formState.subject.id === targetId) {
        setFormState({ mode: "closed" });
      }

      setPendingDelete(null);
      const refreshed = await repository.listAll();
      setSubjects(refreshed);
      setSuccessMessage(`Đã xóa môn học "${targetName}".`);
    } catch (error) {
      setPendingDelete(null);
      setActionError(
        extractErrorMessage(
          error,
          "Không thể xóa môn học. Đã đồng bộ lại dữ liệu.",
        ),
      );
      try {
        const refreshed = await repository.listAll();
        setSubjects(refreshed);
      } catch {
        // Keep current list if fallback reload also fails
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <section aria-labelledby="subjects-section-heading" className="space-y-5">
      <div className="flex items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h2
              id="subjects-section-heading"
              className="text-lg font-semibold tracking-tight text-slate-950"
            >
              Danh mục môn học
            </h2>
            {!isLoading && !loadError ? (
              <span className="rounded bg-slate-200/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                {subjects.length} môn học
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Tạo và gắn màu sắc, biểu tượng cho từng môn học để theo dõi lịch học
            và thống kê giờ tập trung.
          </p>
        </div>

        {formState.mode === "closed" && !loadError ? (
          <button
            type="button"
            disabled={isLoading}
            onClick={handleOpenCreate}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
          >
            <SolarIcon name="plus" active className="size-4" />
            <span>Thêm môn học</span>
          </button>
        ) : null}
      </div>

      {/* Mutation Success Feedback */}
      {successMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-4 border border-teal-200 border-l-4 border-l-teal-700 bg-teal-50/70 px-4 py-3 text-sm text-teal-950"
        >
          <div className="flex items-center gap-2.5">
            <SolarIcon name="check" active className="size-5 text-teal-700" />
            <span className="font-medium">{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className={`rounded px-2 py-1 text-xs font-semibold text-teal-900 hover:bg-teal-100 ${FOCUS_RING_CLASSES}`}
          >
            Đóng
          </button>
        </div>
      ) : null}

      {/* Mutation Error Feedback */}
      {actionError ? (
        <ErrorState
          title="Thao tác với môn học không thành công"
          description={actionError}
          retryLabel="Làm mới danh sách"
          onRetry={() => {
            setActionError(null);
            void reloadSubjects();
          }}
        />
      ) : null}

      {/* Create / Edit Form Panel */}
      {formState.mode === "create" ? (
        <SubjectForm
          key="create-subject-form"
          mode="create"
          isSubmitting={isSubmitting}
          onSubmit={handleFormSubmit}
          onCancel={() => setFormState({ mode: "closed" })}
        />
      ) : null}

      {formState.mode === "edit" ? (
        <SubjectForm
          key={`edit-subject-form-${formState.subject.id}`}
          mode="edit"
          initialValues={{
            name: formState.subject.name,
            color: formState.subject.color,
            icon: formState.subject.icon,
          }}
          isSubmitting={isSubmitting}
          onSubmit={handleFormSubmit}
          onCancel={() => setFormState({ mode: "closed" })}
        />
      ) : null}

      {/* List / Loading / Error / Empty Views */}
      {isLoading ? (
        <LoadingState title="Đang tải danh sách môn học..." lines={3} />
      ) : loadError ? (
        <ErrorState
          title="Không thể tải danh sách môn học"
          description={loadError}
          onRetry={() => {
            void reloadSubjects();
          }}
        />
      ) : subjects.length === 0 ? (
        <EmptyState
          icon="book"
          title="Chưa có môn học nào"
          description="Tạo môn học đầu tiên để phân loại công việc trên lịch tuần và thống kê thời gian tập trung theo môn."
          actionLabel={
            formState.mode === "closed" ? "Thêm môn học đầu tiên" : undefined
          }
          onAction={formState.mode === "closed" ? handleOpenCreate : undefined}
        />
      ) : (
        <ul
          aria-label="Danh sách môn học"
          className="divide-y divide-slate-200 border-y border-slate-200 bg-white"
        >
          {subjects.map((subject) => {
            const subjectHeadingId = `subject-title-${subject.id}`;
            const displayIcon = subject.icon ?? DEFAULT_SUBJECT_DISPLAY_ICON;
            const colorLabel = getSubjectColorLabel(subject.color);
            const isBeingEdited =
              formState.mode === "edit" && formState.subject.id === subject.id;

            return (
              <li
                key={subject.id}
                className={`flex items-center justify-between gap-6 px-6 py-4 ${
                  isBeingEdited ? "bg-teal-50/40" : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg border"
                    style={{
                      backgroundColor: `${subject.color}14`,
                      borderColor: `${subject.color}38`,
                      color: subject.color,
                    }}
                    aria-hidden="true"
                  >
                    <SolarIcon name={displayIcon} active className="size-5" />
                  </span>

                  <div className="min-w-0">
                    <h3
                      id={subjectHeadingId}
                      className="truncate text-sm font-semibold text-slate-950"
                    >
                      {subject.name}
                    </h3>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <span
                        className="inline-block size-2 rounded-full"
                        style={{ backgroundColor: subject.color }}
                        aria-hidden="true"
                      />
                      <span>Màu: {colorLabel}</span>
                      {subject.icon === null ? (
                        <span>· Biểu tượng mặc định</span>
                      ) : null}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting || isDeleting}
                    aria-describedby={subjectHeadingId}
                    onClick={() => {
                      void handleOpenEdit(subject.id);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
                  >
                    <SolarIcon name="edit" className="size-3.5" />
                    <span>Sửa</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting || isDeleting}
                    aria-describedby={subjectHeadingId}
                    onClick={() => {
                      void handleRequestDelete(subject.id);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:border-rose-300 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
                  >
                    <SolarIcon name="trash" className="size-3.5" />
                    <span>Xóa</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Native Modal Confirmation Dialog */}
      <DeleteSubjectDialog
        subject={pendingDelete?.subject ?? null}
        usageCounts={
          pendingDelete?.usageCounts ?? { taskCount: 0, sessionCount: 0 }
        }
        isDeleting={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!isDeleting) {
            setPendingDelete(null);
          }
        }}
      />
    </section>
  );
}
