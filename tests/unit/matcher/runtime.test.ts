import { describe, it, expect, beforeEach } from "vitest";
import {
  FormMatcher,
  FIELD_RULES,
  type LegacyElementLike,
} from "../../../src/extension/matcher.js";
import type { CandidateProfile } from "../../../src/core/types/profile.js";

describe("TypeScript Matcher Runtime Entrypoint (src/extension/matcher.ts)", () => {
  const sampleProfile: CandidateProfile = {
    firstName: "Kaval",
    lastName: "Rathod",
    fullName: "Kaval Rathod",
    email: "kaval.rathod.777@gmail.com",
    phone: "+91 7984219838",
    city: "Ahmedabad",
    currentCompany: "Elite Evince Technologies",
    experienceYears: "2",
    skills: "React Native, TypeScript, Python",
    customFields: [
      { key: "reason to join", value: "Excited about high-impact products" },
      { key: "notice period duration", value: "1 month" },
    ],
  };

  beforeEach(() => {
    // Ensure global window/globalThis is set
    const scope = (typeof window !== "undefined" ? window : globalThis) as unknown as Window;
    expect(scope.FormMatcher).toBeDefined();
    expect(scope.FIELD_RULES).toBeDefined();
  });

  describe("Global API Exposure", () => {
    it("exposes FormMatcher on globalThis/window", () => {
      const scope = (typeof window !== "undefined" ? window : globalThis) as unknown as Window;
      expect(scope.FormMatcher).toBe(FormMatcher);
      expect(typeof FormMatcher.getElementContext).toBe("function");
      expect(typeof FormMatcher.matchElement).toBe("function");
      expect(typeof FormMatcher.matchContext).toBe("function");
    });

    it("exposes FIELD_RULES on globalThis/window with expected rules", () => {
      const scope = (typeof window !== "undefined" ? window : globalThis) as unknown as Window;
      expect(scope.FIELD_RULES).toBe(FIELD_RULES);
      expect(Array.isArray(FIELD_RULES)).toBe(true);
      expect(FIELD_RULES.length).toBeGreaterThanOrEqual(30);

      const emailRule = FIELD_RULES.find((r) => r.key === "email");
      expect(emailRule).toBeDefined();
      expect(emailRule?.priority).toBe(100);

      const phoneRule = FIELD_RULES.find((r) => r.key === "phone");
      expect(phoneRule).toBeDefined();
      expect(phoneRule?.priority).toBe(96);
    });
  });

  describe("FormMatcher.getElementContext", () => {
    it("extracts and normalizes context from element labels and attributes", () => {
      const el: LegacyElementLike = {
        id: "applicant_email",
        name: "email",
        placeholder: "name@example.com",
        labels: [{ innerText: "✱ Email Address * :" }],
        getAttribute: (attr: string) => {
          if (attr === "aria-label") return "Primary Email";
          return null;
        },
      };

      const context = FormMatcher.getElementContext(el);
      expect(context).toContain("email address");
      expect(context).toContain("applicant_email");
      expect(context).toContain("primary email");
      expect(context).not.toContain("✱");
      expect(context).not.toContain("*");
    });

    it("extracts context from preceding sibling elements and container wrappers", () => {
      const el: LegacyElementLike = {
        name: "mobile",
        previousElementSibling: {
          innerText: "Phone Number / Mobile:",
        },
        parentElement: {
          innerText: "Your Contact Information Enter phone 12345",
          querySelectorAll: () => [],
        },
        value: "12345",
        placeholder: "Enter phone",
      };

      const context = FormMatcher.getElementContext(el);
      expect(context).toContain("phone number / mobile");
      expect(context).toContain("your contact information");
      expect(context).not.toContain("12345");
    });
  });

  describe("FormMatcher.matchElement", () => {
    it("matches email input element to profile email with legacy shape", () => {
      const el: LegacyElementLike = {
        id: "user_email",
        labels: [{ innerText: "Email Address" }],
      };

      const match = FormMatcher.matchElement(el, sampleProfile);
      expect(match).not.toBeNull();
      expect(match).toEqual({
        key: "email",
        value: "kaval.rathod.777@gmail.com",
        rule: expect.objectContaining({ key: "email", priority: 100 }),
      });
    });

    it("matches phone input element to profile phone with legacy shape", () => {
      const el: LegacyElementLike = {
        name: "mobile_phone",
        labels: [{ innerText: "Mobile Number" }],
      };

      const match = FormMatcher.matchElement(el, sampleProfile);
      expect(match).not.toBeNull();
      expect(match?.key).toBe("phone");
      expect(match?.value).toBe("+91 7984219838");
    });

    it("prioritizes custom fields over standard rules", () => {
      const el: LegacyElementLike = {
        id: "q_reason_join",
        labels: [{ innerText: "Tell us your reason to join our team" }],
      };

      const match = FormMatcher.matchElement(el, sampleProfile);
      expect(match).not.toBeNull();
      expect(match?.isCustom).toBe(true);
      expect(match?.key).toBe("reason to join");
      expect(match?.value).toBe("Excited about high-impact products");
    });

    it("respects negative rules (e.g. committee phone does not match phone)", () => {
      const el: LegacyElementLike = {
        name: "committee_phone",
        labels: [{ innerText: "Committee Phone Number" }],
      };

      const match = FormMatcher.matchElement(el, sampleProfile);
      expect(match?.key).not.toBe("phone");
    });

    it("returns null for unknown or non-matching fields", () => {
      const el: LegacyElementLike = {
        id: "completely_random_field_9999",
        name: "unknown_foo_bar",
      };

      const match = FormMatcher.matchElement(el, sampleProfile);
      expect(match).toBeNull();
    });

    it("preserves empty string for middleName when profile has empty middleName", () => {
      const el: LegacyElementLike = {
        id: "middle_name",
        labels: [{ innerText: "Middle Name" }],
      };

      const match = FormMatcher.matchElement(el, sampleProfile);
      expect(match).not.toBeNull();
      expect(match?.key).toBe("middleName");
      expect(match?.value).toBe("");
    });
  });

  describe("FormMatcher.matchContext", () => {
    it("matches raw string context directly returning legacy shape", () => {
      const match = FormMatcher.matchContext("current company employer", sampleProfile);
      expect(match).not.toBeNull();
      expect(match?.key).toBe("currentCompany");
      expect(match?.value).toBe("Elite Evince Technologies");
    });

    it("returns null when raw context string matches nothing", () => {
      const match = FormMatcher.matchContext("xyz_random_context_123", sampleProfile);
      expect(match).toBeNull();
    });
  });

  describe("Content Script (content.js) Compatibility Contract", () => {
    it("provides the exact contract required by scripts/content.js", () => {
      // In scripts/content.js:
      // const match = window.FormMatcher ? window.FormMatcher.matchElement(el, profile) : null;
      // if (!match || !match.value) return;
      const el: LegacyElementLike = {
        id: "first_name",
        labels: [{ innerText: "First Name *" }],
      };

      const scope = (typeof window !== "undefined" ? window : globalThis) as unknown as Window;
      const match = scope.FormMatcher ? scope.FormMatcher.matchElement(el, sampleProfile) : null;

      expect(match).not.toBeNull();
      expect(match?.key).toBe("firstName");
      expect(match?.value).toBe("Kaval");
    });
  });
});
