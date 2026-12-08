import { describe, it, expect } from "vitest";
import { parseResumeBase64 } from "../../../src/core/content/resumeData";

describe("resumeData", () => {
  it("parses raw base64 string into Uint8Array bytes", () => {
    // 'Hello World' in base64 is 'SGVsbG8gV29ybGQ='
    const base64 = "SGVsbG8gV29ybGQ=";
    const result = parseResumeBase64(base64);

    expect(result.byteLength).toBe(11);
    expect(result.mimeType).toBe("application/pdf"); // Default fallback
    const text = Buffer.from(result.byteArray).toString("utf-8");
    expect(text).toBe("Hello World");
  });

  it("strips data URL prefix and detects custom MIME type", () => {
    const dataUrl = "data:application/pdf;base64,SGVsbG8=";
    const result = parseResumeBase64(dataUrl);

    expect(result.byteLength).toBe(5);
    expect(result.mimeType).toBe("application/pdf");
    const text = Buffer.from(result.byteArray).toString("utf-8");
    expect(text).toBe("Hello");
  });

  it("throws on empty or non-string input", () => {
    expect(() => parseResumeBase64("")).toThrow(/Invalid base64 resume input/);
    // @ts-expect-error test invalid type
    expect(() => parseResumeBase64(null)).toThrow(/Invalid base64 resume input/);
  });
});
