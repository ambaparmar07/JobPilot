/**
 * Common validation primitives and helpers.
 *
 * Lightweight, zero-dependency validation utilities to ensure runtime type safety
 * at the storage and external input boundaries.
 */

export type ValidationResult<T> = { success: true; data: T } | { success: false; errors: string[] };

/**
 * Checks if a value is a non-null, non-array object.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Checks if a value is a string.
 */
export function isString(value: unknown): value is string {
  return typeof value === "string";
}

/**
 * Checks if a value is a non-empty string (trimmed length > 0).
 */
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Validates an optional string field: must be undefined, null, or string.
 */
export function isOptionalString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === "string";
}

/**
 * Validates an ISO 8601 date or date-time string.
 * Accepts formats like "2026-10-04" or "2026-10-04T12:34:56.789Z".
 */
export function isValidIsoDateString(value: unknown): boolean {
  if (typeof value !== "string" || value.trim().length === 0) {
    return false;
  }
  // Basic ISO 8601 pattern check (YYYY-MM-DD or full ISO datetime)
  const isoPattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
  if (!isoPattern.test(value)) {
    return false;
  }
  const timestamp = Date.parse(value);
  return !Number.isNaN(timestamp);
}

/**
 * Validates that an object contains only JSON-serializable values
 * (strings, numbers, booleans, null, plain arrays, or plain objects).
 * Specifically rejects functions, symbols, BigInt, or undefined within values.
 */
export function isSerializableMetadata(value: unknown, depth = 0): boolean {
  if (depth > 10) return false; // Prevent circular reference stack overflow

  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return true;
  }

  if (
    typeof value === "undefined" ||
    typeof value === "function" ||
    typeof value === "symbol" ||
    typeof value === "bigint"
  ) {
    return false;
  }

  if (Array.isArray(value)) {
    return value.every((item) => isSerializableMetadata(item, depth + 1));
  }

  if (isRecord(value)) {
    return Object.values(value).every((val) => isSerializableMetadata(val, depth + 1));
  }

  return false;
}
