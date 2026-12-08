import { CandidateProfile } from "../types/profile";
import { FieldRule, MatchResult, FieldAttributes } from "./types";
import { normalizeContext } from "./normalize";

export const FIELD_RULES: FieldRule[] = [
  // 1. Email (Strict)
  {
    key: "email",
    patterns: [/e[-_ ]?mail/i, /user[-_ ]?email/i, /contact[-_ ]?email/i],
    negativePatterns: [/\bphone\b/i, /\bmobile\b/i, /\bcell\b/i],
    attributes: { type: "email" },
    priority: 100,
  },

  // 2. Phone
  {
    key: "phone",
    patterns: [
      /\bphone\b/i,
      /\bmobile\b/i,
      /\bcell\b/i,
      /\btel\b/i,
      /contact[-_ ]?num/i,
      /whatsapp/i,
    ],
    negativePatterns: [
      /country[-_ ]?code/i,
      /dial[-_ ]?code/i,
      /\bext\b/i,
      /committee/i,
      /club/i,
      /\bleadership\b/i,
      /\bteam[-_ ]?lead\b/i,
      /member/i,
      /intern[-_ ]?id/i,
      /\bstudent[-_ ]?id\b/i,
      /\bemployee[-_ ]?id\b/i,
      /\bnational[-_ ]?id\b/i,
    ],
    priority: 96,
  },

  {
    key: "phoneCountryCode",
    patterns: [/country[-_ ]?code/i, /dial[-_ ]?code/i, /phone[-_ ]?prefix/i],
    priority: 90,
  },

  // 3. Date of Birth
  {
    key: "dob",
    patterns: [/date[-_ ]?of[-_ ]?birth/i, /\bdob\b/i, /birth[-_ ]?date/i],
    priority: 90,
  },

  // 4. Names
  {
    key: "firstName",
    patterns: [/first[-_ ]?name/i, /given[-_ ]?name/i, /forename/i, /\bfname\b/i],
    negativePatterns: [
      /last/i,
      /full/i,
      /middle/i,
      /skills?/i,
      /experience/i,
      /salary/i,
      /company/i,
    ],
    priority: 92,
  },
  {
    key: "middleName",
    patterns: [/middle[-_ ]?name/i, /\bmname\b/i, /second[-_ ]?name/i],
    negativePatterns: [/first/i, /last/i, /full/i],
    priority: 94,
  },
  {
    key: "lastName",
    patterns: [/last[-_ ]?name/i, /surname/i, /family[-_ ]?name/i, /\blname\b/i],
    negativePatterns: [/full/i, /middle/i, /skills?/i, /experience/i, /salary/i, /company/i],
    priority: 92,
  },
  {
    key: "fullName",
    patterns: [
      /full[-_ ]?name/i,
      /^name$/i,
      /\byour[-_ ]?name\b/i,
      /\bapplicant[-_ ]?name\b/i,
      /\bcandidate[-_ ]?name\b/i,
      /\bname\b/i,
    ],
    negativePatterns: [
      /first/i,
      /last/i,
      /middle/i,
      /company/i,
      /employer/i,
      /school/i,
      /user/i,
      /organization/i,
      /skills?/i,
      /technolog/i,
      /experience/i,
      /salary/i,
      /phone/i,
      /mobile/i,
      /email/i,
      /location/i,
      /qualification/i,
      /date/i,
      /dob/i,
      /degree/i,
      /college/i,
      /university/i,
    ],
    priority: 85,
  },

  // 5. Links
  {
    key: "linkedin",
    patterns: [/linkedin/i, /linked[-_ ]?in/i, /professional[-_ ]?profile[-_ ]?url/i],
    negativePatterns: [
      /github/i,
      /git[-_ ]?repo/i,
      /twitter/i,
      /portfolio/i,
      /behance/i,
      /dribbble/i,
      /salary/i,
    ],
    priority: 97,
  },
  {
    key: "github",
    patterns: [/github/i, /git[-_ ]?repo/i],
    priority: 97,
  },
  {
    key: "portfolio",
    patterns: [
      /portfolio/i,
      /personal[-_ ]?website/i,
      /website.*blog.*portfolio/i,
      /website/i,
      /web[-_ ]?page/i,
      /blog/i,
    ],
    negativePatterns: [/linkedin/i, /linked[-_ ]?in/i, /github/i, /twitter/i, /salary/i],
    priority: 94,
  },

  // 6. Qualifications & Education
  {
    key: "highestQualification",
    patterns: [/highest[-_ ]?qualification/i, /highest[-_ ]?degree/i, /highest[-_ ]?education/i],
    priority: 92,
  },
  {
    key: "highestDegree",
    patterns: [/highest[-_ ]?qualification/i, /highest[-_ ]?degree/i, /highest[-_ ]?education/i],
    priority: 91,
  },
  {
    key: "completionYear",
    patterns: [
      /year[-_ ]?of[-_ ]?completion/i,
      /completion[-_ ]?year/i,
      /expected[-_ ]?year/i,
      /passing[-_ ]?year/i,
      /graduation[-_ ]?year/i,
    ],
    priority: 92,
  },
  {
    key: "major",
    patterns: [
      /\bmajor\b/i,
      /field[-_ ]?of[-_ ]?study/i,
      /\bdepartment\b/i,
      /\bspeciali[zs]ation\b/i,
      /\bbranch\b/i,
      /\bstream\b/i,
      /\bdiscipline\b/i,
    ],
    negativePatterns: [/degree/i, /university/i, /college/i, /school/i, /year/i, /gpa/i],
    priority: 85,
  },
  {
    key: "degree",
    patterns: [/degree/i, /qualification/i, /education[-_ ]?level/i],
    negativePatterns: [
      /highest/i,
      /year/i,
      /completion/i,
      /coursework/i,
      /school/i,
      /university/i,
      /college/i,
      /institution/i,
    ],
    priority: 80,
  },
  {
    key: "university",
    patterns: [/university/i, /college/i, /school/i, /institution/i, /alma[-_ ]?mater/i],
    negativePatterns: [/year/i, /degree/i, /major/i],
    priority: 80,
  },

  // 7. Experience & Organisation
  {
    key: "totalExperience",
    patterns: [
      /total[-_ ]?experience/i,
      /overall[-_ ]?experience/i,
      /total[-_ ]?work[-_ ]?experience/i,
    ],
    negativePatterns: [/committee/i, /club/i, /lead/i, /student/i],
    priority: 90,
  },
  {
    key: "relevantExperience",
    patterns: [
      /relevant[-_ ]?experience/i,
      /experience.*in.*relevant/i,
      /relevant[-_ ]?work[-_ ]?experience/i,
    ],
    priority: 89,
  },
  {
    key: "experienceMonths",
    patterns: [/additional[-_ ]?months/i, /experience.*months/i, /remaining[-_ ]?months/i],
    priority: 88,
  },
  {
    key: "experienceYears",
    patterns: [
      /select[-_ ]?years[-_ ]?of[-_ ]?experience/i,
      /years[-_ ]?of[-_ ]?experience/i,
      /^experience/i,
    ],
    negativePatterns: [/committee/i, /club/i, /lead/i, /student/i, /months/i],
    priority: 87,
  },
  {
    key: "organisationType",
    patterns: [/type[-_ ]?of[-_ ]?organi[sz]ation/i, /prior[-_ ]?experience.*organi[sz]ation/i],
    priority: 85,
  },

  // 8. Screener & Custom Questions
  {
    key: "internshipType",
    patterns: [/full[-_ ]?time.*part[-_ ]?time.*flexi/i, /full[-_ ]?time.*or.*part[-_ ]?time/i],
    priority: 95,
  },
  {
    key: "commitmentMonths",
    patterns: [/commitment[-_ ]?in[-_ ]?number[-_ ]?of[-_ ]?months/i, /commitment.*months/i],
    priority: 95,
  },
  {
    key: "unpaidStipendWilling",
    patterns: [/without[-_ ]?stipend/i, /stipend.*initial/i],
    priority: 95,
  },
  {
    key: "hasOwnDevice",
    patterns: [/own[-_ ]?device/i, /laptop.*desktop.*stable[-_ ]?internet/i],
    priority: 95,
  },
  {
    key: "startDate",
    patterns: [/when[-_ ]?can[-_ ]?you[-_ ]?start/i, /earliest[-_ ]?start[-_ ]?date/i],
    priority: 95,
  },
  {
    key: "entrepreneurshipInterest",
    patterns: [/interest[-_ ]?in[-_ ]?entrepreneurship/i, /entrepreneurship.*career/i],
    priority: 95,
  },
  {
    key: "globalProfessionalInterest",
    patterns: [
      /interest[-_ ]?in[-_ ]?becoming[-_ ]?a[-_ ]?global[-_ ]?professional/i,
      /global[-_ ]?professional/i,
    ],
    priority: 95,
  },

  // 9. Location & Company Details
  {
    key: "currentCompany",
    patterns: [
      /current[-_ ]?company/i,
      /current[-_ ]?employer/i,
      /previous[-_ ]?company/i,
      /previous[-_ ]?employer/i,
      /past[-_ ]?company/i,
      /last[-_ ]?company/i,
      /recent[-_ ]?company/i,
      /present[-_ ]?company/i,
      /employer[-_ ]?name/i,
      /company[-_ ]?name/i,
      /^company$/i,
    ],
    negativePatterns: [/title/i, /role/i, /skills/i, /experience.*detail/i],
    priority: 88,
  },
  {
    key: "experienceDetails",
    patterns: [
      /experience[-_ ]?details/i,
      /about[-_ ]?(your[-_ ]?)?work[-_ ]?experience/i,
      /describe[-_ ]?(your[-_ ]?)?work[-_ ]?experience/i,
      /work[-_ ]?experience[-_ ]?details/i,
      /roles?[-_ ]?(and|&)?[-_ ]?responsibilit/i,
      /project[-_ ]?details/i,
      /responsibilities/i,
    ],
    negativePatterns: [
      /years/i,
      /total/i,
      /company/i,
      /employer/i,
      /salary/i,
      /type/i,
      /location/i,
      /city/i,
      /title/i,
      /designation/i,
      /date/i,
      /joining/i,
      /relieving/i,
      /start/i,
      /end/i,
      /do[-_ ]?you[-_ ]?have[-_ ]?prior/i,
      /prior[-_ ]?work[-_ ]?experience/i,
    ],
    priority: 93,
  },
  {
    key: "postalCode",
    patterns: [/postal[-_ ]?code/i, /zip[-_ ]?code/i, /\bzip\b/i, /pin[-_ ]?code/i, /postcode/i],
    negativePatterns: [/email/i, /phone/i, /country[-_ ]?code/i],
    priority: 88,
  },
  {
    key: "city",
    patterns: [/\bcity\b/i, /current[-_ ]?city/i, /location[-_ ]?city/i, /\btown\b/i],
    negativePatterns: [
      /country/i,
      /state/i,
      /postal/i,
      /zip/i,
      /street/i,
      /education/i,
      /university/i,
      /college/i,
    ],
    priority: 86,
  },
  {
    key: "state",
    patterns: [/\bstate\b/i, /\bprovince\b/i, /\bregion\b/i],
    negativePatterns: [/country/i, /city/i, /postal/i, /zip/i, /street/i, /united[-_ ]?states/i],
    priority: 86,
  },
  {
    key: "country",
    patterns: [/\bcountry\b/i, /\bnation\b/i, /\bnationality\b/i],
    negativePatterns: [
      /authoriz/i,
      /eligible/i,
      /sponsor/i,
      /visa/i,
      /right[-_ ]?to/i,
      /country[-_ ]?code/i,
      /dial[-_ ]?code/i,
    ],
    priority: 86,
  },
  {
    key: "street",
    patterns: [
      /\bstreet\b/i,
      /address[-_ ]?line[-_ ]?1/i,
      /street[-_ ]?address/i,
      /mailing[-_ ]?address/i,
      /residential[-_ ]?address/i,
      /\baddress\b/i,
    ],
    negativePatterns: [
      /email/i,
      /url/i,
      /web/i,
      /ip[-_ ]?address/i,
      /city/i,
      /state/i,
      /country/i,
      /postal/i,
      /zip/i,
      /current[-_ ]?location/i,
    ],
    priority: 85,
  },
  {
    key: "currentLocation",
    patterns: [
      /current[-_ ]?location/i,
      /present[-_ ]?location/i,
      /candidate[-_ ]?location/i,
      /\blocation\b/i,
      /where[-_ ]?are[-_ ]?you[-_ ]?located/i,
    ],
    negativePatterns: [
      /\bcity\b/i,
      /\bcountry\b/i,
      /\bstate\b/i,
      /\bprovince\b/i,
      /\bpostal\b/i,
      /\bzip\b/i,
      /\bstreet\b/i,
      /address[-_ ]?line/i,
    ],
    priority: 84,
  },
  {
    key: "currentAddress",
    patterns: [
      /full[-_ ]?address/i,
      /current[-_ ]?address/i,
      /permanent[-_ ]?address/i,
      /residence/i,
    ],
    negativePatterns: [
      /email/i,
      /url/i,
      /city/i,
      /state/i,
      /country/i,
      /postal/i,
      /zip/i,
      /current[-_ ]?location/i,
    ],
    priority: 75,
  },
  {
    key: "currentTitle",
    patterns: [/current[-_ ]?title/i, /job[-_ ]?title/i, /designation/i, /role/i, /position/i],
    negativePatterns: [/company/i, /organisation/i],
    priority: 75,
  },
  {
    key: "skills",
    patterns: [
      /\bskills?\b/i,
      /technologies/i,
      /tech[-_ ]?stack/i,
      /competencies/i,
      /key[-_ ]?skills/i,
    ],
    negativePatterns: [/first[-_ ]?name/i, /last[-_ ]?name/i],
    priority: 95,
  },
  {
    key: "authorizedToWork",
    patterns: [
      /authorized/i,
      /legally[-_ ]?eligible/i,
      /work[-_ ]?auth/i,
      /auth[-_ ]?work/i,
      /\bauth.*work\b/i,
      /\bwork.*auth\b/i,
      /legally[-_ ]?authorized/i,
      /authorized[-_ ]?to[-_ ]?work/i,
      /authorization/i,
      /right[-_ ]?to[-_ ]?work/i,
    ],
    negativePatterns: [/sponsor/i, /visa/i],
    priority: 85,
  },
  {
    key: "requireSponsorship",
    patterns: [/sponsorship/i, /\bvisa\b/i, /require[-_ ]?sponsor/i],
    priority: 85,
  },
  {
    key: "noticePeriod",
    patterns: [/notice[-_ ]?period/i],
    negativePatterns: [/months/i],
    priority: 75,
  },
  {
    key: "availabilityToStart",
    patterns: [
      /availability[-_ ]?to[-_ ]?start/i,
      /when[-_ ]?can[-_ ]?you[-_ ]?start/i,
      /earliest[-_ ]?start[-_ ]?date/i,
    ],
    priority: 88,
  },
  {
    key: "currentCtc",
    patterns: [
      /current[-_ ]?ctc/i,
      /current[-_ ]?annual[-_ ]?ctc/i,
      /present[-_ ]?ctc/i,
      /ctc.*current/i,
      /current.*package/i,
    ],
    negativePatterns: [/expected/i, /desired/i],
    priority: 91,
  },
  {
    key: "expectedCtc",
    patterns: [
      /expected[-_ ]?ctc/i,
      /expected[-_ ]?annual[-_ ]?ctc/i,
      /desired[-_ ]?ctc/i,
      /target[-_ ]?ctc/i,
      /ctc.*expected/i,
      /expected.*package/i,
    ],
    negativePatterns: [/current/i, /previous/i, /last[-_ ]?drawn/i],
    priority: 91,
  },
  {
    key: "salaryCurrency",
    patterns: [
      /salary[-_ ]?currency/i,
      /ctc[-_ ]?currency/i,
      /preferred[-_ ]?currency/i,
      /\bcurrency\b/i,
    ],
    priority: 85,
  },
  {
    key: "salaryPeriod",
    patterns: [
      /salary[-_ ]?period/i,
      /pay[-_ ]?frequency/i,
      /salary[-_ ]?frequency/i,
      /payment[-_ ]?period/i,
      /pay[-_ ]?period/i,
    ],
    priority: 85,
  },
  {
    key: "currentSalary",
    patterns: [
      /current.*salary/i,
      /current.*compensation/i,
      /last[-_ ]?drawn.*salary/i,
      /last[-_ ]?drawn.*monthly/i,
      /monthly.*in[-_ ]?hand.*salary/i,
      /in[-_ ]?hand.*salary/i,
      /previous[-_ ]?salary/i,
      /present[-_ ]?salary/i,
    ],
    negativePatterns: [/expected/i, /desired/i, /usd/i],
    priority: 89,
  },
  {
    key: "expectedSalary",
    patterns: [
      /expected.*salary/i,
      /expected.*compensation/i,
      /expected.*pay/i,
      /expected.*remuneration/i,
      /expected.*package/i,
      /desired.*salary/i,
      /desired.*compensation/i,
      /target.*salary/i,
      /salary[-_ ]?expectation/i,
    ],
    negativePatterns: [/current/i, /previous/i, /last[-_ ]?drawn/i, /usd/i],
    priority: 89,
  },
  {
    key: "currentSalaryUSD",
    patterns: [/current.*salary.*usd/i, /current.*compensation.*usd/i, /current.*monthly.*usd/i],
    priority: 95,
  },
  {
    key: "expectedSalaryUSD",
    patterns: [/expected.*salary.*usd/i, /expected.*compensation.*usd/i, /expected.*monthly.*usd/i],
    priority: 95,
  },
  {
    key: "desiredSalary",
    patterns: [/desired[-_ ]?salary/i, /salary.*local[-_ ]?currency/i],
    negativePatterns: [/referred/i, /referr/i, /website/i, /portfolio/i, /blog/i],
    priority: 82,
  },

  // 10. Documents / Resume / Cover Letter
  {
    key: "resume",
    patterns: [
      /\bresume\b/i,
      /\bcv\b/i,
      /curriculum[-_ ]?vitae/i,
      /upload[-_ ]?resume/i,
      /attach[-_ ]?resume/i,
    ],
    priority: 95,
  },
  {
    key: "referredBy",
    patterns: [/referred[-_ ]?by/i, /who[-_ ]?referred[-_ ]?you/i, /referral/i],
    priority: 80,
  },
  {
    key: "gender",
    patterns: [/gender/i, /sex\b/i],
    priority: 80,
  },
  {
    key: "race",
    patterns: [/race/i, /ethnicity/i],
    priority: 80,
  },
  {
    key: "veteranStatus",
    patterns: [/veteran/i, /military/i],
    priority: 80,
  },
  {
    key: "disabilityStatus",
    patterns: [/disability/i, /handicap/i],
    priority: 80,
  },

  // 11. Short Answer Screener Questions
  {
    key: "whyThisCompany",
    patterns: [
      /why[-_ ]?do[-_ ]?you[-_ ]?want[-_ ]?to[-_ ]?work[-_ ]?(here|for[-_ ]?us|at)/i,
      /why[-_ ]?join[-_ ]?us/i,
      /why[-_ ]?this[-_ ]?company/i,
      /what[-_ ]?interests[-_ ]?you/i,
    ],
    priority: 94,
  },
  {
    key: "strengths",
    patterns: [
      /greatest[-_ ]?strength/i,
      /your[-_ ]?strengths/i,
      /what[-_ ]?are[-_ ]?your[-_ ]?strengths/i,
    ],
    priority: 92,
  },
  {
    key: "reasonForLeaving",
    patterns: [
      /reason[-_ ]?for[-_ ]?leaving/i,
      /why[-_ ]?(?:did|do)?[-_ ]?(?:you)?[-_ ]?(?:want[-_ ]?to)?[-_ ]?leave/i,
      /why[-_ ]?(?:are[-_ ]?you|were[-_ ]?you)?[-_ ]?leaving/i,
      /why[-_ ]?looking[-_ ]?(?:to[-_ ]?leave|for[-_ ]?new|to[-_ ]?change)?/i,
      /reason[-_ ]?for[-_ ]?(?:job[-_ ]?)?change/i,
    ],
    negativePatterns: [/why[-_ ]?this[-_ ]?company/i, /why[-_ ]?work[-_ ]?here/i, /why[-_ ]?join/i],
    priority: 93,
  },
  {
    key: "coverLetter",
    patterns: [
      /cover[-_ ]?letter/i,
      /message[-_ ]?to[-_ ]?hiring/i,
      /why[-_ ]?should[-_ ]?we[-_ ]?hire[-_ ]?you/i,
      /additional[-_ ]?note/i,
      /pitch/i,
    ],
    priority: 85,
  },
  {
    key: "summary",
    patterns: [/summary/i, /about[-_ ]?you/i, /bio/i, /profile[-_ ]?summary/i],
    negativePatterns: [/cover[-_ ]?letter/i, /leaving/i],
    priority: 80,
  },
];

