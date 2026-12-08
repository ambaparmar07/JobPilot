export interface ChoiceEvaluationParams {
  elementType: "radio" | "checkbox";
  targetValue: string | boolean | number | null | undefined;
  optionText?: string;
  optionValue?: string;
  contextText?: string;
}

export interface ChoiceEvaluationResult {
  shouldSelect: boolean;
  reason: "yes-match" | "no-match" | "custom-match" | "checkbox-terms" | "checkbox-option" | "none";
}

/**
 * Pure evaluation for radio buttons and checkboxes matching legacy fillChoiceGroup() in scripts/content.js.
 */
export function evaluateChoiceGroup(params: ChoiceEvaluationParams): ChoiceEvaluationResult {
  const { elementType, targetValue, optionText = "", optionValue = "", contextText = "" } = params;

  if (targetValue === null || targetValue === undefined) {
    // Checkbox might still check if terms/agreement context matches even without targetValue
    if (elementType === "checkbox" && contextText) {
      const lowerContext = contextText.toLowerCase();
      if (
        lowerContext.includes("junk") ||
        lowerContext.includes("spam") ||
        lowerContext.includes("agree") ||
        lowerContext.includes("terms")
      ) {
        return { shouldSelect: true, reason: "checkbox-terms" };
      }
    }
    return { shouldSelect: false, reason: "none" };
  }

  const targetLower = String(targetValue).toLowerCase().trim();
  const isTargetYes =
    targetLower === "yes" ||
    targetLower.startsWith("y") ||
    targetLower === "true" ||
    targetLower === "authorized" ||
    targetLower.includes("authorized to work");
  const isTargetNo =
    targetLower === "no" ||
    targetLower.startsWith("n") ||
    targetLower === "false" ||
    targetLower.includes("not authorized");

  const optTextLower = optionText.toLowerCase().trim();
  const optValLower = optionValue.toLowerCase().trim();
  const lowerContext = contextText.toLowerCase();

  // 1. Checkbox evaluation
  if (elementType === "checkbox") {
    // Check specific checkbox agreements (like 'junk/spam', 'terms', 'agree')
    if (
      lowerContext.includes("junk") ||
      lowerContext.includes("spam") ||
      lowerContext.includes("agree") ||
      lowerContext.includes("terms")
    ) {
      return { shouldSelect: true, reason: "checkbox-terms" };
    }

    // If checkbox for an industry or multiple choice (e.g. IT/Tech)
    if (targetLower && (optTextLower.includes(targetLower) || targetLower.includes(optTextLower))) {
      return { shouldSelect: true, reason: "checkbox-option" };
    }

    return { shouldSelect: false, reason: "none" };
  }

  // 2. Radio button evaluation
  if (elementType === "radio") {
    if (isTargetYes) {
      if (
        optTextLower === "yes" ||
        optValLower === "yes" ||
        optValLower === "true" ||
        optValLower === "1"
      ) {
        return { shouldSelect: true, reason: "yes-match" };
      }
    } else if (isTargetNo) {
      if (
        optTextLower === "no" ||
        optValLower === "no" ||
        optValLower === "false" ||
        optValLower === "0"
      ) {
        return { shouldSelect: true, reason: "no-match" };
      }
    } else {
      // Custom value (e.g., Start-up, Full time, etc.)
      if (
        (targetLower &&
          (optTextLower.includes(targetLower) || targetLower.includes(optTextLower))) ||
        optValLower === targetLower
      ) {
        return { shouldSelect: true, reason: "custom-match" };
      }
    }
  }

  return { shouldSelect: false, reason: "none" };
}
