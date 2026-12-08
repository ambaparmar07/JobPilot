import { describe, it, expect } from "vitest";
import {
  mergeCustomFields,
  buildCustomFieldsMap,
  normalizeContentProfile,
} from "../../../src/core/content/profileNormalization";
import { CustomQuestion } from "../../../src/core/types/question";
import { CandidateProfile } from "../../../src/core/types/profile";

describe("profileNormalization", () => {
  describe("mergeCustomFields", () => {
    it("merges saved and default custom fields with saved taking priority on case-insensitive match", () => {
      const saved: CustomQuestion[] = [
        { key: "Notice Period", value: "Immediate" },
        { key: "SALARY", value: "100k" },
      ];
      const defaults: CustomQuestion[] = [
        { key: "notice period", value: "30 days" },
        { key: "willing to relocate", value: "yes" },
      ];

      const merged = mergeCustomFields(saved, defaults);

      expect(merged).toHaveLength(3);
      expect(merged[0]).toEqual({ key: "Notice Period", value: "Immediate" });
      expect(merged[1]).toEqual({ key: "SALARY", value: "100k" });
      expect(merged[2]).toEqual({ key: "willing to relocate", value: "yes" });
    });

    it("handles empty or undefined inputs safely", () => {
      expect(mergeCustomFields([], [])).toEqual([]);
      expect(mergeCustomFields(undefined, undefined)).toEqual([]);
    });
  });

  describe("buildCustomFieldsMap", () => {
    it("creates lowercased key-value map", () => {
      const customs: CustomQuestion[] = [
        { key: "Notice Period ", value: "15 days" },
        { key: "DESIRED_ROLE", value: "Senior Engineer" },
      ];
      const map = buildCustomFieldsMap(customs);
      expect(map["notice period"]).toBe("15 days");
      expect(map["desired_role"]).toBe("Senior Engineer");
    });
  });

  describe("normalizeContentProfile", () => {
    const defaultProfile: Partial<CandidateProfile> = {
      firstName: "Kaval",
      lastName: "Rathod",
      middleName: "",
      email: "default@test.com",
      phone: "+91 9999999999",
      mobile: "+91 9999999999",
      experienceDetails: "5+ years full-stack development experience",
      previousCompany: "Tech Innovations Inc.",
      customFields: [{ key: "Notice", value: "30 days" }],
    };

    it("returns default profile when saved profile is null or undefined", () => {
      const normalized = normalizeContentProfile(null, defaultProfile);
      expect(normalized.firstName).toBe("Kaval");
      expect(normalized.experienceDetails).toBe("5+ years full-stack development experience");
      expect(normalized.previousCompany).toBe("Tech Innovations Inc.");
      expect(normalized.customFieldsMap["notice"]).toBe("30 days");
    });

    it("merges saved profile over default profile", () => {
      const saved: Partial<CandidateProfile> = {
        firstName: "Alex",
        email: "alex@test.com",
        customFields: [{ key: "notice", value: "Immediate" }],
      };
      const normalized = normalizeContentProfile(saved, defaultProfile);
      expect(normalized.firstName).toBe("Alex");
      expect(normalized.lastName).toBe("Rathod");
      expect(normalized.email).toBe("alex@test.com");
      expect(normalized.customFieldsMap["notice"]).toBe("Immediate");
    });

    it("falls back to defaultProfile for experienceDetails, previousCompany, middleName, and mobile", () => {
      const saved: Partial<CandidateProfile> = {
        firstName: "Jane",
        // experienceDetails, previousCompany, middleName, mobile omitted
      };
      const normalized = normalizeContentProfile(saved, defaultProfile);
      expect(normalized.experienceDetails).toBe("5+ years full-stack development experience");
      expect(normalized.previousCompany).toBe("Tech Innovations Inc.");
      expect(normalized.middleName).toBe("");
      expect(normalized.mobile).toBe("+91 9999999999");
    });

    it("falls back to phone if mobile is missing and defaultProfile has no mobile", () => {
      const saved: Partial<CandidateProfile> = {
        phone: "+1 555-1234",
      };
      const normalized = normalizeContentProfile(saved, {});
      expect(normalized.mobile).toBe("+1 555-1234");
    });
  });
});
