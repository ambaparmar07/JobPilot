/**
 * Email Extraction — pure functions extracted from emailFinder.js / background.js.
 *
 * All functions accept plain strings (text or raw HTML markup).
 * No DOM APIs, no browser globals, no Chrome APIs.
 */

import type { EmailMatch } from "./types.js";
import { cleanEmail, cleanMailtoHref, createEmailRegex } from "./normalize.js";

/**
 * Extracts and deduplicates email addresses from an arbitrary text or HTML string.
 *
 * Behavior mirrors `extractEmailsFromText` in emailFinder.js / background.js:
 * - Applies the shared EMAIL_REGEX to find raw candidates.
 * - Passes each through `cleanEmail` for normalization and validation.
 * - Deduplicates by cleaned email address within a single call.
 * - First source label wins for each unique email.
 *
 * @param text        Raw text or HTML string to search.
 * @param sourceLabel Human-readable label describing the source (used for display/ranking).
 */
export function extractEmailsFromText(text: string, sourceLabel = "Page content"): EmailMatch[] {
  const results: EmailMatch[] = [];
  if (!text) return results;

  const matches = text.match(createEmailRegex()) ?? [];
  for (const match of matches) {
    const cleaned = cleanEmail(match);
    if (cleaned && !results.some((r) => r.email === cleaned)) {
      results.push({ email: cleaned, source: sourceLabel });
    }
  }
  return results;
}

/**
 * Parses `mailto:` href strings found in raw HTML markup.
 *
 * This is the browser-independent counterpart to the DOM-based mailto scanning
 * in `extractFromDOM`. It extracts emails from `href="mailto:..."` attributes
 * in raw HTML text without requiring a parsed Document object.
 *
 * @param html        Raw HTML string.
 * @param sourceLabel Human-readable label for the source.
 */
export function extractMailtosFromHtml(html: string, sourceLabel = "Page content"): EmailMatch[] {
  const results: EmailMatch[] = [];
  if (!html) return results;

  // Match href="mailto:..." or href='mailto:...' attributes
  const mailtoPattern = /href=["']mailto:([^"'?\s]+)/gi;
  let m: RegExpExecArray | null;

  while ((m = mailtoPattern.exec(html)) !== null) {
    const rawHref = "mailto:" + m[1];
    const cleaned = cleanMailtoHref(rawHref);
    if (cleaned && !results.some((r) => r.email === cleaned)) {
      results.push({ email: cleaned, source: `${sourceLabel} (mailto link)` });
    }
  }

  return results;
}

/**
 * Merges two arrays of EmailMatch, deduplicating by email address.
 * The first occurrence wins (its source is preserved).
 */
export function mergeEmailMatches(primary: EmailMatch[], secondary: EmailMatch[]): EmailMatch[] {
  const seen = new Set(primary.map((m) => m.email));
  const result = [...primary];
  for (const item of secondary) {
    if (!seen.has(item.email)) {
      seen.add(item.email);
      result.push(item);
    }
  }
  return result;
}
