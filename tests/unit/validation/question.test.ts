import { describe, it, expect } from "vitest";
import { validateCustomQuestion, isCustomQuestion } from "../../../src/core/validation/question.js";
import type { QuestionCategory } from "../../../src/core/types/question.js";

describe("CustomQuestion Runtime Validation", () => {
  it("validates a minimal valid custom question", () => {
    const valid = {
      key: "reason to join",
      value: "Excited about the product mission",
    };
    const result = validateCustomQuestion(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.key).toBe("reason to join");
      expect(result.data.value).toBe("Excited about the product mission");
    }
    expect(isCustomQuestion(valid)).toBe(true);
  });

  it("validates a full custom question with id, category, and metadata", () => {
    const full = {
      id: "q-123",
      key: "years of react experience",
      value: "3 years",
      category: "technical" as QuestionCategory,
      metadata: { source: "LinkedIn", tags: ["frontend", "react"] },
    };
    const result = validateCustomQuestion(full);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.id).toBe("q-123");
      expect(result.data.category).toBe("technical");
      expect(result.data.metadata).toEqual({ source: "LinkedIn", tags: ["frontend", "react"] });
    }
  });

  it("rejects non-object input (null, string, number, array)", () => {
    expect(validateCustomQuestion(null).success).toBe(false);
    expect(validateCustomQuestion(undefined).success).toBe(false);
    expect(validateCustomQuestion("not-an-object").success).toBe(false);
    expect(validateCustomQuestion(123).success).toBe(false);
    expect(validateCustomQuestion([]).success).toBe(false);
  });

  it("rejects missing or empty key", () => {
    const res1 = validateCustomQuestion({ value: "answer" });
    expect(res1.success).toBe(false);
    if (!res1.success) {
      expect(res1.errors[0]).toContain("key is required");
    }

    const res2 = validateCustomQuestion({ key: "   ", value: "answer" });
    expect(res2.success).toBe(false);
  });

  it("rejects missing or non-string value", () => {
    const res1 = validateCustomQuestion({ key: "question" });
    expect(res1.success).toBe(false);
    if (!res1.success) {
      expect(res1.errors[0]).toContain("value is required");
    }

    const res2 = validateCustomQuestion({ key: "question", value: 42 });
    expect(res2.success).toBe(false);
  });

  it("validates every allowed question category", () => {
    const categories: QuestionCategory[] = [
      "general",
      "behavioral",
      "technical",
      "screener",
      "custom",
    ];

    for (const cat of categories) {
      const res = validateCustomQuestion({ key: "k", value: "v", category: cat });
      expect(res.success).toBe(true);
    }
  });

  it("rejects invalid question category", () => {
    const res = validateCustomQuestion({
      key: "k",
      value: "v",
      category: "unsupported_category",
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors[0]).toContain("category must be one of");
    }
  });

  it("rejects non-string id", () => {
    const res = validateCustomQuestion({ key: "k", value: "v", id: 1234 });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors[0]).toContain("id must be a string");
    }
  });

  it("rejects non-serializable metadata containing functions or symbols", () => {
    const res = validateCustomQuestion({
      key: "k",
      value: "v",
      metadata: { fn: () => "evil" },
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors[0]).toContain("metadata must be a serializable");
    }
  });
});
