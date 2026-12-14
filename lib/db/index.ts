export {
  createTflowDatabase,
  DEFAULT_LOCAL_DB_NAME,
  getLocalDb,
  TflowDatabase,
} from "@/lib/db/database";
export {
  ActiveSessionExistsError,
  BackupConflictError,
  BackupParseError,
  ConfirmationRequiredError,
  DataValidationError,
  DuplicateEntityError,
  EntityNotFoundError,
  ForeignKeyReferenceError,
  InvalidSessionTransitionError,
  MultipleActiveSessionsError,
} from "@/lib/db/errors";
export {
  createSubjectsRepository,
  subjectsRepository,
  type SubjectUsageCounts,
} from "@/lib/db/repositories/subjects-repository";
export {
  createTasksRepository,
  tasksRepository,
} from "@/lib/db/repositories/tasks-repository";
export {
  createPomodoroSessionsRepository,
  pomodoroSessionsRepository,
  type CompletePomodoroSessionParams,
} from "@/lib/db/repositories/pomodoro-sessions-repository";
export {
  buildDefaultSettings,
  createSettingsRepository,
  migrateLegacySettingsRecord,
  settingsRepository,
  type LegacySettingsRecordLike,
} from "@/lib/db/repositories/settings-repository";
export {
  buildBackupFilename,
  exportDatabaseToEnvelope,
  exportDatabaseToJson,
  getLocalDataCounts,
  importDatabaseFromJson,
  previewBackupFromJson,
  type BackupPreviewSummary,
  type ImportConflictStrategy,
  type ImportDatabaseOptions,
  type ImportDatabaseSummary,
  type ImportMode,
  type LocalDataCounts,
} from "@/lib/db/backup";
export {
  RESET_CONFIRMATION_TOKEN,
  resetAllLocalData,
  seedDevelopmentData,
  type ResetLocalDataOptions,
} from "@/lib/db/reset";
