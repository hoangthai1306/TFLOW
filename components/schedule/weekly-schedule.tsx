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
import {
  settingsRepository,
  subjectsRepository,
  tasksRepository,
} from "@/lib/db";
import { nowIsoUtc, toCalendarDateInTimezone } from "@/lib/domain/date-time";
import { DEFAULT_SUBJECT_DISPLAY_ICON } from "@/lib/domain/subject-presets";
import {
  DEFAULT_TASK_ESTIMATED_MINUTES,
  formatDurationMinutes,
  formatTaskTimeRange,
  getTaskPriorityLabel,
  getTaskStatusLabel,
  getTodayCalendarDate,
} from "@/lib/domain/task-presets";
import type {
  CalendarDateString,
  CreateTaskInput,
  EntityId,
  Settings,
  Subject,
  Task,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
} from "@/lib/domain/types";
import {
  formatDayMonth,
  formatWeekRangeLabel,
  getWeekRange,
  getWeekStartMonday,
  groupTasksByWeekDay,
  shiftWeek,
} from "@/lib/domain/week-schedule";

export interface WeeklyScheduleTasksPort {
  listByDateRange: (
    startDate: CalendarDateString,
    endDate: CalendarDateString,
  ) => Promise<Task[]>;
  getById: (id: EntityId) => Promise<Task | undefined>;
  create: (input: CreateTaskInput) => Promise<Task>;
  update: (id: EntityId, patch: UpdateTaskInput) => Promise<Task>;
  remove: (id: EntityId) => Promise<void>;
  getSessionCount?: (id: EntityId) => Promise<number>;
}

export interface WeeklyScheduleSubjectsPort {
  listAll: () => Promise<Subject[]>;
}

export interface WeeklyScheduleSettingsPort {
  get: () => Promise<Settings>;
}

interface WeeklyScheduleProps {
  tasksRepo?: WeeklyScheduleTasksPort;
  subjectsRepo?: WeeklyScheduleSubjectsPort;
  settingsRepo?: WeeklyScheduleSettingsPort;
  /** Optional fixed date (YYYY-MM-DD) for deterministic testing. */
  initialTodayDate?: CalendarDateString;
}

type ActiveFormState =
  | { mode: "closed" }
  | { mode: "create"; scheduledDate: CalendarDateString }
  | { mode: "edit"; task: Task };

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function statusBadgeStyle(status: TaskStatus): string {
  switch (status) {
    case "done":
      return "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200";
    case "in_progress":
      return "bg-teal-50 text-teal-900 ring-1 ring-teal-200";
    case "todo":
      return "bg-slate-100 text-slate-700 ring-1 ring-slate-200";
  }
}

function priorityTextStyle(priority: TaskPriority): string {
  switch (priority) {
    case "high":
      return "text-rose-700";
    case "medium":
      return "text-amber-800";
    case "low":
      return "text-slate-600";
  }
}

