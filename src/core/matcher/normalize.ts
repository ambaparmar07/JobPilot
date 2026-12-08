/**
 * Clean and normalize text context by stripping asterisks/bullets/punctuation,
 * collapsing multiple spaces, and converting to lowercase.
 */
export function normalizeContext(texts: string[]): string {
  return texts
    .filter((t) => typeof t === "string" && t.trim().length > 0)
    .join(" ")
    .replace(/[✱*•:?]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
