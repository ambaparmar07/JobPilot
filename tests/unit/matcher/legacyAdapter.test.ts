import { describe, it, expect } from "vitest";
import {
  getElementContext,
  toLegacyMatchResult,
  fromLegacyMatchResult,
  matchElement,
  matchLegacyContext,
  LegacyFormMatcher,
  LegacyElementLike,
} from "../../../src/core/matcher/legacyAdapter";
import { CandidateProfile } from "../../../src/core/types/profile";
import { MatchResult, FieldRule } from "../../../src/core/matcher/types";

describe("Legacy FormMatcher Compatibility Adapter", () => {
  const sampleProfile: CandidateProfile = {
    firstName: "Kaval",
    lastName: "Rathod",
    fullName: "Kaval Rathod",
    email: "kaval.rathod.777@gmail.com",
    phone: "+91 7984219838",
    city: "Ahmedabad",
    currentLocation: "Ahmedabad, India",
    currentCompany: "Elite Evince Technologies",
    experienceYears: "2",
    skills: "React Native, TypeScript, Python",
    customFields: [
      { key: "why do you want to leave", value: "Looking for larger scope and new challenges" },
      { key: "Notice Period Duration", value: "30 days" },
    ],
  };

  describe("getElementContext", () => {
    it("extracts text from native el.labels", () => {
      const el: LegacyElementLike = {
        labels: [{ innerText: "  Email Address *  " }],
      };
      expect(getElementContext(el)).toBe("email address");
    });

    it("extracts attributes: id, name, placeholder, autocomplete, aria-label", () => {
      const el: LegacyElementLike = {
        id: "user_email",
        name: "contact_email",
        placeholder: "name@example.com",
        autocomplete: "email",
        getAttribute: (attr: string) => {
          if (attr === "aria-label") return "Your Primary Email";
          if (attr === "data-automation-id") return "email-field";
          if (attr === "data-testid") return "qa-email-input";
          return null;
        },
      };
      const context = getElementContext(el);
      expect(context).toContain("user_email");
      expect(context).toContain("contact_email");
      expect(context).toContain("name@example.com");
      expect(context).toContain("email");
      expect(context).toContain("your primary email");
      expect(context).toContain("email-field");
      expect(context).toContain("qa-email-input");
    });

    it("extracts text from closest parent <label>", () => {
      const el: LegacyElementLike = {
        id: "first_name",
        closest: (selector: string) => {
          if (selector === "label") {
            return { innerText: "First Name ✱:" };
          }
          return null;
        },
      };
      expect(getElementContext(el)).toBe("first_name first name");
    });

    it("extracts text from direct preceding sibling elements", () => {
      const el: LegacyElementLike = {
        name: "mobile",
        previousElementSibling: {
          innerText: "Phone Number / Mobile:",
        },
      };
      expect(getElementContext(el)).toBe("mobile phone number / mobile");
    });

    it("extracts question text from parent container while stripping input value and placeholder", () => {
      const el: LegacyElementLike = {
        id: "exp_field",
        value: "5 years",
        placeholder: "Enter years",
        parentElement: {
          innerText: "Total Years of Experience Enter years 5 years",
          querySelectorAll: () => [],
        },
      };
      const context = getElementContext(el);
      expect(context).toContain("total years of experience");
      expect(context).not.toContain("5 years");
    });

    it("normalizes asterisks, bullets, colons, and multiple spaces", () => {
      const el: LegacyElementLike = {
        labels: [{ innerText: "✱ Full Name • (Required) : " }],
      };
      expect(getElementContext(el)).toBe("full name (required)");
    });
  });

  describe("toLegacyMatchResult", () => {
    it("returns null when matched is false", () => {
      const result: MatchResult = {
        matched: false,
        profileKey: null,
        value: null,
        score: 0,
      };
      expect(toLegacyMatchResult(result)).toBeNull();
    });

    it("returns null when profileKey is null or value is null", () => {
      const res1: MatchResult = {
        matched: true,
        profileKey: null,
        value: "some value",
      };
      expect(toLegacyMatchResult(res1)).toBeNull();

      const res2: MatchResult = {
        matched: true,
        profileKey: "email",
        value: null,
      };
      expect(toLegacyMatchResult(res2)).toBeNull();
    });

    it("converts a standard rule match to { key, value, rule }", () => {
      const dummyRule: FieldRule = {
        key: "email",
        patterns: [/email/i],
        priority: 100,
      };
      const result: MatchResult = {
        matched: true,
        profileKey: "email",
        value: "kaval.rathod.777@gmail.com",
        rule: dummyRule,
        score: 100,
      };

      const legacy = toLegacyMatchResult(result);
      expect(legacy).toEqual({
        key: "email",
        value: "kaval.rathod.777@gmail.com",
        rule: dummyRule,
      });
    });

    it("converts a custom field match to { key, value, isCustom: true }", () => {
      const result: MatchResult = {
        matched: true,
        profileKey: "why do you want to leave",
        value: "Looking for larger scope and new challenges",
        isCustom: true,
        score: 100,
      };

      const legacy = toLegacyMatchResult(result);
      expect(legacy).toEqual({
        key: "why do you want to leave",
        value: "Looking for larger scope and new challenges",
        isCustom: true,
      });
    });

    it("preserves empty string for middleName match", () => {
      const dummyRule: FieldRule = {
        key: "middleName",
        patterns: [/middle[-_ ]?name/i],
        priority: 94,
      };
      const result: MatchResult = {
        matched: true,
        profileKey: "middleName",
        value: "",
        rule: dummyRule,
        score: 94,
      };

      const legacy = toLegacyMatchResult(result);
      expect(legacy).toEqual({
        key: "middleName",
        value: "",
        rule: dummyRule,
      });
    });
  });

  describe("fromLegacyMatchResult", () => {
    it("converts null legacy match to non-matched MatchResult", () => {
      const result = fromLegacyMatchResult(null);
      expect(result.matched).toBe(false);
      expect(result.profileKey).toBeNull();
      expect(result.value).toBeNull();
      expect(result.score).toBe(0);
    });

    it("converts legacy rule match to MatchResult", () => {
      const dummyRule: FieldRule = {
        key: "firstName",
        patterns: [/first[-_ ]?name/i],
        priority: 92,
      };
      const legacy = {
        key: "firstName",
        value: "Kaval",
        rule: dummyRule,
      };

      const result = fromLegacyMatchResult(legacy);
      expect(result.matched).toBe(true);
      expect(result.profileKey).toBe("firstName");
      expect(result.value).toBe("Kaval");
      expect(result.rule).toBe(dummyRule);
      expect(result.score).toBe(92);
    });

    it("converts legacy custom field match to MatchResult", () => {
      const legacy = {
        key: "Notice Period Duration",
        value: "30 days",
        isCustom: true,
      };

      const result = fromLegacyMatchResult(legacy);
      expect(result.matched).toBe(true);
      expect(result.profileKey).toBe("Notice Period Duration");
      expect(result.value).toBe("30 days");
      expect(result.isCustom).toBe(true);
      expect(result.score).toBe(100);
    });
  });

  describe("matchElement", () => {
    it("matches an email input element to the profile", () => {
      const el: LegacyElementLike = {
        id: "applicant_email",
        labels: [{ innerText: "Email Address *" }],
      };
      const match = matchElement(el, sampleProfile);
      expect(match).not.toBeNull();
      expect(match?.key).toBe("email");
      expect(match?.value).toBe("kaval.rathod.777@gmail.com");
      expect(match?.rule?.priority).toBe(100);
    });

    it("matches a phone input element to the profile", () => {
      const el: LegacyElementLike = {
        name: "mobile_phone",
        labels: [{ innerText: "Mobile / Cell Number" }],
      };
      const match = matchElement(el, sampleProfile);
      expect(match).not.toBeNull();
      expect(match?.key).toBe("phone");
      expect(match?.value).toBe("+91 7984219838");
    });

    it("respects negative patterns (e.g. committee phone)", () => {
      const el: LegacyElementLike = {
        name: "committee_phone",
        labels: [{ innerText: "Committee Phone Contact" }],
      };
      const match = matchElement(el, sampleProfile);
      // 'committee' triggers negativePattern for phone rule
      expect(match?.key).not.toBe("phone");
    });

    it("prioritizes custom fields over standard rules", () => {
      const el: LegacyElementLike = {
        id: "custom_q1",
        labels: [{ innerText: "Please explain why do you want to leave?" }],
      };
      const match = matchElement(el, sampleProfile);
      expect(match).not.toBeNull();
      expect(match?.isCustom).toBe(true);
      expect(match?.key).toBe("why do you want to leave");
      expect(match?.value).toBe("Looking for larger scope and new challenges");
    });

    it("returns null for unrecognized or unrelated input fields", () => {
      const el: LegacyElementLike = {
        id: "random_nonce_xyz_12345",
        name: "foo_bar_baz",
      };
      const match = matchElement(el, sampleProfile);
      expect(match).toBeNull();
    });
  });

  describe("matchLegacyContext", () => {
    it("matches direct string context returning legacy shape", () => {
      const match = matchLegacyContext("first name given name", sampleProfile);
      expect(match).toEqual({
        key: "firstName",
        value: "Kaval",
        rule: expect.objectContaining({ key: "firstName", priority: 92 }),
      });
    });

    it("returns null for non-matching context string", () => {
      const match = matchLegacyContext("completely unknown field 123", sampleProfile);
      expect(match).toBeNull();
    });
  });

  describe("LegacyFormMatcher class API", () => {
    it("exposes getElementContext as a static method", () => {
      const el: LegacyElementLike = { id: "skills_input", name: "skills" };
      expect(LegacyFormMatcher.getElementContext(el)).toBe("skills_input skills");
    });

    it("exposes matchElement as a static method matching legacy scripts/matcher.js signature", () => {
      const el: LegacyElementLike = {
        id: "years_experience",
        labels: [{ innerText: "Years of Experience" }],
      };
      const match = LegacyFormMatcher.matchElement(el, sampleProfile);
      expect(match).not.toBeNull();
      expect(match?.key).toBe("experienceYears");
      expect(match?.value).toBe("2");
    });

    it("exposes matchContext as a static method", () => {
      const match = LegacyFormMatcher.matchContext("current location", sampleProfile);
      expect(match).not.toBeNull();
      expect(match?.key).toBe("currentLocation");
      expect(match?.value).toBe("Ahmedabad, India");
    });
  });

  describe("Content Script Compatibility Parity (content.js usage contract)", () => {
    it("fulfills scripts/content.js contract: match !== null and match.value", () => {
      const fieldsToTest = [
        {
          el: { id: "first_name", labels: [{ innerText: "First Name" }] },
          expectedKey: "firstName",
          expectedVal: "Kaval",
        },
        {
          el: { id: "last_name", labels: [{ innerText: "Last Name" }] },
          expectedKey: "lastName",
          expectedVal: "Rathod",
        },
        {
          el: { name: "applicant_email", labels: [{ innerText: "Email" }] },
          expectedKey: "email",
          expectedVal: "kaval.rathod.777@gmail.com",
        },
        {
          el: { id: "current_company", labels: [{ innerText: "Current Employer" }] },
          expectedKey: "currentCompany",
          expectedVal: "Elite Evince Technologies",
        },
        {
          el: { id: "key_skills", labels: [{ innerText: "Key Skills & Technologies" }] },
          expectedKey: "skills",
          expectedVal: "React Native, TypeScript, Python",
        },
      ];

      for (const { el, expectedKey, expectedVal } of fieldsToTest) {
        const match = LegacyFormMatcher.matchElement(el, sampleProfile);
        // content.js does: if (!match || !match.value) return;
        expect(match).not.toBeNull();
        expect(match?.key).toBe(expectedKey);
        expect(match?.value).toBe(expectedVal);
      }
    });

    it("matches radio button wrapped in .radio-group with parent question label", () => {
      const radioInput: LegacyElementLike = {
        tagName: "INPUT",
        type: "radio",
        name: "auth_work",
        value: "Yes",
      };
      const labelWrapper: LegacyElementLike = {
        tagName: "LABEL",
        innerText: "Yes",
        querySelectorAll: () => [radioInput],
      };
      radioInput.parentElement = labelWrapper;
      radioInput.closest = (tag: string) => (tag === "label" ? labelWrapper : null);

      const radioGroup: LegacyElementLike = {
        tagName: "DIV",
        className: "radio-group",
        classList: { contains: (cls: string) => cls === "radio-group" },
        matches: (sel: string) => sel.includes("radio"),
        innerText: "Yes No",
        querySelectorAll: () => [radioInput, { type: "radio", name: "auth_work", value: "No" }],
      };
      labelWrapper.parentElement = radioGroup;

      const questionGroup: LegacyElementLike = {
        tagName: "DIV",
        className: "group",
        innerText: "Are you legally authorized to work in this country? Yes No",
        querySelectorAll: () => [radioInput, { type: "radio", name: "auth_work", value: "No" }],
        querySelector: (sel: string) => {
          if (sel.includes("label")) {
            return {
              innerText: "Are you legally authorized to work in this country?",
              contains: () => false,
            };
          }
          return null;
        },
      };
      radioGroup.parentElement = questionGroup;

      const profileWithAuth = { ...sampleProfile, authorizedToWork: "Yes" };
      const match = LegacyFormMatcher.matchElement(radioInput, profileWithAuth);
      expect(match).not.toBeNull();
      expect(match?.key).toBe("authorizedToWork");
      expect(match?.value).toBe("Yes");
    });
  });
});
