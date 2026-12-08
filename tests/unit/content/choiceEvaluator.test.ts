import { describe, it, expect } from "vitest";
import { evaluateChoiceGroup } from "../../../src/core/content/choiceEvaluator";

describe("choiceEvaluator", () => {
  describe("radio evaluation", () => {
    it("matches affirmative/yes values against yes/true/1 options", () => {
      expect(
        evaluateChoiceGroup({
          elementType: "radio",
          targetValue: "yes",
          optionText: "Yes",
          optionValue: "yes",
        }).shouldSelect
      ).toBe(true);

      expect(
        evaluateChoiceGroup({
          elementType: "radio",
          targetValue: "true",
          optionText: "Agree",
          optionValue: "1",
        }).shouldSelect
      ).toBe(true);

      expect(
        evaluateChoiceGroup({
          elementType: "radio",
          targetValue: "y",
          optionText: "",
          optionValue: "true",
        }).shouldSelect
      ).toBe(true);
    });

    it("matches negative/no values against no/false/0 options", () => {
      expect(
        evaluateChoiceGroup({
          elementType: "radio",
          targetValue: "no",
          optionText: "No",
          optionValue: "no",
        }).shouldSelect
      ).toBe(true);

      expect(
        evaluateChoiceGroup({
          elementType: "radio",
          targetValue: "false",
          optionText: "Disagree",
          optionValue: "0",
        }).shouldSelect
      ).toBe(true);
    });

    it("matches custom string values", () => {
      // Legacy: optText.includes(targetLower) || targetLower.includes(optText) || optVal === targetLower
      expect(
        evaluateChoiceGroup({
          elementType: "radio",
          targetValue: "Full-time",
          optionText: "Full-time Employment",
          optionValue: "fulltime",
        }).shouldSelect
      ).toBe(true);

      expect(
        evaluateChoiceGroup({
          elementType: "radio",
          targetValue: "remote",
          optionText: "Work from home",
          optionValue: "remote",
        }).shouldSelect
      ).toBe(true);
    });

    it("does not select on mismatched radio values", () => {
      expect(
        evaluateChoiceGroup({
          elementType: "radio",
          targetValue: "yes",
          optionText: "No",
          optionValue: "0",
        }).shouldSelect
      ).toBe(false);
    });
  });

  describe("checkbox evaluation", () => {
    it("selects agreement/terms checkboxes even when targetValue is undefined", () => {
      const res = evaluateChoiceGroup({
        elementType: "checkbox",
        targetValue: undefined,
        contextText: "I agree to the terms and privacy policy and do not spam",
      });
      expect(res.shouldSelect).toBe(true);
      expect(res.reason).toBe("checkbox-terms");
    });

    it("selects option checkbox when option label matches targetValue", () => {
      const res = evaluateChoiceGroup({
        elementType: "checkbox",
        targetValue: "Technology",
        optionText: "Information Technology / Software",
      });
      expect(res.shouldSelect).toBe(true);
      expect(res.reason).toBe("checkbox-option");
    });

    it("returns false for unrelated checkbox", () => {
      const res = evaluateChoiceGroup({
        elementType: "checkbox",
        targetValue: "Finance",
        optionText: "Healthcare",
      });
      expect(res.shouldSelect).toBe(false);
    });
  });
});
