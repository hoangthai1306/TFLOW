import { getLocalDb, type TflowDatabase } from "@/lib/db/database";
import { ConfirmationRequiredError } from "@/lib/db/errors";
import { createPomodoroSessionsRepository } from "@/lib/db/repositories/pomodoro-sessions-repository";
import { createSettingsRepository } from "@/lib/db/repositories/settings-repository";
import { createSubjectsRepository } from "@/lib/db/repositories/subjects-repository";
import { createTasksRepository } from "@/lib/db/repositories/tasks-repository";

export const RESET_CONFIRMATION_TOKEN = "CONFIRM_RESET_ALL_LOCAL_DATA" as const;

export interface ResetLocalDataOptions {
  confirmationToken: string;
}

/**
 * Clears all local IndexedDB tables (`subjects`, `tasks`, `pomodoro_sessions`, `settings`).
 * Enforces an explicit confirmation token at the API boundary so data can never be wiped accidentally.
 */
export async function resetAllLocalData(
  options: ResetLocalDataOptions,
  db: TflowDatabase = getLocalDb(),
): Promise<void> {
  if (options.confirmationToken !== RESET_CONFIRMATION_TOKEN) {
    throw new ConfirmationRequiredError(
      `Thao tác reset yêu cầu mã xác nhận chính xác "${RESET_CONFIRMATION_TOKEN}".`,
    );
  }

  await db.transaction(
    "rw",
    [db.subjects, db.tasks, db.pomodoro_sessions, db.settings],
    async () => {
      await db.subjects.clear();
      await db.tasks.clear();
      await db.pomodoro_sessions.clear();
      await db.settings.clear();
    },
  );
}

/**
 * Development-only seed helper (never invoked automatically in production paths).
 */
export async function seedDevelopmentData(
  db: TflowDatabase = getLocalDb(),
): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "seedDevelopmentData không được phép chạy trong production environment.",
    );
  }

  const subjectsRepo = createSubjectsRepository(() => db);
  const tasksRepo = createTasksRepository(() => db);
  const sessionsRepo = createPomodoroSessionsRepository(() => db);
  const settingsRepo = createSettingsRepository(() => db);

  await settingsRepo.update({
    focusMinutes: 50,
    shortBreakMinutes: 10,
    longBreakMinutes: 15,
    dailyGoalMinutes: 120,
    timezone: "Asia/Ho_Chi_Minh",
    theme: "light",
  });

  const mathSubject = await subjectsRepo.create({
    name: "Toán cao cấp",
    color: "#0F766E",
    icon: "book",
  });

  const task = await tasksRepo.create({
    subjectId: mathSubject.id,
    title: "Ôn tập hệ phương trình tuyến tính",
    description: "Giải bài tập tự luyện chương 1",
    scheduledDate: "2026-12-14",
    startTime: "19:30",
    endTime: "20:20",
    estimatedMinutes: 50,
    priority: "high",
  });

  const startedSession = await sessionsRepo.create({
    taskId: task.id,
    subjectId: mathSubject.id,
    type: "focus",
    plannedMinutes: 25,
    startedAt: "2026-12-13T12:00:00.000Z",
  });

  await sessionsRepo.completeSession(startedSession.id, {
    endedAt: "2026-12-13T12:25:00.000Z",
    actualMinutes: 25,
  });
}
