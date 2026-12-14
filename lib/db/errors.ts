import type { z } from "zod";

export class DataValidationError extends Error {
  public readonly issues: z.core.$ZodIssue[];

  constructor(message: string, issues: z.core.$ZodIssue[] = []) {
    super(message);
    this.name = "DataValidationError";
    this.issues = issues;
  }
}

export class EntityNotFoundError extends Error {
  constructor(entityName: string, id: string) {
    super(`Không tìm thấy ${entityName} với ID "${id}".`);
    this.name = "EntityNotFoundError";
  }
}

export class DuplicateEntityError extends Error {
  constructor(entityName: string, id: string) {
    super(`${entityName} với ID "${id}" đã tồn tại.`);
    this.name = "DuplicateEntityError";
  }
}

export class ForeignKeyReferenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ForeignKeyReferenceError";
  }
}

export class BackupParseError extends Error {
  constructor(message: string = "Nội dung file JSON không hợp lệ.") {
    super(message);
    this.name = "BackupParseError";
  }
}

export class BackupConflictError extends Error {
  public readonly conflictingIds: string[];

  constructor(conflictingIds: string[]) {
    super(
      `Phát hiện ID bị trùng với dữ liệu hiện tại: ${conflictingIds.join(", ")}.`,
    );
    this.name = "BackupConflictError";
    this.conflictingIds = conflictingIds;
  }
}

export class ConfirmationRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfirmationRequiredError";
  }
}

export class ActiveSessionExistsError extends Error {
  public readonly activeSessionId: string;

  constructor(activeSessionId: string) {
    super(
      `Đã có một phiên Pomodoro đang hoạt động (ID "${activeSessionId}"). Vui lòng hoàn thành hoặc hủy phiên hiện tại trước khi bắt đầu phiên mới.`,
    );
    this.name = "ActiveSessionExistsError";
    this.activeSessionId = activeSessionId;
  }
}

export class MultipleActiveSessionsError extends Error {
  public readonly activeSessionIds: string[];

  constructor(activeSessionIds: string[]) {
    super(
      `Phát hiện ${activeSessionIds.length} phiên Pomodoro đang hoạt động cùng lúc (${activeSessionIds.join(", ")}). Dữ liệu không tự động bị xóa để tránh mất thông tin.`,
    );
    this.name = "MultipleActiveSessionsError";
    this.activeSessionIds = activeSessionIds;
  }
}

export class InvalidSessionTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidSessionTransitionError";
  }
}
