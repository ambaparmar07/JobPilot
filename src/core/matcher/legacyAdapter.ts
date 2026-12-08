import { CandidateProfile } from "../types/profile";
import { FieldRule, MatchResult } from "./types";
import { matchFieldContext } from "./matcher";
import { normalizeContext } from "./normalize";

/**
 * Legacy match result shape expected by scripts/matcher.js and scripts/content.js.
 */
export interface LegacyMatchResult {
  key: string;
  value: string;
  isCustom?: boolean;
  rule?: FieldRule;
}

/**
 * Structural interface matching DOM elements (input, select, textarea, etc.).
 * Enables context extraction and matching in browser DOM and in headless/mock test environments.
 */
export interface LegacyElementLike {
  id?: string;
  name?: string;
  placeholder?: string;
  type?: string;
  value?: string;
  autocomplete?: string;
  tagName?: string;
  className?: string;
  classList?: { contains(cls: string): boolean };
  matches?(selector: string): boolean;
  labels?:
    Array<{ innerText?: string; textContent?: string }> | NodeListOf<HTMLLabelElement> | null;
  getAttribute?(name: string): string | null;
  closest?(selector: string): LegacyElementLike | null;
  previousElementSibling?: LegacyElementLike | null;
  parentElement?: LegacyElementLike | null;
  getRootNode?(): unknown;
  querySelectorAll?(selector: string): Array<LegacyElementLike> | NodeListOf<Element>;
  querySelector?(selector: string): LegacyElementLike | null;
  contains?(other: unknown): boolean;
  innerText?: string;
  textContent?: string;
}

/**
 * Universal Context Extraction
 * Extracts labels and field context across standard HTML, Gem, Greenhouse, Lever, Ashby, Workable, etc.
 * Faithful port of FormMatcher.getElementContext from scripts/matcher.js with safe guards for headless execution.
 */
export function getElementContext(el: LegacyElementLike): string {
  const parts: string[] = [];

  // 1. Native HTML labels (input.labels)
  if (el.labels && el.labels.length > 0) {
    for (const l of Array.from(el.labels)) {
      const text = l?.innerText || l?.textContent;
      if (text) parts.push(text.trim());
    }
  }

  // 2. Element Attributes
  if (el.id) parts.push(el.id);
  if (el.name) parts.push(el.name);
  if (el.placeholder) parts.push(el.placeholder);
  if (el.getAttribute) {
    const placeholder = el.getAttribute("placeholder");
    if (placeholder && !parts.includes(placeholder)) parts.push(placeholder);

    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel) parts.push(ariaLabel);

    const ariaLabelledby = el.getAttribute("aria-labelledby");
    if (ariaLabelledby && typeof document !== "undefined") {
      const ids = ariaLabelledby.split(/\s+/);
      for (const id of ids) {
        const labeledEl = document.getElementById(id);
        if (labeledEl) {
          const text = labeledEl.innerText || labeledEl.textContent;
          if (text) parts.push(text.trim());
        }
      }
    }

    const dataAuto = el.getAttribute("data-automation-id");
    if (dataAuto) parts.push(dataAuto);

    const dataTest = el.getAttribute("data-testid");
    if (dataTest) parts.push(dataTest);
  }

  if (el.autocomplete) parts.push(el.autocomplete);

  // 3. Associated <label for="id">
  if (
    el.id &&
    typeof document !== "undefined" &&
    typeof CSS !== "undefined" &&
    typeof CSS.escape === "function"
  ) {
    try {
      const label = document.querySelector(
        `label[for="${CSS.escape(el.id)}"]`
      ) as HTMLElement | null;
      if (label) {
        const text = label.innerText || label.textContent;
        if (text) parts.push(text.trim());
      }
    } catch {
      // Ignore CSS selector errors
    }
  }

  // 4. Closest parent <label>
  if (el.closest) {
    const parentLabel = el.closest("label");
    if (parentLabel) {
      const text = parentLabel.innerText || parentLabel.textContent;
      if (text) parts.push(text.trim());
    }
  }

  // 5. Direct preceding sibling elements
  let prev = el.previousElementSibling;
  while (prev) {
    const text = (prev.innerText || prev.textContent || "").trim();
    if (text && text.length < 150) {
      parts.push(text);
      break;
    }
    prev = prev.previousElementSibling;
  }

  // 6. Parent container hierarchy (traverses up to 5 levels for modern React wrappers and Shadow DOM)
  let current: LegacyElementLike | null | undefined =
    el.parentElement ||
    (typeof el.getRootNode === "function"
      ? ((el.getRootNode() as { host?: LegacyElementLike })?.host ?? null)
      : null);
  let depth = 0;
  const docBody = typeof document !== "undefined" ? document.body : null;

  while (current && current !== docBody && depth < 5) {
    depth++;

    // If current container contains multiple inputs (like a whole <form> or multi-field row),
    // DO NOT search inside it for generic labels, because it will return unrelated labels from other fields!
    if (current.querySelectorAll) {
      const inputsInContainer = current.querySelectorAll("input, select, textarea");
      const isChoice = el.type === "radio" || el.type === "checkbox";
      const otherInputs = Array.from(inputsInContainer).filter((inp) => {
        if (inp === el) return false;
        // Grouped choices (radios/checkboxes) sharing the same name belong to the same question/field
        if (isChoice && inp.type === el.type) {
          if (el.name && inp.name === el.name) return false;
          if (!el.name && !inp.name) return false;
        }
        return true;
      });
      if (otherInputs.length > 0) {
        break;
      }
    }

    // Check preceding siblings of current wrapper (e.g. HrisFormInputLabel above InputGroup)
    let parentPrev = current.previousElementSibling;
    while (parentPrev) {
      if (parentPrev.querySelector && parentPrev.querySelector("input, select, textarea")) {
        break;
      }
      const text = (parentPrev.innerText || parentPrev.textContent || "").trim();
      if (text && text.length < 150) {
        parts.push(text);
        break;
      }
      parentPrev = parentPrev.previousElementSibling;
    }

    // Check for any label, title, or heading inside current dedicated field wrapper
    if (current.querySelector) {
      const headingEl = current.querySelector(
        "label, legend, h1, h2, h3, h4, h5, h6, [class*='label'], [class*='title'], [class*='heading'], [class*='question'], [class*='prompt'], [data-qa]"
      );
      if (
        headingEl &&
        headingEl !== el &&
        (!headingEl.contains || !headingEl.contains(el as unknown as Node))
      ) {
        const hText = (headingEl.innerText || headingEl.textContent || "").trim();
        if (hText && hText.length < 150) {
          parts.push(hText);
        }
      }
    }

    // If this container is a dedicated field block (only 1 or 2 inputs inside it),
    // its text content (excluding current value) is almost always the question label!
    const isChoice = el.type === "radio" || el.type === "checkbox";
    const isChoiceLabel = isChoice && (current.tagName === "LABEL" || current.tagName === "label");
    const isChoiceWrapper =
      isChoice &&
      ((current.matches &&
        current.matches(
          "[class*='radio'], [class*='choice'], [class*='option'], [role='radiogroup']"
        )) ||
        (current.classList && current.classList.contains("radio-group")));

    const rawContainerText = current.innerText || current.textContent || "";
    const containerText = rawContainerText
      .replace(el.value || "", "")
      .replace(el.placeholder || "", "")
      .trim();
    if (!isChoiceLabel && containerText && containerText.length > 1 && containerText.length < 120) {
      parts.push(containerText);
      if (!isChoiceWrapper) {
        break; // Stop at first dedicated question wrapper
      }
    }

    current =
      current.parentElement ||
      (typeof current.getRootNode === "function"
        ? ((current.getRootNode() as { host?: LegacyElementLike })?.host ?? null)
        : null);
  }

  return normalizeContext(parts);
}

