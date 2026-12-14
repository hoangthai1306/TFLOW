"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SolarIcon } from "@/components/icons/solar-icons";
import { TaskForm, type TaskFormValues } from "@/components/tasks/task-form";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  EmptyState,
  ErrorState,
  FOCUS_RING_CLASSES,
  LoadingState,
  PRESS_FEEDBACK_CLASSES,
} from "@/components/ui/state-panels";
import { subjectsRepository, tasksRepository } from "@/lib/db";
import { DEFAULT_SUBJECT_DISPLAY_ICON } from "@/lib/domain/subject-presets";
import {
  formatDurationMinutes,
  formatTaskTimeRange,
  getTaskPriorityLabel,
  getTaskStatusLabel,
  getTodayCalendarDate,
  TASK_STATUS_OPTIONS,
} from "@/lib/domain/task-presets";
import type {
  CreateTaskInput,
  EntityId,
  Subject,
  Task,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
} from "@/lib/domain/types";

export interface TasksRepositoryPort {
  listAll: () => Promise<Task[]>;
  getById: (id: EntityId) => Promise<Task | undefined>;
  create: (input: CreateTaskInput) => Promise<Task>;
  update: (id: EntityId, patch: UpdateTaskInput) => Promise<Task>;
  remove: (id: EntityId) => Promise<void>;
  getSessionCount?: (id: EntityId) => Promise<number>;
}

export interface TaskSubjectsRepositoryPort {
  listAll: () => Promise<Subject[]>;
}

interface TasksManagerProps {
  tasksRepo?: TasksRepositoryPort;
  subjectsRepo?: TaskSubjectsRepositoryPort;
}

type ActiveFormState =
  { mode: "closed" } | { mode: "create" } | { mode: "edit"; task: Task };

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function priorityBadgeClasses(priority: TaskPriority): string {
  switch (priority) {
    case "high":
      return "bg-rose-50 text-rose-800 ring-1 ring-rose-200";
    case "medium":
      return "bg-amber-50 text-amber-900 ring-1 ring-amber-200";
    case "low":
      return "bg-slate-100 text-slate-700 ring-1 ring-slate-200";
  }
}

