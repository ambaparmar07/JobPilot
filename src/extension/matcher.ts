/**
 * TypeScript Matcher Runtime Replacement Candidate.
 *
 * Reproduces the global API surface exposed by legacy scripts/matcher.js:
 * - window.FormMatcher
 * - window.FIELD_RULES
 *
 * Uses tested logic from src/core/matcher/* via legacyAdapter.ts.
 * NO DOM mutation, NO network, NO storage, NO Chrome runtime APIs.
 */

import {
  FIELD_RULES,
  getElementContext,
  matchElement,
  matchLegacyContext,
  type FieldRule,
  type LegacyElementLike,
  type LegacyMatchResult,
} from "../core/matcher/index.js";
import type { CandidateProfile } from "../core/types/profile.js";

declare global {
  interface Window {
    FormMatcher: typeof FormMatcher;
    FIELD_RULES: typeof FIELD_RULES;
  }
}

/**
 * Legacy-compatible FormMatcher class.
 * Exactly matches the static API expected by scripts/content.js.
 */
export class FormMatcher {
  /**
   * Universal Context Extraction
   * Extracts labels and field context across standard HTML, Gem, Greenhouse, Lever, Ashby, etc.
   */
  static getElementContext(el: LegacyElementLike): string {
    return getElementContext(el);
  }

  /**
   * Matches an element to a candidate profile, returning legacy result shape:
   * { key: string, value: string, isCustom?: boolean, rule?: FieldRule } | null
   */
  static matchElement(el: LegacyElementLike, profile: CandidateProfile): LegacyMatchResult | null {
    return matchElement(el, profile);
  }

  /**
   * Matches a raw context string to a candidate profile.
   */
  static matchContext(context: string, profile: CandidateProfile): LegacyMatchResult | null {
    return matchLegacyContext(context, profile);
  }
}

export { FIELD_RULES };
export type { FieldRule, LegacyElementLike, LegacyMatchResult };

// Attach to window and globalThis for classic script and Node test compatibility
const globalScope =
  typeof window !== "undefined"
    ? window
    : typeof globalThis !== "undefined"
      ? (globalThis as unknown as Window)
      : undefined;

if (globalScope) {
  globalScope.FormMatcher = FormMatcher;
  globalScope.FIELD_RULES = FIELD_RULES;
}