/**
 * Extracts the street portion from currentAddress when a dedicated street field is not set.
 * Avoids duplicating city, state, country, or postalCode when those are already separate components.
 */
export function deriveStreetFromAddress(profile: CandidateProfile): string {
  if (profile.street && profile.street.trim() !== "") {
    return profile.street.trim();
  }
  const full = (profile.currentAddress || "").trim();
  if (!full) return "";

  const knownParts = [profile.postalCode, profile.country, profile.state, profile.city]
    .map((v) => (v || "").trim().toLowerCase())
    .filter(Boolean);

  if (knownParts.length === 0) {
    return full;
  }

  const segments = full
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  while (segments.length > 1) {
    const lastLower = segments[segments.length - 1].toLowerCase();
    const matchesKnown = knownParts.some(
      (kp) => lastLower === kp || lastLower.replace(/\s+/g, " ") === kp
    );
    // Also strip trailing "ST 12345" or "State Postal" if it ends with postalCode or starts with state
    const containsKnownZip =
      profile.postalCode &&
      profile.postalCode.trim() !== "" &&
      lastLower.includes(profile.postalCode.trim().toLowerCase());
    if (matchesKnown || containsKnownZip) {
      segments.pop();
    } else {
      break;
    }
  }

  return segments.join(", ") || full;
}

