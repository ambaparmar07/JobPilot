/**
 * Runtime validation for CustomQuestion.
 */

import type { CustomQuestion, QuestionCategory } from "../types/question.js";
import {
  isRecord,
  isString,
  isNonEmptyString,
  isSerializableMetadata,
  type ValidationResult,
} from "./common.js";

const VALID_QUESTION_CATEGORIES: ReadonlySet<string> = new Set([
  "general",
  "behavioral",
  "technical",
  "screener",
  "custom",
]);

/**
 * Validates an unknown value as a CustomQuestion.
 */
export function validateCustomQuestion(input: unknown): ValidationResult<CustomQuestion> {
  const errors: string[] = [];

  if (!isRecord(input)) {
    return {
      success: false,
      errors: ["CustomQuestion must be a non-null object"],
    };
  }

  // Required: key
  if (!isNonEmptyString(input.key)) {
    errors.push("CustomQuestion.key is required and must be a non-empty string");
  }

  // Required: value
  if (!isString(input.value)) {
    errors.push("CustomQuestion.value is required and must be a string");
  }

  // Optional: id
  if (input.id !== undefined && !isString(input.id)) {
    errors.push("CustomQuestion.id must be a string if provided");
  }

  // Optional: category
  if (input.category !== undefined) {
    if (!isString(input.category) || !VALID_QUESTION_CATEGORIES.has(input.category)) {
      errors.push(
        `CustomQuestion.category must be one of: ${Array.from(VALID_QUESTION_CATEGORIES).join(", ")}`
      );
    }
  }

  // Optional: metadata
  if (input.metadata !== undefined) {
    if (!isRecord(input.metadata) || !isSerializableMetadata(input.metadata)) {
      errors.push("CustomQuestion.metadata must be a serializable key-value record if provided");
    }
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  const validQuestion: CustomQuestion = {
    key: input.key as string,
    value: input.value as string,
  };

  if (input.id !== undefined) validQuestion.id = input.id as string;
  if (input.category !== undefined) validQuestion.category = input.category as QuestionCategory;
  if (input.metadata !== undefined)
    validQuestion.metadata = input.metadata as Record<string, unknown>;

  return { success: true, data: validQuestion };
}

/**
 * Type guard for CustomQuestion.
 */
export function isCustomQuestion(input: unknown): input is CustomQuestion {
  return validateCustomQuestion(input).success;
}