/**
 * Adapt a TypeScript MatchResult to the legacy FormMatcher return shape:
 * - On match: { key: string, value: string, isCustom?: boolean, rule?: FieldRule }
 * - On no match: null
 */
export function toLegacyMatchResult(result: MatchResult): LegacyMatchResult | null {
  if (!result.matched || result.profileKey === null || result.value === null) {
    return null;
  }

  const legacy: LegacyMatchResult = {
    key: result.profileKey,
    value: result.value,
  };

  if (result.isCustom) {
    legacy.isCustom = true;
  }

  if (result.rule) {
    legacy.rule = result.rule;
  }

  return legacy;
}

/**
 * Adapt a legacy match result back to the structured TypeScript MatchResult.
 */
export function fromLegacyMatchResult(legacy: LegacyMatchResult | null): MatchResult {
  if (!legacy) {
    return {
      matched: false,
      profileKey: null,
      value: null,
      score: 0,
      reason: "No match found",
    };
  }

  return {
    matched: true,
    profileKey: legacy.key,
    value: legacy.value,
    isCustom: legacy.isCustom,
    rule: legacy.rule,
    score: legacy.rule?.priority ?? (legacy.isCustom ? 100 : 0),
    reason: legacy.isCustom
      ? `Custom field key "${legacy.key}" matched context`
      : legacy.rule
        ? `Rule pattern matched key "${legacy.key}"`
        : `Matched key "${legacy.key}"`,
  };
}

/**
 * Match a DOM or mock element against a candidate profile, producing the legacy result format.
 * Bridges legacy FormMatcher.matchElement(el, profile) directly to TypeScript matchFieldContext.
 */
export function matchElement(
  el: LegacyElementLike,
  profile: CandidateProfile
): LegacyMatchResult | null {
  const context = getElementContext(el);
  const result = matchFieldContext(context, profile);
  return toLegacyMatchResult(result);
}

/**
 * Match a raw context string against a candidate profile, producing the legacy result format.
 */
export function matchLegacyContext(
  context: string,
  profile: CandidateProfile
): LegacyMatchResult | null {
  const result = matchFieldContext(context, profile);
  return toLegacyMatchResult(result);
}

/**
 * Compatibility class mirroring scripts/matcher.js FormMatcher.
 * Allows consumers of the legacy FormMatcher API to run against the tested TypeScript engine.
 */
export class LegacyFormMatcher {
  static getElementContext(el: LegacyElementLike): string {
    return getElementContext(el);
  }

  static matchElement(el: LegacyElementLike, profile: CandidateProfile): LegacyMatchResult | null {
    return matchElement(el, profile);
  }

  static matchContext(context: string, profile: CandidateProfile): LegacyMatchResult | null {
    return matchLegacyContext(context, profile);
  }
}