/**
 * Deterministic Form Matcher Engine
 * Matches field context against CandidateProfile and custom fields.
 */
export function matchFieldContext(context: string, profile: CandidateProfile): MatchResult {
  // 1. Check custom fields first (User defined exact questions / keywords)
  if (profile.customFields && Array.isArray(profile.customFields)) {
    for (const custom of profile.customFields) {
      if (!custom.key || !custom.value) continue;
      const normalizedKey = custom.key.trim().toLowerCase();
      if (context.includes(normalizedKey)) {
        return {
          matched: true,
          profileKey: custom.key,
          value: custom.value,
          isCustom: true,
          score: 100,
          reason: `Custom field key "${custom.key}" matched context`,
        };
      }
    }
  }

  // 2. Check predefined rules sorted by priority descending
  const sortedRules = [...FIELD_RULES].sort((a, b) => (b.priority || 0) - (a.priority || 0));

  for (const rule of sortedRules) {
    // Negative check
    if (rule.negativePatterns) {
      const hasNegative = rule.negativePatterns.some((neg) => neg.test(context));
      if (hasNegative) continue;
    }

    // Positive check
    const isMatch = rule.patterns.some((pattern) => pattern.test(context));
    if (isMatch) {
      if (rule.key === "middleName") {
        return {
          matched: true,
          profileKey: rule.key,
          value: profile.middleName || "",
          rule,
          score: rule.priority,
          reason: `Rule pattern matched key "${rule.key}"`,
        };
      }
      let rawVal = (profile as Record<string, unknown>)[rule.key];
      if (!rawVal) {
        if (rule.key === "currentCompany") rawVal = profile.workExperienceEntries?.[0]?.company;
        else if (rule.key === "currentTitle")
          rawVal =
            profile.workExperienceEntries?.[0]?.jobTitle ||
            profile.workExperienceEntries?.[0]?.role;
        else if (rule.key === "university")
          rawVal =
            profile.educationEntries?.[0]?.institution || profile.educationEntries?.[0]?.university;
        else if (rule.key === "degree") rawVal = profile.educationEntries?.[0]?.degree;
        else if (rule.key === "major")
          rawVal =
            profile.educationEntries?.[0]?.fieldOfStudy || profile.educationEntries?.[0]?.major;
        else if (rule.key === "graduationYear" || rule.key === "completionYear")
          rawVal =
            profile.educationEntries?.[0]?.graduationYear ||
            profile.graduationYear ||
            profile.completionYear;
        else if (rule.key === "street") rawVal = deriveStreetFromAddress(profile);
        else if (rule.key === "currentCtc") rawVal = profile.currentSalary;
        else if (rule.key === "currentSalary") rawVal = profile.currentCtc;
        else if (rule.key === "expectedCtc")
          rawVal = profile.expectedSalary || profile.desiredSalary;
        else if (rule.key === "expectedSalary")
          rawVal = profile.expectedCtc || profile.desiredSalary;
        else if (rule.key === "highestQualification") rawVal = profile.highestDegree;
        else if (rule.key === "highestDegree") rawVal = profile.highestQualification;
        else if (rule.key === "totalExperience") rawVal = profile.experienceYears;
        else if (rule.key === "experienceYears") rawVal = profile.totalExperience;
      }
      const value =
        typeof rawVal === "string"
          ? rawVal
          : rawVal !== undefined && rawVal !== null
            ? String(rawVal)
            : "";
      if (value !== "") {
        return {
          matched: true,
          profileKey: rule.key,
          value,
          rule,
          score: rule.priority,
          reason: `Rule pattern matched key "${rule.key}"`,
        };
      }
    }
  }

  return {
    matched: false,
    profileKey: null,
    value: null,
    score: 0,
    reason: "No rule or custom field matched context",
  };
}

/**
 * Convenience method accepting structured field attributes
 */
export function matchFieldAttributes(
  attributes: FieldAttributes,
  profile: CandidateProfile
): MatchResult {
  const parts: string[] = [];
  if (attributes.labelTexts) parts.push(...attributes.labelTexts);
  if (attributes.id) parts.push(attributes.id);
  if (attributes.name) parts.push(attributes.name);
  if (attributes.placeholder) parts.push(attributes.placeholder);
  if (attributes.ariaLabel) parts.push(attributes.ariaLabel);
  if (attributes.dataAutomationId) parts.push(attributes.dataAutomationId);
  if (attributes.dataTestId) parts.push(attributes.dataTestId);
  if (attributes.autocomplete) parts.push(attributes.autocomplete);
  if (attributes.contextTexts) parts.push(...attributes.contextTexts);

  const context = normalizeContext(parts);
  return matchFieldContext(context, profile);
}
