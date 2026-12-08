/**
 * Runtime validation for JobApplication.
 */

import type { ApplicationStatus, JobApplication } from "../types/application.js";
import {
  isRecord,
  isString,
  isNonEmptyString,
  isValidIsoDateString,
  isSerializableMetadata,
  type ValidationResult,
} from "./common.js";

export const VALID_APPLICATION_STATUSES: ReadonlySet<string> = new Set([
  "saved",
  "applied",
  "interviewing",
  "rejected",
  "offered",
  "accepted",
  "withdrawn",
]);

/**
 * Validates an unknown value as a JobApplication.
 */
export function validateJobApplication(input: unknown): ValidationResult<JobApplication> {
  const errors: string[] = [];

  if (!isRecord(input)) {
    return {
      success: false,
      errors: ["JobApplication must be a non-null object"],
    };
  }

  // Required: id
  if (!isNonEmptyString(input.id)) {
    errors.push("JobApplication.id is required and must be a non-empty string");
  }

  // Required: jobTitle
  if (!isNonEmptyString(input.jobTitle)) {
    errors.push("JobApplication.jobTitle is required and must be a non-empty string");
  }

  // Required: companyName
  if (!isNonEmptyString(input.companyName)) {
    errors.push("JobApplication.companyName is required and must be a non-empty string");
  }

  // Required: status
  if (!isString(input.status) || !VALID_APPLICATION_STATUSES.has(input.status)) {
    errors.push(
      `JobApplication.status must be one of: ${Array.from(VALID_APPLICATION_STATUSES).join(", ")}`
    );
  }

  // Required: createdAt (ISO 8601 date string)
  if (!isValidIsoDateString(input.createdAt)) {
    errors.push("JobApplication.createdAt is required and must be a valid ISO 8601 date string");
  }

  // Required: updatedAt (ISO 8601 date string)
  if (!isValidIsoDateString(input.updatedAt)) {
    errors.push("JobApplication.updatedAt is required and must be a valid ISO 8601 date string");
  }

  // Optional: appliedDate
  if (input.appliedDate !== undefined) {
    if (!isValidIsoDateString(input.appliedDate)) {
      errors.push("JobApplication.appliedDate must be a valid ISO 8601 date string if provided");
    }
  }

  // Optional: jobUrl
  if (input.jobUrl !== undefined && !isString(input.jobUrl)) {
    errors.push("JobApplication.jobUrl must be a string if provided");
  }

  // Optional: source
  if (input.source !== undefined && !isString(input.source)) {
    errors.push("JobApplication.source must be a string if provided");
  }

  // Optional: notes
  if (input.notes !== undefined && !isString(input.notes)) {
    errors.push("JobApplication.notes must be a string if provided");
  }

  // Optional: metadata
  if (input.metadata !== undefined) {
    if (!isRecord(input.metadata) || !isSerializableMetadata(input.metadata)) {
      errors.push("JobApplication.metadata must be a serializable key-value record if provided");
    }
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  const validApp: JobApplication = {
    id: input.id as string,
    jobTitle: input.jobTitle as string,
    companyName: input.companyName as string,
    status: input.status as ApplicationStatus,
    createdAt: input.createdAt as string,
    updatedAt: input.updatedAt as string,
  };

  if (input.appliedDate !== undefined) validApp.appliedDate = input.appliedDate as string;
  if (input.jobUrl !== undefined) validApp.jobUrl = input.jobUrl as string;
  if (input.source !== undefined) validApp.source = input.source as string;
  if (input.notes !== undefined) validApp.notes = input.notes as string;
  if (input.metadata !== undefined) validApp.metadata = input.metadata as Record<string, unknown>;

  return { success: true, data: validApp };
}

/**
 * Type guard for JobApplication.
 */
export function isJobApplication(input: unknown): input is JobApplication {
  return validateJobApplication(input).success;
}
