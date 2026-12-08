import { describe, it, expect } from "vitest";
import { normalizeContext } from "../../../src/core/matcher/normalize";

describe("normalizeContext", () => {
  it("lowercases and trims text", () => {
    expect(normalizeContext(["  First Name  "])).toBe("first name");
  });

  it("strips asterisks (*, ✱), bullets (•), colons (:), and question marks (?)", () => {
    expect(normalizeContext(["First Name *", "Email Address ✱:", "Phone Number? •"])).toBe(
      "first name email address phone number"
    );
  });

  it("normalizes multiple spaces into a single space", () => {
    expect(normalizeContext(["  first    name  \n  label  "])).toBe("first name label");
  });

  it("ignores empty or whitespace-only strings", () => {
    expect(normalizeContext(["", "   ", "Last Name"])).toBe("last name");
  });
});
