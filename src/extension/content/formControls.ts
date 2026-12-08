import { matchSelectOption, SelectOptionCandidate } from "../../core/content/selectMatcher";
import { evaluateChoiceGroup } from "../../core/content/choiceEvaluator";
import { getElementContext } from "../../core/matcher/legacyAdapter";

export function fillSelect(
  selectEl: HTMLSelectElement | null,
  targetValue: string | number | null | undefined
): boolean {
  if (!selectEl || targetValue === null || targetValue === undefined) return false;

  const candidates: SelectOptionCandidate[] = [];
  for (let i = 0; i < selectEl.options.length; i++) {
    const opt = selectEl.options[i];
    if (opt) {
      candidates.push({
        index: i,
        value: opt.value || "",
        text: opt.text || "",
      });
    }
  }

  const match = matchSelectOption(candidates, targetValue);
  if (match) {
    const matchedOpt = selectEl.options[match.option.index];
    if (matchedOpt) {
      selectEl.value = matchedOpt.value;
      selectEl.dispatchEvent(new Event("change", { bubbles: true }));
      selectEl.dispatchEvent(new Event("input", { bubbles: true }));

      const parent = selectEl.parentElement;
      if (parent) {
        const customDisplay = parent.querySelector(
          ".custom-select-trigger, .dropdown-toggle, .select-styled, .text"
        );
        if (customDisplay) {
          customDisplay.textContent = matchedOpt.text;
        }
      }
      return true;
    }
  }

  return false;
}

export function fillChoiceGroup(
  element: HTMLInputElement | null,
  targetValue: string | boolean | number | null | undefined
): boolean {
  if (!element) return false;

  const elementType = element.type === "radio" ? "radio" : "checkbox";
  const parentLabel = element.closest("label");
  let siblingLabel: HTMLLabelElement | null = null;
  if (element.id && typeof document !== "undefined") {
    try {
      const escapedId =
        typeof CSS !== "undefined" && CSS.escape ? CSS.escape(element.id) : element.id;
      siblingLabel = document.querySelector(`label[for="${escapedId}"]`);
    } catch {
      // Ignore CSS selector escape issues
    }
  }

  const nextText =
    element.nextElementSibling && typeof element.nextElementSibling === "object"
      ? (element.nextElementSibling as HTMLElement).innerText ||
        element.nextElementSibling.textContent ||
        ""
      : "";
  const optText = (
    parentLabel?.innerText ||
    siblingLabel?.innerText ||
    nextText ||
    element.value ||
    ""
  ).trim();
  const contextText = getElementContext(element);

  const evaluation = evaluateChoiceGroup({
    elementType,
    targetValue,
    optionText: optText,
    optionValue: element.value || "",
    contextText,
  });

  if (evaluation.shouldSelect) {
    element.checked = true;
    if (elementType === "radio") {
      element.click();
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      element.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return true;
  }

  return false;
}