export function WeeklySchedule({
  tasksRepo = tasksRepository,
  subjectsRepo = subjectsRepository,
  settingsRepo = settingsRepository,
  initialTodayDate,
}: WeeklyScheduleProps) {
  const [todayDate, setTodayDate] = useState<CalendarDateString>(
    () => initialTodayDate ?? getTodayCalendarDate(),
  );
  const [weekAnchorDate, setWeekAnchorDate] = useState<CalendarDateString>(() =>
    getWeekStartMonday(initialTodayDate ?? getTodayCalendarDate()),
  );

  const [tasks, setTasks] = useState<Task[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const [formState, setFormState] = useState<ActiveFormState>({
    mode: "closed",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<{
    task: Task;
    sessionCount: number;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const weekRange = useMemo(
    () => getWeekRange(weekAnchorDate),
    [weekAnchorDate],
  );
  const currentWeekStart = useMemo(
    () => getWeekStartMonday(todayDate),
    [todayDate],
  );
  const isViewingCurrentWeek = weekRange.startDate === currentWeekStart;

  const subjectById = useMemo(() => {
    const map = new Map<EntityId, Subject>();
    for (const subject of subjects) {
      map.set(subject.id, subject);
    }
    return map;
  }, [subjects]);

  const tasksByDay = useMemo(
    () => groupTasksByWeekDay(tasks, weekRange.days),
    [tasks, weekRange.days],
  );

  // Sync user's configured timezone from settings (when not pinned by test)
  useEffect(() => {
    if (initialTodayDate) return;
    let cancelled = false;

    settingsRepo
      .get()
      .then((settings) => {
        if (cancelled) return;
        const tzToday = toCalendarDateInTimezone(
          nowIsoUtc(),
          settings.timezone,
        );
        setTodayDate((prev) => {
          if (prev === tzToday) return prev;
          setWeekAnchorDate((anchor) =>
            anchor === getWeekStartMonday(prev)
              ? getWeekStartMonday(tzToday)
              : anchor,
          );
          return tzToday;
        });
      })
      .catch(() => {
        // Keep system timezone fallback if settings read fails
      });

    return () => {
      cancelled = true;
    };
  }, [initialTodayDate, settingsRepo]);

  // Fetch tasks for the active 7-day range + subjects
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      tasksRepo.listByDateRange(weekRange.startDate, weekRange.endDate),
      subjectsRepo.listAll(),
    ])
      .then(([weekTasks, allSubjects]) => {
        if (!cancelled) {
          setTasks(weekTasks);
          setSubjects(allSubjects);
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(
            extractErrorMessage(
              error,
              "Không thể tải lịch học của tuần này từ cơ sở dữ liệu cục bộ.",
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
  }, [
    tasksRepo,
    subjectsRepo,
    weekRange.startDate,
    weekRange.endDate,
    refreshCounter,
  ]);

  const triggerReload = useCallback(() => {
    setIsLoading(true);
    setLoadError(null);
    setRefreshCounter((prev) => prev + 1);
  }, []);

  function navigateToWeek(nextAnchorDate: CalendarDateString) {
    setActionError(null);
    setSuccessMessage(null);
    setIsLoading(true);
    setLoadError(null);
    setWeekAnchorDate(nextAnchorDate);
  }

  function handlePreviousWeek() {
    navigateToWeek(shiftWeek(weekRange.startDate, -1));
  }

  function handleNextWeek() {
    navigateToWeek(shiftWeek(weekRange.startDate, 1));
  }

  function handleCurrentWeek() {
    if (isViewingCurrentWeek) return;
    navigateToWeek(currentWeekStart);
  }

  function handleOpenCreateForDate(date: CalendarDateString) {
    setActionError(null);
    setSuccessMessage(null);
    setFormState({ mode: "create", scheduledDate: date });
  }

  async function handleOpenEdit(taskId: EntityId) {
    setActionError(null);
    setSuccessMessage(null);

    try {
      const latest = await tasksRepo.getById(taskId);
      if (!latest) {
        setActionError(
          "Task không còn tồn tại trong cơ sở dữ liệu. Đã làm mới lịch tuần.",
        );
        triggerReload();
        return;
      }
      setFormState({ mode: "edit", task: latest });
    } catch (error) {
      setActionError(
        extractErrorMessage(error, "Không thể tải chi tiết task để chỉnh sửa."),
      );
    }
  }

  async function handleRequestDelete(task: Task) {
    setActionError(null);
    setSuccessMessage(null);

    try {
      const latest = await tasksRepo.getById(task.id);
      if (!latest) {
        setFormState({ mode: "closed" });
        setActionError(
          "Task không còn tồn tại trong cơ sở dữ liệu. Đã làm mới lịch tuần.",
        );
        triggerReload();
        return;
      }

      const sessionCount = tasksRepo.getSessionCount
        ? await tasksRepo.getSessionCount(task.id)
        : 0;
      setPendingDelete({ task: latest, sessionCount });
    } catch (error) {
      setActionError(
        extractErrorMessage(error, "Không thể kiểm tra Task trước khi xóa."),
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
        const targetWeekStart = getWeekStartMonday(created.scheduledDate);
        setFormState({ mode: "closed" });

        if (targetWeekStart !== weekRange.startDate) {
          setIsLoading(true);
          setWeekAnchorDate(targetWeekStart);
        } else {
          const refreshed = await tasksRepo.listByDateRange(
            weekRange.startDate,
            weekRange.endDate,
          );
          setTasks(refreshed);
        }

        setSuccessMessage(
          `Đã thêm task "${created.title}" vào ngày ${created.scheduledDate}.`,
        );
      } else if (formState.mode === "edit") {
        const updated = await tasksRepo.update(formState.task.id, values);
        const targetWeekStart = getWeekStartMonday(updated.scheduledDate);
        setFormState({ mode: "closed" });

        if (targetWeekStart !== weekRange.startDate) {
          setIsLoading(true);
          setWeekAnchorDate(targetWeekStart);
        } else {
          const refreshed = await tasksRepo.listByDateRange(
            weekRange.startDate,
            weekRange.endDate,
          );
          setTasks(refreshed);
        }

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
      const refreshed = await tasksRepo.listByDateRange(
        weekRange.startDate,
        weekRange.endDate,
      );
      setTasks(refreshed);
      setSuccessMessage(`Đã xóa task "${targetTitle}".`);
    } catch (error) {
      setPendingDelete(null);
      setActionError(
        extractErrorMessage(
          error,
          "Không thể xóa task. Đã đồng bộ lại lịch tuần.",
        ),
      );
      triggerReload();
    } finally {
      setIsDeleting(false);
    }
  }

  function renderTaskTile(task: Task) {
    const subject =
      task.subjectId !== null ? subjectById.get(task.subjectId) : null;
    const timeRange = formatTaskTimeRange(task.startTime, task.endTime);
    const isPastDate = task.scheduledDate < todayDate && task.status !== "done";
    const isDone = task.status === "done";
    const accentColor = subject?.color ?? "#64748B";

    return (
      <li key={task.id}>
        <button
          type="button"
          onClick={() => {
            void handleOpenEdit(task.id);
          }}
          style={{ borderLeftColor: accentColor }}
          className={`group block w-full rounded-md border border-slate-200 border-l-[3px] p-2.5 text-left hover:border-slate-300 hover:bg-slate-50 ${
            isPastDate ? "bg-slate-50/90" : "bg-white"
          } ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
        >
          {/* Time + Duration Line */}
          <div className="flex items-center justify-between gap-1.5 text-[11px] tabular-nums">
            <span className="truncate font-semibold text-teal-800">
              {timeRange ?? "Chưa xếp giờ"}
            </span>
            <span className="shrink-0 font-medium text-slate-500">
              {formatDurationMinutes(task.estimatedMinutes)}
            </span>
          </div>

          {/* Task Title */}
          <p
            title={task.title}
            className={`mt-1 line-clamp-2 break-words text-xs leading-snug font-semibold ${
              isDone ? "text-slate-600 line-through" : "text-slate-950"
            }`}
          >
            {task.title}
          </p>

          {/* Subject Line */}
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
            {subject ? (
              <>
                <span
                  className="flex size-4 shrink-0 items-center justify-center rounded"
                  style={{
                    backgroundColor: `${subject.color}18`,
                    color: subject.color,
                  }}
                  aria-hidden="true"
                >
                  <SolarIcon
                    name={subject.icon ?? DEFAULT_SUBJECT_DISPLAY_ICON}
                    active
                    className="size-3"
                  />
                </span>
                <span className="truncate font-medium text-slate-700">
                  {subject.name}
                </span>
              </>
            ) : (
              <span className="truncate font-medium text-slate-500">
                Không có môn học
              </span>
            )}
          </div>

          {/* Status & Priority Badges */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
            <span
              className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${statusBadgeStyle(task.status)}`}
            >
              {getTaskStatusLabel(task.status)}
            </span>
            <span
              className={`text-[10px] font-semibold ${priorityTextStyle(task.priority)}`}
            >
              {getTaskPriorityLabel(task.priority)}
            </span>
          </div>
        </button>
      </li>
    );
  }

  return (
    <section aria-labelledby="weekly-schedule-heading" className="space-y-5">
      {/* Week Navigation Toolbar */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h2
              id="weekly-schedule-heading"
              className="text-lg font-semibold tracking-tight tabular-nums text-slate-950"
            >
              Tuần{" "}
              {formatWeekRangeLabel(weekRange.startDate, weekRange.endDate)}
            </h2>
            {!isLoading && !loadError ? (
              <span className="rounded bg-slate-200/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                {tasks.length} task
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-slate-500"></p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div
            role="group"
            aria-label="Điều hướng tuần"
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-0.5"
          >
            <button
              type="button"
              aria-label="Tuần trước"
              onClick={handlePreviousWeek}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
            >
              <SolarIcon name="chevron-left" className="size-4" />
              <span>Tuần trước</span>
            </button>

            <button
              type="button"
              aria-label="Quay lại tuần hiện tại"
              disabled={isViewingCurrentWeek}
              onClick={handleCurrentWeek}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                isViewingCurrentWeek
                  ? "bg-teal-50 text-teal-900"
                  : "text-slate-700 hover:bg-slate-100 hover:text-slate-950"
              } disabled:cursor-default ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
            >
              Hôm nay
            </button>

            <button
              type="button"
              aria-label="Tuần sau"
              onClick={handleNextWeek}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
            >
              <span>Tuần sau</span>
              <SolarIcon name="chevron-right" className="size-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={() =>
              handleOpenCreateForDate(
                isViewingCurrentWeek ? todayDate : weekRange.startDate,
              )
            }
            className={`inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
          >
            <SolarIcon name="plus" active className="size-4" />
            <span>Thêm task</span>
          </button>
        </div>
      </div>

      {/* Success Feedback */}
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
          title="Thao tác trên lịch tuần không thành công"
          description={actionError}
          retryLabel="Làm mới lịch tuần"
          onRetry={() => {
            setActionError(null);
            triggerReload();
          }}
        />
      ) : null}

      {/* Reused Create / Edit TaskForm Panel */}
      {formState.mode === "create" ? (
        <TaskForm
          key={`create-week-task-${formState.scheduledDate}`}
          mode="create"
          subjects={subjects}
          initialValues={{
            title: "",
            subjectId: null,
            scheduledDate: formState.scheduledDate,
            startTime: null,
            endTime: null,
            estimatedMinutes: DEFAULT_TASK_ESTIMATED_MINUTES,
            priority: "medium",
            status: "todo",
            description: null,
          }}
          isSubmitting={isSubmitting}
          onSubmit={handleFormSubmit}
          onCancel={() => setFormState({ mode: "closed" })}
        />
      ) : null}

      {formState.mode === "edit" ? (
        <TaskForm
          key={`edit-week-task-${formState.task.id}`}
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
          footerLeftAction={
            <button
              type="button"
              disabled={isSubmitting || isDeleting}
              onClick={() => {
                void handleRequestDelete(formState.task);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:border-rose-300 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
            >
              <SolarIcon name="trash" className="size-4" />
              <span>Xóa task</span>
            </button>
          }
        />
      ) : null}

      {/* Main Weekly Schedule Content */}
      {isLoading ? (
        <LoadingState title="Đang tải lịch học tuần..." lines={4} />
      ) : loadError ? (
        <ErrorState
          title="Không thể tải lịch học tuần"
          description={loadError}
          onRetry={triggerReload}
        />
      ) : (
        <>
          {tasks.length === 0 ? (
            <EmptyState
              icon="schedule"
              title="Tuần này chưa có task nào"
              description=""
              actionLabel={
                formState.mode === "closed"
                  ? "Thêm task cho tuần này"
                  : undefined
              }
              onAction={
                formState.mode === "closed"
                  ? () =>
                      handleOpenCreateForDate(
                        isViewingCurrentWeek ? todayDate : weekRange.startDate,
                      )
                  : undefined
              }
            />
          ) : null}

          {/* 7-Column Desktop Calendar Grid (Mon–Sun) */}
          <div className="overflow-x-auto border border-slate-200 bg-white">
            <div
              role="region"
              aria-label="Lịch học 7 ngày từ Thứ 2 đến Chủ nhật"
              className="grid min-w-[840px] grid-cols-7 divide-x divide-slate-200"
            >
              {weekRange.days.map((day) => {
                const isToday = day.date === todayDate;
                const isPastDay = day.date < todayDate;
                const buckets = tasksByDay.get(day.date) ?? {
                  timed: [],
                  untimed: [],
                };
                const dayTaskCount =
                  buckets.timed.length + buckets.untimed.length;

                return (
                  <section
                    key={day.date}
                    aria-label={`${day.weekdayLabel}, ${formatDayMonth(day)}`}
                    data-date={day.date}
                    data-today={isToday ? "true" : undefined}
                    className="flex min-w-0 flex-col"
                  >
                    {/* Day Column Header */}
                    <div
                      className={`flex items-start justify-between gap-1 border-b px-2.5 py-3 ${
                        isToday
                          ? "border-b-2 border-b-teal-700 bg-teal-50/80"
                          : isPastDay
                            ? "border-b-slate-200 bg-slate-50/70"
                            : "border-b-slate-200 bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <h3
                          className={`truncate text-xs font-semibold ${
                            isToday ? "text-teal-950" : "text-slate-900"
                          }`}
                        >
                          {day.weekdayLabel}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <p className="text-xs tabular-nums text-slate-500">
                            {formatDayMonth(day)}
                          </p>
                          {isToday ? (
                            <span className="whitespace-nowrap rounded bg-teal-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Hôm nay
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={`Thêm task cho ${day.weekdayLabel} ngày ${day.date}`}
                        onClick={() => handleOpenCreateForDate(day.date)}
                        className={`flex size-6 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-200/70 hover:text-slate-950 ${PRESS_FEEDBACK_CLASSES} ${FOCUS_RING_CLASSES}`}
                      >
                        <SolarIcon name="plus" className="size-4" />
                      </button>
                    </div>

                    {/* Day Column Task List (independently scrollable for busy days) */}
                    <div className="max-h-[34rem] min-h-56 flex-1 space-y-3 overflow-y-auto overscroll-contain p-2">
                      {dayTaskCount === 0 ? (
                        <p className="pt-6 text-center text-xs text-slate-500">
                          Không có lịch
                        </p>
                      ) : (
                        <>
                          {buckets.timed.length > 0 ? (
                            <ul
                              aria-label={`Task có khung giờ ngày ${day.date}`}
                              className="space-y-2"
                            >
                              {buckets.timed.map(renderTaskTile)}
                            </ul>
                          ) : null}

                          {buckets.untimed.length > 0 ? (
                            <div className="space-y-1.5">
                              <p className="border-t border-dashed border-slate-200 pt-2 text-[10px] font-semibold text-slate-500">
                                Chưa xếp giờ
                              </p>
                              <ul
                                aria-label={`Task chưa xếp giờ ngày ${day.date}`}
                                className="space-y-2"
                              >
                                {buckets.untimed.map(renderTaskTile)}
                              </ul>
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Reused Delete Confirmation Modal */}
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
                  sessions Pomodoro.
                </p>
                <p className="mt-1">
                  Các sessions Pomodoro này sẽ <strong>không bị xóa</strong> —
                  chúng được giữ lại trong lịch sử học và chuyển về trạng thái
                  chưa gắn task.
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Task sẽ bị xóa khỏi lịch tuần cục bộ. Các sessions Pomodoro đã
                ghi nhận (nếu có) sẽ không bị xóa.
              </p>
            )}
          </>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}
