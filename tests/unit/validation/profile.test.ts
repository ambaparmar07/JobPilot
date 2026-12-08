import { describe, it, expect } from "vitest";
import {
  validateCandidateProfile,
  isCandidateProfile,
  migrateProfile,
} from "../../../src/core/validation/profile.js";
import type { CandidateProfile } from "../../../src/core/types/profile.js";

describe("CandidateProfile Runtime Validation", () => {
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
      { key: "reason to join", value: "Excited to build high impact products" },
      { key: "notice period", value: "Immediate" },
    ],
  };

  it("validates a complete valid profile", () => {
    const result = validateCandidateProfile(sampleProfile);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.firstName).toBe("Kaval");
      expect(result.data.lastName).toBe("Rathod");
      expect(result.data.email).toBe("kaval.rathod.777@gmail.com");
      expect(result.data.customFields).toHaveLength(2);
    }
    expect(isCandidateProfile(sampleProfile)).toBe(true);
  });

  it("validates a minimal valid profile (empty object)", () => {
    const result = validateCandidateProfile({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({});
    }
    expect(isCandidateProfile({})).toBe(true);
  });

  it("rejects non-object inputs (null, undefined, strings, numbers, arrays)", () => {
    expect(validateCandidateProfile(null).success).toBe(false);
    expect(validateCandidateProfile(undefined).success).toBe(false);
    expect(validateCandidateProfile("profile string").success).toBe(false);
    expect(validateCandidateProfile(12345).success).toBe(false);
    expect(validateCandidateProfile(["not", "an", "object"]).success).toBe(false);
  });

  it("rejects wrong primitive types for known string fields", () => {
    // Number instead of string
    const res1 = validateCandidateProfile({ firstName: 123 });
    expect(res1.success).toBe(false);
    if (!res1.success) {
      expect(res1.errors[0]).toContain("firstName must be a string");
    }

    // Array instead of string
    const res2 = validateCandidateProfile({ skills: ["React", "TypeScript"] });
    expect(res2.success).toBe(false);
    if (!res2.success) {
      expect(res2.errors[0]).toContain("skills must be a string");
    }

    // Object instead of string
    const res3 = validateCandidateProfile({ email: { address: "test@example.com" } });
    expect(res3.success).toBe(false);
  });

  it("rejects customFields if it is not an array", () => {
    const res = validateCandidateProfile({ customFields: "not-an-array" });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors[0]).toContain("customFields must be an array");
    }
  });

  it("rejects customFields if any element is malformed", () => {
    const res = validateCandidateProfile({
      customFields: [
        { key: "valid question", value: "valid answer" },
        { key: "", value: "missing key" }, // invalid: empty key
      ],
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors[0]).toContain("customFields[1] is invalid");
    }
  });

  it("preserves optional fields missing as undefined", () => {
    const partial = { firstName: "Alice" };
    const res = validateCandidateProfile(partial);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.firstName).toBe("Alice");
      expect(res.data.lastName).toBeUndefined();
      expect(res.data.email).toBeUndefined();
    }
  });

  it("preserves backward-compatible extra arbitrary properties if serializable", () => {
    const legacyProfile = {
      firstName: "Bob",
      legacySystemId: "sys-999",
      internalScore: 42,
      tags: ["active", "fast-tracked"],
    };

    const res = validateCandidateProfile(legacyProfile);
    expect(res.success).toBe(true);
    if (res.success) {
      expect((res.data as Record<string, unknown>).legacySystemId).toBe("sys-999");
      expect((res.data as Record<string, unknown>).internalScore).toBe(42);
      expect((res.data as Record<string, unknown>).tags).toEqual(["active", "fast-tracked"]);
    }
  });

  it("rejects extra arbitrary properties containing functions or symbols", () => {
    const maliciousProfile = {
      firstName: "Bob",
      executeCode: () => alert("danger"),
    };

    const res = validateCandidateProfile(maliciousProfile);
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors[0]).toContain("non-serializable value");
    }
  });

  it("validates and migrates multiple education records with full fields", () => {
    const profileWithEdu = {
      firstName: "Amba",
      educationEntries: [
        {
          institution: "Parul University",
          degree: "B.Tech",
          fieldOfStudy: "Computer Science",
          startMonth: "Aug",
          startYear: "2022",
          endMonth: "May",
          endYear: "2026",
          isCurrent: true,
          graduationYear: "2026",
          gpa: "8.52",
          coursework: "Algorithms, AI",
        },
        {
          institution: "ABC Junior College",
          degree: "Higher Secondary",
          graduationYear: "2022",
        },
      ],
    };

    const res = validateCandidateProfile(profileWithEdu);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.educationEntries).toHaveLength(2);
      expect(res.data.educationEntries![0].isCurrent).toBe(true);
      expect(res.data.educationEntries![0].startMonth).toBe("Aug");
      expect(res.data.educationEntries![0].coursework).toBe("Algorithms, AI");
      expect(res.data.educationEntries![1].gpa).toBeUndefined();

      const migrated = migrateProfile(res.data);
      expect(migrated.university).toBe("Parul University");
      expect(migrated.degree).toBe("B.Tech");
      expect(migrated.major).toBe("Computer Science");
      expect(migrated.educationGpa).toBe("8.52");
    }
  });
});