export function TasksManager({
  tasksRepo = tasksRepository,
  subjectsRepo = subjectsRepository,
}: TasksManagerProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formState, setFormState] = useState<ActiveFormState>({
    mode: "closed",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<EntityId | null>(
    null,
  );

  const [pendingDelete, setPendingDelete] = useState<{
    task: Task;
    sessionCount: number;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const todayDate = useMemo(() => getTodayCalendarDate(), []);

  const subjectById = useMemo(() => {
    const map = new Map<EntityId, Subject>();
    for (const subject of subjects) {
      map.set(subject.id, subject);
    }
    return map;
  }, [subjects]);

  const reloadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [loadedTasks, loadedSubjects] = await Promise.all([
        tasksRepo.listAll(),
        subjectsRepo.listAll(),
      ]);
      setTasks(loadedTasks);
      setSubjects(loadedSubjects);
    } catch (error) {
      setLoadError(
        extractErrorMessage(
          error,
          "Không thể tải danh sách task và môn học từ cơ sở dữ liệu cục bộ.",
        ),
      );
    } finally {
      setIsLoading(false);
    }
  }, [tasksRepo, subjectsRepo]);

  useEffect(() => {
    let cancelled = false;

    Promise.all([tasksRepo.listAll(), subjectsRepo.listAll()])
      .then(([loadedTasks, loadedSubjects]) => {
        if (!cancelled) {
          setTasks(loadedTasks);
          setSubjects(loadedSubjects);
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(
            extractErrorMessage(
              error,
              "Không thể tải danh sách task và môn học từ cơ sở dữ liệu cục bộ.",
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
  }, [tasksRepo, subjectsRepo]);

  function handleOpenCreate() {
    setActionError(null);
    setSuccessMessage(null);
    setFormState({ mode: "create" });
  }

  async function handleOpenEdit(taskId: EntityId) {
    setActionError(null);
    setSuccessMessage(null);

    try {
      const latest = await tasksRepo.getById(taskId);
      if (!latest) {
        setActionError(
          "Task không còn tồn tại trong cơ sở dữ liệu. Đã làm mới danh sách.",
        );
        await reloadData();
        return;
      }
      setFormState({ mode: "edit", task: latest });
    } catch (error) {
      setActionError(
        extractErrorMessage(
          error,
          "Không thể tải thông tin task để chỉnh sửa.",
        ),
      );
    }
  }

  async function handleRequestDelete(taskId: EntityId) {
    setActionError(null);
    setSuccessMessage(null);

    try {
      const latest = await tasksRepo.getById(taskId);
      if (!latest) {
        setActionError(
          "Task không còn tồn tại trong cơ sở dữ liệu. Đã làm mới danh sách.",
        );
        await reloadData();
        return;
      }

      const sessionCount = tasksRepo.getSessionCount
        ? await tasksRepo.getSessionCount(taskId)
        : 0;

      setPendingDelete({ task: latest, sessionCount });
    } catch (error) {
      setActionError(
        extractErrorMessage(
          error,
          "Không thể kiểm tra thông tin task trước khi xóa.",
        ),
      );
    }
  }

  async function handleFormSubmit(values: TaskFormValues) {
    setIsSubmitting(true);
    setActionError(null);
    setSuccessMessage(null);

    try {
      if (formState.mode === "create") {
        const created = await tasksRepo.create(values);
        const refreshed = await tasksRepo.listAll();
        setTasks(refreshed);
        setFormState({ mode: "closed" });
        setSuccessMessage(`Đã thêm task "${created.title}".`);
      } else if (formState.mode === "edit") {
        const updated = await tasksRepo.update(formState.task.id, values);
        const refreshed = await tasksRepo.listAll();
        setTasks(refreshed);
        setFormState({ mode: "closed" });
        setSuccessMessage(`Đã cập nhật task "${updated.title}".`);
      }
    } catch (error) {
      setActionError(
        extractErrorMessage(
          error,
          "Không thể lưu task. Dữ liệu bạn vừa nhập vẫn được giữ lại.",
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleStatusChange(task: Task, nextStatus: TaskStatus) {
    if (task.status === nextStatus) return;

    setUpdatingStatusId(task.id);
    setActionError(null);
    setSuccessMessage(null);

    try {
      const updated = await tasksRepo.update(task.id, { status: nextStatus });
      const refreshed = await tasksRepo.listAll();
      setTasks(refreshed);
      setSuccessMessage(
        `Đã chuyển "${updated.title}" sang trạng thái "${getTaskStatusLabel(updated.status)}".`,
      );
    } catch (error) {
      setActionError(
        extractErrorMessage(
          error,
          "Không thể cập nhật trạng thái task. Đã giữ nguyên dữ liệu hiện tại.",
        ),
      );
      try {
        setTasks(await tasksRepo.listAll());
      } catch {
        // Keep current UI list if fallback refresh fails
      }
    } finally {
      setUpdatingStatusId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;

    setIsDeleting(true);
    setActionError(null);
    setSuccessMessage(null);

    const targetId = pendingDelete.task.id;
    const targetTitle = pendingDelete.task.title;

    try {
      await tasksRepo.remove(targetId);

      if (formState.mode === "edit" && formState.task.id === targetId) {
        setFormState({ mode: "closed" });
      }

      setPendingDelete(null);
      const refreshed = await tasksRepo.listAll();
      setTasks(refreshed);
      setSuccessMessage(`Đã xóa task "${targetTitle}".`);
    } catch (error) {
      setPendingDelete(null);
      setActionError(
        extractErrorMessage(
          error,
          "Không thể xóa task. Đã đồng bộ lại danh sách.",
        ),
      );
      try {
        setTasks(await tasksRepo.listAll());
      } catch {
        // Keep current list if fallback reload fails
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <section aria-labelledby="tasks-section-heading" className="space-y-5">
      <div className="flex items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h2
              id="tasks-section-heading"
              className="text-lg font-semibold tracking-tight text-slate-950"
            >
              Danh sách task học tập
            </h2>
            {!isLoading && !loadError ? (
              <span className="rounded bg-slate-200/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                {tasks.length} task
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Quản lý kế hoạch học tập theo ngày, khung giờ, thời lượng dự kiến và
            môn học. Bảng lịch tuần 7 ngày sẽ được mở rộng từ danh sách này ở
            Phase 2.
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
            <span>Thêm task</span>
          </button>
        ) : null}
      </div>

      {/* Success Banner */}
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

      {/* Mutation Error Banner */}
      {actionError ? (
        <ErrorState
          title="Thao tác với task không thành công"
          description={actionError}
          retryLabel="Làm mới danh sách"
          onRetry={() => {
            setActionError(null);
            void reloadData();
          }}
        />
      ) : null}

      {/* Create / Edit Form Panel */}
      {formState.mode === "create" ? (
        <TaskForm
          key="create-task-form"
          mode="create"
          subjects={subjects}
          isSubmitting={isSubmitting}
          onSubmit={handleFormSubmit}
          onCancel={() => setFormState({ mode: "closed" })}
        />
      ) : null}

      {formState.mode === "edit" ? (
        <TaskForm
          key={`edit-task-form-${formState.task.id}`}
          mode="edit"
          subjects={subjects}
          initialValues={{
            title: formState.task.title,
            subjectId: formState.task.subjectId,
            scheduledDate: formState.task.scheduledDate,
            startTime: formState.task.startTime,
            endTime: formState.task.endTime,
            estimatedMinutes: formState.task.estimatedMinutes,
            priority: formState.task.priority,
            status: formState.task.status,
            description: formState.task.description,
          }}
          isSubmitting={isSubmitting}
          onSubmit={handleFormSubmit}
          onCancel={() => setFormState({ mode: "closed" })}
        />
      ) : null}

      {/* Loading / Load Error / Empty / Ledger List */}
      {isLoading ? (
        <LoadingState title="Đang tải danh sách task..." lines={4} />
      ) : loadError ? (
        <ErrorState
          title="Không thể tải danh sách task"
          description={loadError}
          onRetry={() => {
            void reloadData();
          }}
        />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon="schedule"
          title="Chưa có task học tập nào"
          description="Tạo task đầu tiên với ngày học, thời lượng dự kiến và môn học tương ứng để bắt đầu lập kế hoạch."
          actionLabel={
            formState.mode === "closed" ? "Thêm task đầu tiên" : undefined
          }
          onAction={formState.mode === "closed" ? handleOpenCreate : undefined}
        />
      ) : (
        <ul
          aria-label="Danh sách task"
          className="divide-y divide-slate-200 border-y border-slate-200 bg-white"
        >
          {tasks.map((task) => {
            const taskHeadingId = `task-title-${task.id}`;
            const subject =
              task.subjectId !== null ? subjectById.get(task.subjectId) : null;
            const timeRange = formatTaskTimeRange(task.startTime, task.endTime);
            const isPastDate =
              task.scheduledDate < todayDate && task.status !== "done";
            const isBeingEdited =
              formState.mode === "edit" && formState.task.id === task.id;
            const isUpdatingRowStatus = updatingStatusId === task.id;

            return (
              <li
                key={task.id}
                className={`flex items-start justify-between gap-6 px-6 py-4 ${
                  isBeingEdited ? "bg-teal-50/40" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  {/* Metadata Row */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
                    <span className="font-semibold tabular-nums text-slate-900">
                      {task.scheduledDate}
                    </span>

                    {isPastDate ? (
                      <span className="shrink-0 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                        Ngày đã qua
                      </span>
                    ) : null}

                    {timeRange ? (
                      <span className="font-semibold tabular-nums text-teal-800">
                        {timeRange}
                      </span>
                    ) : null}

                    <span className="tabular-nums text-slate-600">
                      {formatDurationMinutes(task.estimatedMinutes)}
                      {task.completedMinutes > 0
                        ? ` · Đã học ${formatDurationMinutes(task.completedMinutes)}`
                        : ""}
                    </span>

                    {subject ? (
                      <span
                        className="inline-flex max-w-48 shrink-0 items-center gap-1.5 rounded px-2 py-0.5 font-medium"
                        style={{
                          backgroundColor: `${subject.color}14`,
                          color: subject.color,
                        }}
                      >
                        <SolarIcon
                          name={subject.icon ?? DEFAULT_SUBJECT_DISPLAY_ICON}
                          active
                          className="size-3.5 shrink-0"
                        />
                        <span className="truncate">{subject.name}</span>
                      </span>
                    ) : (
                      <span className="shrink-0 whitespace-nowrap rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-500">
                        Không có môn học
                      </span>
                    )}

                    <span
                      className={`shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-semibold ${priorityBadgeClasses(task.priority)}`}
                    >
                      Ưu tiên: {getTaskPriorityLabel(task.priority)}
                    </span>
                  </div>

                  {/* Title */}
                  <h3
                    id={taskHeadingId}
                    className={`mt-1.5 break-words text-sm font-semibold ${
                      task.status === "done"
                        ? "text-slate-500 line-through"
                        : "text-slate-950"
                    }`}
                  >
                    {task.title}
                  </h3>

                  {/* Optional Description */}
                  {task.description ? (
                    <p
                      title={task.description}
                      className="mt-1 line-clamp-2 break-words text-xs leading-relaxed text-slate-600"
                    >
                      {task.description}
                    </p>
                  ) : null}
                </div>

                {/* Inline Status Selector & Row Actions */}
                <div className="flex shrink-0 items-center gap-2 pt-0.5">
                  <select
                    aria-label={`Trạng thái của ${task.title}`}
                    disabled={isSubmitting || isDeleting || isUpdatingRowStatus}
                    value={task.status}
                    onChange={(e) => {
                      void handleStatusChange(
                        task,
                        e.target.value as TaskStatus,
                      );
                    }}
                    className={`rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_CLASSES}`}
                  >
                    {TASK_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={isSubmitting || isDeleting || isUpdatingRowStatus}
                    aria-describedby={taskHeadingId}
                    onClick={() => {
                      void handleOpenEdit(task.id);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
                  >
                    <SolarIcon name="edit" className="size-3.5" />
                    <span>Sửa</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting || isDeleting || isUpdatingRowStatus}
                    aria-describedby={taskHeadingId}
                    onClick={() => {
                      void handleRequestDelete(task.id);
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

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa task này?"
        confirmLabel="Xác nhận xóa"
        busyLabel="Đang xóa..."
        isBusy={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!isDeleting) {
            setPendingDelete(null);
          }
        }}
      >
        {pendingDelete ? (
          <>
            <p className="break-words rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-950">
              {pendingDelete.task.title}
            </p>
            {pendingDelete.sessionCount > 0 ? (
              <div className="mt-3 border-l-2 border-amber-600 bg-amber-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
                <p className="font-semibold">
                  Task đang gắn với{" "}
                  <span className="tabular-nums">
                    {pendingDelete.sessionCount}
                  </span>{" "}
                  phiên Pomodoro.
                </p>
                <p className="mt-1">
                  Các phiên Pomodoro này sẽ <strong>không bị xóa</strong> —
                  chúng được giữ lại trong lịch sử học và chuyển về trạng thái
                  chưa gắn task.
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Task sẽ bị xóa khỏi danh sách cục bộ. Các phiên Pomodoro đã ghi
                nhận (nếu có) sẽ không bị xóa.
              </p>
            )}
          </>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}
