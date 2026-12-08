import { describe, it, expect } from "vitest";
import { matchSelectOption, SelectOptionCandidate } from "../../../src/core/content/selectMatcher";

describe("selectMatcher", () => {
  const options: SelectOptionCandidate[] = [
    { index: 0, value: "", text: "Select an option" },
    { index: 1, value: "full_time", text: "Full Time" },
    { index: 2, value: "part_time", text: "Part Time" },
    { index: 3, value: "contract", text: "Contract / Freelance" },
    { index: 4, value: "0-1", text: "0 - 1 year" },
    { index: 5, value: "1-3", text: "1 - 3 years" },
    { index: 6, value: "3-5", text: "3 - 5 years" },
  ];

  it("matches exact text (case-insensitive and trimmed)", () => {
    const res = matchSelectOption(options, "  full time  ");
    expect(res).not.toBeNull();
    expect(res?.strategy).toBe("exact-text");
    expect(res?.option.value).toBe("full_time");
  });

  it("matches exact value", () => {
    const res = matchSelectOption(options, "contract");
    expect(res).not.toBeNull();
    expect(res?.strategy).toBe("exact-value");
    expect(res?.option.index).toBe(3);
  });

  it("matches substring / fuzzy match", () => {
    const res = matchSelectOption(options, "Freelance");
    expect(res).not.toBeNull();
    expect(res?.strategy).toBe("substring");
    expect(res?.option.value).toBe("contract");
  });

  it("matches numeric experience values using legacy fallback", () => {
    // Legacy behavior: targetValue  1 matches 0 - 1 year because 0 - 1 year.includes(1)
    const res = matchSelectOption(options, "1");
    expect(res).not.toBeNull();
    expect(res?.option.value).toBe("0-1");
  });

  it("returns null when targetValue is empty, null, or undefined", () => {
    expect(matchSelectOption(options, "")).toBeNull();
    expect(matchSelectOption(options, null)).toBeNull();
    expect(matchSelectOption(options, undefined)).toBeNull();
    expect(matchSelectOption([], "full_time")).toBeNull();
  });

  it("returns null when no option matches", () => {
    const res = matchSelectOption(options, "internship_volunteer");
    expect(res).toBeNull();
  });
});
