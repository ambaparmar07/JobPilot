export interface SelectOptionCandidate {
  value: string;
  text: string;
  index: number;
}

export interface SelectMatchResult {
  option: SelectOptionCandidate;
  strategy: "exact-text" | "exact-value" | "substring" | "numeric";
}

/**
 * Pure select option matching replicating legacy fillSelect() priority in scripts/content.js:
 * 1. Exact match against option.text (case-insensitive, trimmed) or option.value.
 * 2. Substring / fuzzy match (optText includes target OR target includes optText).
 * 3. Numeric match fallback for experience-like values (optText includes numeric target).
 */
export function matchSelectOption(
  options: SelectOptionCandidate[],
  targetValue: string | number | null | undefined
): SelectMatchResult | null {
  if (!options || options.length === 0 || targetValue === null || targetValue === undefined) {
    return null;
  }

  const targetStr = String(targetValue);
  const targetLower = targetStr.toLowerCase().trim();
  if (!targetLower) {
    return null;
  }

  let matchedOption: SelectOptionCandidate | null = null;
  let matchStrategy: SelectMatchResult["strategy"] | null = null;

  for (const opt of options) {
    const optText = (opt.text || "").toLowerCase().trim();
    const optVal = (opt.value || "").toLowerCase().trim();

    if (optText === targetLower) {
      return { option: opt, strategy: "exact-text" };
    }
    if (optVal === targetLower) {
      return { option: opt, strategy: "exact-value" };
    }

    if (!matchedOption) {
      if (optText.includes(targetLower) || targetLower.includes(optText)) {
        matchedOption = opt;
        matchStrategy = "substring";
      }
    }
  }

  if (matchedOption && matchStrategy) {
    return { option: matchedOption, strategy: matchStrategy };
  }

  // Number matching fallback for experience dropdowns (e.g. '1' matches '1 year' or '0 - 1 year')
  const num = Number(targetValue);
  if (!isNaN(num) && targetStr.trim() !== "") {
    for (const opt of options) {
      const optText = (opt.text || "").toLowerCase();
      if (optText.includes(targetStr.trim())) {
        return { option: opt, strategy: "numeric" };
      }
    }
  }

  return null;
}
