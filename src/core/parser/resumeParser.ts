/**
 * Modular Resume Parser
 * Extracts structured candidate profile fields from raw resume text using heuristics and pattern matching.
 */

import type { ExtractedResumeFields, ResumeParseResult, FieldDetectionStatus } from "./types";
import type { WorkExperienceEntry, EducationEntry } from "../types/profile";

// Common resume section header keywords
const SECTION_HEADERS = [
  "EXPERIENCE",
  "WORK EXPERIENCE",
  "EMPLOYMENT HISTORY",
  "EMPLOYMENT",
  "PROFESSIONAL EXPERIENCE",
  "WORK HISTORY",
  "EDUCATION",
  "ACADEMIC BACKGROUND",
  "ACADEMIC HISTORY",
  "QUALIFICATIONS",
  "SKILLS",
  "TECHNICAL SKILLS",
  "SOFT SKILLS",
  "HARD SKILLS",
  "CORE COMPETENCIES",
  "CORE SKILLS",
  "KEY SKILLS",
  "EXPERTISE",
  "PROJECTS",
  "PERSONAL PROJECTS",
  "KEY PROJECTS",
  "SUMMARY",
  "PROFESSIONAL SUMMARY",
  "EXECUTIVE SUMMARY",
  "CAREER SUMMARY",
  "PROFILE",
  "ABOUT",
  "ABOUT ME",
  "OBJECTIVE",
  "CAREER OBJECTIVE",
  "CONTACT",
  "CONTACT DETAILS",
  "CONTACT INFO",
  "CONTACT INFORMATION",
  "CERTIFICATIONS",
  "LICENSES & CERTIFICATIONS",
  "AWARDS",
  "PUBLICATIONS",
  "LANGUAGES",
  "VOLUNTEERING",
  "INTERESTS",
  "REFERENCES",
];

// Noise words that should not be interpreted as a candidate name
const NAME_BLACKLIST = new Set([
  "RESUME",
  "CURRICULUM",
  "VITAE",
  "CV",
  "CONTACT",
  "PROFILE",
  "SUMMARY",
  "EXPERIENCE",
  "EDUCATION",
  "SKILLS",
  "PORTFOLIO",
  "GITHUB",
  "LINKEDIN",
  "EMAIL",
  "PHONE",
  "ADDRESS",
  "PAGE",
  "OF",
  "SOFTWARE",
  "ENGINEER",
  "DEVELOPER",
  "MANAGER",
  "ACCOUNTANT",
  "DESIGNER",
  "ANALYST",
  "SPECIALIST",
  "CONSULTANT",
  "STUDENT",
  "GRADUATE",
]);

// Software/tools/categories that should never be mistaken for a location
const LOCATION_BLACKLIST = new Set([
  "ILLUSTRATOR",
  "PHOTOSHOP",
  "INDESIGN",
  "DREAMWEAVER",
  "FIGMA",
  "ADOBE",
  "MICROSOFT",
  "OFFICE",
  "EXCEL",
  "WORD",
  "POWERPOINT",
  "HTML",
  "CSS",
  "JAVASCRIPT",
  "TYPESCRIPT",
  "REACT",
  "ANGULAR",
  "VUE",
  "NODE",
  "PYTHON",
  "JAVA",
  "DOCKER",
  "KUBERNETES",
  "AWS",
  "AZURE",
  "EXPERIENCE",
  "EDUCATION",
  "SKILLS",
  "SUMMARY",
  "PROJECTS",
  "CERTIFICATIONS",
  "COLLABORATION",
  "CONCEPTUALIZATION",
  "BRANDING",
]);

/**
 * Clean and normalize text lines from raw PDF output
 */
export function normalizeResumeLines(rawText: string): string[] {
  if (!rawText) return [];
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * Split text into labeled sections based on common headings
 */
export function extractSections(lines: string[]): Record<string, string[]> {
  const sections: Record<string, string[]> = {
    header: [],
  };
  let currentSection = "header";

  for (const line of lines) {
    const upper = line
      .toUpperCase()
      .replace(/[^A-Z\s]/g, "")
      .trim();
    const isHeading =
      SECTION_HEADERS.includes(upper) ||
      SECTION_HEADERS.some(
        (h) => upper === h || upper.startsWith(h + " ") || upper.endsWith(" " + h)
      );

    if (isHeading && line.length < 40) {
      currentSection = upper;
      if (!sections[currentSection]) sections[currentSection] = [];
    } else {
      if (!sections[currentSection]) sections[currentSection] = [];
      sections[currentSection].push(line);
    }
  }

  return sections;
}

/**
 * Extract email address from resume text
 */
export function extractEmail(rawText: string): string | undefined {
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  const matches = rawText.match(emailRegex);
  if (!matches) return undefined;

  for (const match of matches) {
    const lower = match.toLowerCase();
    // Exclude dummy or generic templates
    if (
      !lower.includes("example.com") &&
      !lower.includes("domain.com") &&
      !lower.includes("email.com")
    ) {
      return match;
    }
  }

  return matches[0];
}

/**
 * Extract phone number from resume text
 */
export function extractPhone(rawText: string): string | undefined {
  // 1. Explicit labeled phone number (e.g. "Phone number: (212) 256 - 1414", "Mobile: +1-234-567-8901")
  const labeledMatch = rawText.match(
    /(?:phone(?:\s*number)?|mobile|cell|tel(?:ephone)?)\s*[-:]?\s*([+0-9()\s\-.]+)/i
  );
  if (labeledMatch) {
    const rawDigits = labeledMatch[1].replace(/[^\d+]/g, "");
    if (rawDigits.length >= 7 && rawDigits.length <= 15) {
      return labeledMatch[1]
        .trim()
        .replace(/\s*-\s*/g, "-")
        .replace(/\s{2,}/g, " ");
    }
  }

  // 2. Matches international (+XX...) or standard phone numbers with flexible separator spacing
  const phoneRegex =
    /(?:(?:\+|00)\d{1,3}[\s.-]*)?(?:\(?\d{2,4}\)?[\s.-]*)?\d{3,4}[\s.-]+\d{3,4}(?:[\s.-]+\d{1,4})?/g;
  const matches = rawText.match(phoneRegex);
  if (!matches) return undefined;

  for (const match of matches) {
    const cleaned = match.replace(/[^\d+]/g, "");
    const digits = cleaned.replace(/\D/g, "");
    if (digits.length >= 8 && digits.length <= 15) {
      // Exclude years or dates like 2020-2024 or 1990-2022
      if (/^(19|20)\d{2}/.test(digits) && digits.length === 8) continue;
      return match
        .trim()
        .replace(/\s*-\s*/g, "-")
        .replace(/\s{2,}/g, " ");
    }
  }

  return undefined;
}

/**
 * Extract URLs: LinkedIn, GitHub, Portfolio
 */
export function extractSocialLinks(rawText: string): {
  linkedin?: string;
  github?: string;
  portfolio?: string;
} {
  const result: { linkedin?: string; github?: string; portfolio?: string } = {};

  // LinkedIn
  const linkedinMatch = rawText.match(
    /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/(?:in\/)?([A-Za-z0-9_-]+(?:\s*-\s*[A-Za-z0-9_-]+)*)/i
  );
  if (linkedinMatch) {
    const rawUser = linkedinMatch[1].replace(/\s*-\s*/g, "-").trim();
    if (!["features", "pricing", "jobs", "feed", "learning"].includes(rawUser.toLowerCase())) {
      result.linkedin = `https://linkedin.com/in/${rawUser}`;
    }
  }

  // GitHub
  const githubMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_-]+)/i);
  if (githubMatch) {
    const username = githubMatch[1].toLowerCase();
    if (!["features", "pricing", "enterprise", "explore"].includes(username)) {
      result.github = githubMatch[0].startsWith("http")
        ? githubMatch[0]
        : `https://${githubMatch[0]}`;
    }
  }

  // Explicit labeled Website / Portfolio: e.g. "Website: personalportfolio.com"
  const labeledWebMatch = rawText.match(
    /(?:website|portfolio|web|personal\s+site)\s*[-:]?\s*([a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s\r\n]*)?)/i
  );
  if (labeledWebMatch) {
    const url = labeledWebMatch[1].trim();
    result.portfolio = url.startsWith("http") ? url : `https://${url}`;
  }

  // Portfolio / Personal site (any other domain)
  if (!result.portfolio) {
    const urlRegex = /\b(?:https?:\/\/)(?:www\.)?([A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s,)]*)?)/gi;
    let urlMatch;
    while ((urlMatch = urlRegex.exec(rawText)) !== null) {
      const url = urlMatch[0];
      const lower = url.toLowerCase();
      if (
        !lower.includes("linkedin.com") &&
        !lower.includes("github.com") &&
        !lower.includes("google.com") &&
        !lower.includes("facebook.com") &&
        !lower.includes("twitter.com") &&
        !lower.includes("x.com") &&
        !lower.includes("instagram.com") &&
        !lower.includes("medium.com") &&
        !lower.includes("w3.org")
      ) {
        result.portfolio = url;
        break;
      }
    }
  }

  return result;
}

/**
 * Extract candidate name from top lines of resume
 */
export function extractCandidateName(lines: string[]): {
  fullName?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
} {
  // Name is typically found in first 8 lines
  const topLines = lines.slice(0, 8);

  for (const line of topLines) {
    // Skip lines with email, phone, web links, or delimiters
    if (
      line.includes("@") ||
      line.includes("http") ||
      line.includes(".com") ||
      line.includes("www.")
    )
      continue;
    if (/\d/.test(line)) continue;
    if (line.includes("|") || line.includes("•") || line.includes(" - ")) continue;

    const trimmed = line.replace(/[^\w\s'-]/g, "").trim();
    if (!trimmed || trimmed.length < 3 || trimmed.length > 50) continue;

    const words = trimmed.split(/\s+/).filter(Boolean);
    // Names typically have 2 to 4 words
    if (words.length < 2 || words.length > 4) continue;

    // Check if any word is in the name blacklist
    const hasBlacklist = words.some((w) => NAME_BLACKLIST.has(w.toUpperCase()));
    if (hasBlacklist) continue;

    // Verify all parts start with capital letter or valid character
    const isTitleCased = words.every((w) => /^[A-Z][a-z'-]*$/i.test(w));
    if (!isTitleCased) continue;

    const fullName = words.join(" ");
    if (words.length === 2) {
      return { fullName, firstName: words[0], lastName: words[1] };
    } else if (words.length === 3) {
      return { fullName, firstName: words[0], middleName: words[1], lastName: words[2] };
    } else {
      return {
        fullName,
        firstName: words[0],
        middleName: words.slice(1, -1).join(" "),
        lastName: words[words.length - 1],
      };
    }
  }

  return {};
}

/**
 * Extract location (City, State, Country)
 */
export function extractLocation(
  rawText: string,
  lines: string[]
): {
  street?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  currentAddress?: string;
  currentLocation?: string;
} {
  // 1. Explicit labeled Address: e.g. "Address: 47 W 13th St, New York, NY 10011"
  const labeledAddress = rawText.match(/(?:address|residence|location)\s*[-:]?\s*([^\r\n]+)/i);
  if (labeledAddress) {
    const addr = labeledAddress[1].trim();
    // Parse US style: "Street, City, ST 12345" or "City, ST 12345" or "City, State"
    const usMatch = addr.match(
      /(?:.*,\s*)?([A-Za-z\s]+),\s*([A-Za-z]{2})(?:\s+(\d{5}(?:-\d{4})?))?/
    );
    if (usMatch) {
      const city = usMatch[1].trim();
      const state = usMatch[2].trim();
      const postalCode = usMatch[3]?.trim();
      if (
        !LOCATION_BLACKLIST.has(city.toUpperCase()) &&
        !LOCATION_BLACKLIST.has(state.toUpperCase())
      ) {
        const commaParts = addr.split(",").map((s) => s.trim());
        const street =
          commaParts.length >= 3
            ? commaParts.slice(0, commaParts.length - 2).join(", ")
            : undefined;
        return {
          ...(street ? { street } : {}),
          city,
          state,
          ...(postalCode ? { postalCode } : {}),
          currentAddress: addr,
          currentLocation: `${city}, ${state}`,
        };
      }
    }
    const parts = addr.split(",").map((s) => s.trim());
    if (parts.length >= 2) {
      const city = parts[parts.length - 2];
      const lastRaw = parts[parts.length - 1];
      const pinMatch = lastRaw.match(/\b(\d{5,6}(?:-\d{4})?)\b/);
      const postalCode = pinMatch ? pinMatch[1] : undefined;
      const stateOrCountry = lastRaw.replace(/\s*\b\d{5,6}(?:-\d{4})?\b.*/, "").trim();
      if (
        !LOCATION_BLACKLIST.has(city.toUpperCase()) &&
        !LOCATION_BLACKLIST.has(stateOrCountry.toUpperCase())
      ) {
        const street = parts.length >= 3 ? parts.slice(0, parts.length - 2).join(", ") : undefined;
        return {
          ...(street ? { street } : {}),
          city,
          state: stateOrCountry,
          ...(postalCode ? { postalCode } : {}),
          currentAddress: addr,
          currentLocation: `${city}, ${stateOrCountry}`,
        };
      }
    }
  }

  // 2. City, State ZIP anywhere in header lines: e.g. "New York, NY 10011"
  const zipMatch = rawText.match(/\b([A-Z][a-zA-Z\s]+),\s*([A-Z]{2})\s+(\d{5})\b/);
  if (zipMatch) {
    const city = zipMatch[1].trim();
    const state = zipMatch[2].trim();
    if (!LOCATION_BLACKLIST.has(city.toUpperCase())) {
      return {
        city,
        state,
        currentLocation: `${city}, ${state}`,
      };
    }
  }

  // 3. Fallback: Search top lines for "City, State, Country" or "City, State"
  const topLines = lines.slice(0, 10);
  for (const line of topLines) {
    const cleanedLine = line.replace(
      /https?:\/\/\S+|[a-zA-Z0-9.-]+\.com\/\S+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi,
      ""
    );
    const segments = cleanedLine.split(/[|•·\t]/).map((s) => s.trim());
    for (const seg of segments) {
      if (!seg || seg.length < 3) continue;

      // Check "City, ST" (2-letter state code like "Austin, TX")
      const usStateMatch = seg.match(/\b([A-Z][a-zA-Z\s]+),\s*([A-Z]{2})\b/);
      if (usStateMatch) {
        const city = usStateMatch[1].trim();
        const state = usStateMatch[2].trim();
        if (
          !NAME_BLACKLIST.has(city.toUpperCase()) &&
          !LOCATION_BLACKLIST.has(city.toUpperCase()) &&
          city.length < 30
        ) {
          return {
            city,
            state,
            currentLocation: `${city}, ${state}`,
          };
        }
      }

      // Check "City, State, Country" or "City, State"
      const locMatch = seg.match(
        /\b([A-Z][a-zA-Z\s]+),\s*([A-Z][a-zA-Z\s]+)(?:,\s*([A-Z][a-zA-Z\s]+))?\b/
      );
      if (locMatch) {
        const part1 = locMatch[1].trim();
        const part2 = locMatch[2].trim();
        const part3 = locMatch[3]?.trim();

        if (
          !NAME_BLACKLIST.has(part1.toUpperCase()) &&
          !NAME_BLACKLIST.has(part2.toUpperCase()) &&
          !LOCATION_BLACKLIST.has(part1.toUpperCase()) &&
          !LOCATION_BLACKLIST.has(part2.toUpperCase()) &&
          part1.length < 30 &&
          part2.length < 30
        ) {
          if (part3 && !LOCATION_BLACKLIST.has(part3.toUpperCase())) {
            return {
              city: part1,
              state: part2,
              country: part3,
              currentLocation: `${part1}, ${part2}, ${part3}`,
            };
          }
          return {
            city: part1,
            state: part2,
            currentLocation: `${part1}, ${part2}`,
          };
        }
      }
    }
  }

  return {};
}

export function isLikelyDateString(str: string): boolean {
  const s = str.trim();
  if (!s) return false;
  if (/^(?:present|current|now)$/i.test(s)) return true;
  // Matches "Dec 2022", "Feb 2021", "2021 - 2022", "May 2014 - May 2016", "2020", "05/2021"
  if (
    /^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/-]+)?(?:\d{2,4})\s*(?:[-–—to]\s*(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/-]+)?(?:\d{2,4})|present|current|now)?)?$/i.test(
      s
    )
  ) {
    return true;
  }
  if (/^\b(?:19|20)\d{2}\b$/.test(s)) return true;
  return false;
}

export function cleanJobTitle(title: string): string {
  if (!title) return "";
  return title
    .replace(
      /\b((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}))\s*(?:-|–|—|to)\s*((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}|present|current|now))\b/gi,
      ""
    )
    .replace(
      /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/-]+)?(?:20\d{2}|19\d{2})\b/gi,
      ""
    )
    .replace(/^[-–—|,;:]+|[-–—|,;:]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function cleanCompanyName(company: string): string | undefined {
  if (!company) return undefined;
  const cleaned = company
    .replace(
      /\b((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}))\s*(?:-|–|—|to)\s*((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}|present|current|now))\b/gi,
      ""
    )
    .replace(
      /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/-]+)?(?:20\d{2}|19\d{2})\b/gi,
      ""
    )
    .replace(/^(?:present|current|now|\d{4})\s+/i, "")
    .replace(/^[-–—|,;:]+|[-–—|,;:]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!cleaned || isLikelyDateString(cleaned) || cleaned.length < 2) {
    return undefined;
  }
  return cleaned;
}

export function cleanDegree(degree: string): string {
  if (!degree) return "";
  return degree
    .replace(
      /\b((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}))\s*(?:-|–|—|to)\s*((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}|present|current|now))\b/gi,
      ""
    )
    .replace(/\b(?:19|20)\d{2}\b.*$/i, "")
    .replace(
      /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b.*$/i,
      ""
    )
    .replace(/\b(?:graduated|graduation|year|gpa|cgpa|class of)\b.*$/i, "")
    .replace(/^[-–—|,;:]+|[-–—|,;:]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function splitRoleAndCompany(text: string): { role?: string; company?: string } {
  const dateRangeRegex =
    /\b((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}))\s*(?:-|–|—|to)\s*((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}|present|current|now))\b/i;
  const strippedDate = text.replace(dateRangeRegex, "").trim();
  const cleanedText = strippedDate
    .replace(
      /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/-]+)?(?:20\d{2}|19\d{2})\b/gi,
      ""
    )
    .trim();

  const parts = cleanedText
    .split(/(?:\bat\b|\b@\b|[-|–—]|,)/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !isLikelyDateString(s));

  if (parts.length === 0) return {};
  if (parts.length === 1) {
    const isRole =
      /(?:engineer|developer|manager|lead|architect|accountant|analyst|specialist|designer|consultant|officer|associate|director|intern)\b/i.test(
        parts[0]
      );
    if (isRole) {
      return { role: cleanJobTitle(parts[0]) };
    }
    const comp = cleanCompanyName(parts[0]);
    return comp ? { company: comp } : {};
  }

  const roleKeywords =
    /(?:engineer|developer|manager|lead|architect|accountant|analyst|specialist|designer|consultant|officer|associate|director|intern)\b/i;
  const p0IsRole = roleKeywords.test(parts[0]);
  const p1IsRole = roleKeywords.test(parts[1]);

  if (p0IsRole && !p1IsRole) {
    return {
      role: cleanJobTitle(parts[0]),
      company: cleanCompanyName(parts[1]),
    };
  } else if (!p0IsRole && p1IsRole) {
    return {
      role: cleanJobTitle(parts[1]),
      company: cleanCompanyName(parts[0]),
    };
  } else {
    return {
      role: cleanJobTitle(parts[0]),
      company: cleanCompanyName(parts[1]),
    };
  }
}

/**
 * Extract Job Title & Current Company
 */
export function extractJobTitleAndCompany(
  sections: Record<string, string[]>,
  lines: string[]
): {
  currentTitle?: string;
  currentCompany?: string;
} {
  let currentTitle: string | undefined;
  let currentCompany: string | undefined;

  // 1. Headline line directly under candidate name in header
  const headerLines = lines.slice(1, 6);
  for (const line of headerLines) {
    if (line.includes("@") || line.includes("http") || /\d/.test(line)) continue;
    if (
      /(engineer|developer|manager|lead|architect|accountant|analyst|specialist|designer|consultant|officer|administrator)/i.test(
        line
      ) &&
      line.length < 80
    ) {
      const split = splitRoleAndCompany(line);
      if (split.role && split.company) {
        return { currentTitle: split.role, currentCompany: split.company };
      }
      if (split.role) {
        currentTitle = split.role;
        break;
      }
    }
  }

  // 2. Check Experience section
  const expKey = Object.keys(sections).find(
    (k) =>
      (k.includes("EXPERIENCE") || k.includes("EMPLOYMENT") || k.includes("WORK HISTORY")) &&
      !k.includes("EDUCATION")
  );
  if (expKey && sections[expKey]) {
    const expLines = sections[expKey];
    const dateRangeRegex =
      /\b((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}))\s*(?:-|–|—|to)\s*((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}|present|current|now))\b/i;
    const roleKeywords =
      /(?:engineer|developer|manager|lead|architect|accountant|analyst|specialist|designer|consultant|officer|associate|director|intern)\b/i;

    interface ExpCandidate {
      role?: string;
      company?: string;
      score: number;
    }

    const candidates: ExpCandidate[] = [];

    for (let i = 0; i < Math.min(expLines.length, 12); i++) {
      const line = expLines[i].trim();
      if (!line || /^[•●▪■◆★*-]/.test(line)) continue;

      const hasDate = dateRangeRegex.test(line);
      const hasRoleKw = roleKeywords.test(line);
      const split = splitRoleAndCompany(line);

      const r = split.role;
      let c = split.company;

      if (!c && r && i + 1 < expLines.length) {
        const nextLine = expLines[i + 1].trim();
        if (!/^[•●▪■◆★*-]/.test(nextLine) && nextLine.length < 60) {
          const comp = cleanCompanyName(nextLine);
          if (comp && !isLikelyDateString(comp)) {
            c = comp;
          }
        }
      }

      if (r || c) {
        let score = 0;
        if (hasDate) score += 2;
        if (hasRoleKw) score += 2;
        if (r && c) score += 1;
        candidates.push({ role: r, company: c, score });
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    if (candidates.length > 0) {
      const best = candidates[0];
      if (!currentTitle && best.role) currentTitle = best.role;
      if (!currentCompany && best.company) currentCompany = best.company;
    }
  }

  return { currentTitle, currentCompany };
}

/**
 * Extract Salary / CTC (Current CTC, Expected CTC, Currency, Period)
 * Extracts values strictly when supported by resume text.
 * Leaves fields blank / undefined if absent. Never infers from title, company, or location.
 */
export function extractSalaryAndCtc(rawText: string): {
  currentCtc?: string;
  expectedCtc?: string;
  salaryCurrency?: string;
  salaryPeriod?: string;
} {
  let currentCtc: string | undefined;
  let expectedCtc: string | undefined;
  let salaryCurrency: string | undefined;
  let salaryPeriod: string | undefined;

  function detectCurrency(text: string): string | undefined {
    // Check symbols first
    if (/[$]/.test(text)) return "USD";
    if (/[₹]/.test(text) || /\b(?:INR|Rs\.?|Rupees)\b/i.test(text)) return "INR";
    if (/[€]/.test(text) || /\bEUR\b/i.test(text)) return "EUR";
    if (/[£]/.test(text) || /\bGBP\b/i.test(text)) return "GBP";

    const m = text.match(/\b(USD|INR|EUR|GBP|CAD|AUD|SGD|JPY|CHF)\b/i);
    if (m) return m[1].toUpperCase();
    return undefined;
  }

  function detectPeriod(text: string): string | undefined {
    if (
      /(?:per\s+(?:annum|year)|annually|annual|p\.a\.|pa|\/\s*(?:yr|year)|lpa)(?:\b|\.|$)/i.test(
        text
      )
    ) {
      return "Annual";
    }
    if (/(?:per\s+month|monthly|p\.m\.|pm|\/\s*(?:mo|month|m))(?:\b|\.|$)/i.test(text)) {
      return "Monthly";
    }
    return undefined;
  }

  const periodRegexPart =
    "(?:\\s*(per\\s+(?:annum|year|month)|p\\.a\\.|pa|p\\.m\\.|pm|\\/\\s*(?:yr|year|mo|month|m)|annually|monthly))?";

  // 1. Expected CTC / Salary
  const expectedPatterns = [
    new RegExp(
      `(?:expected\\s+(?:ctc|salary|compensation|package)|target\\s+(?:ctc|salary)|ctc\\s*\\(expected\\)|desired\\s+(?:ctc|salary))\\s*[:\\-]?\\s*([$€£₹A-Za-z]{1,4})?\\s*([0-9,.]+(?:\\s*(?:k|lakhs?|lpa|cr|million))?)${periodRegexPart}`,
      "i"
    ),
  ];

  for (const pat of expectedPatterns) {
    const m = rawText.match(pat);
    if (m) {
      const fullMatch = m[0];
      const curSymbol = m[1] || "";
      const val = m[2] || "";
      const perStr = m[3] || "";
      if (val) {
        expectedCtc = `${curSymbol}${val}${perStr ? " " + perStr : ""}`.trim();
        const cur = detectCurrency(fullMatch);
        if (cur && !salaryCurrency) salaryCurrency = cur;
        const per = detectPeriod(fullMatch);
        if (per && !salaryPeriod) salaryPeriod = per;
        break;
      }
    }
  }

  // 2. Current CTC / Salary
  const currentPatterns = [
    new RegExp(
      `(?:current\\s+(?:ctc|salary|compensation|package)|present\\s+(?:ctc|salary)|last\\s+drawn\\s+(?:salary|ctc)|ctc\\s*\\(current\\))\\s*[:\\-]?\\s*([$€£₹A-Za-z]{1,4})?\\s*([0-9,.]+(?:\\s*(?:k|lakhs?|lpa|cr|million))?)${periodRegexPart}`,
      "i"
    ),
    new RegExp(
      `(?:^|[^a-zA-Z])(?:ctc|salary)\\s*[:\\-]\\s*([$€£₹A-Za-z]{1,4})?\\s*([0-9,.]+(?:\\s*(?:k|lakhs?|lpa|cr|million))?)${periodRegexPart}`,
      "im"
    ),
  ];

  for (const pat of currentPatterns) {
    const m = rawText.match(pat);
    if (m) {
      const fullMatch = m[0];
      if (/expected|target|desired/i.test(fullMatch)) continue;

      const curSymbol = m[1] || "";
      const val = m[2] || "";
      const perStr = m[3] || "";
      if (val) {
        currentCtc = `${curSymbol}${val}${perStr ? " " + perStr : ""}`.trim();
        const cur = detectCurrency(fullMatch);
        if (cur && !salaryCurrency) salaryCurrency = cur;
        const per = detectPeriod(fullMatch);
        if (per && !salaryPeriod) salaryPeriod = per;
        break;
      }
    }
  }

  return { currentCtc, expectedCtc, salaryCurrency, salaryPeriod };
}

/**
 * Extract Notice Period, only if explicitly stated in text
 */
export function extractNoticePeriod(rawText: string): string | undefined {
  const match = rawText.match(
    /\bnotice\s+period\s*[:-]?\s*([0-9]+\s*(?:days?|weeks?|months?)|immediate(?:ly)?|serving\s+notice|\b\d+\s*days?\b|\b\d+\s*months?\b)/i
  );
  if (match) {
    const val = match[1].trim();
    if (/^immediate/i.test(val)) return "Immediate";
    return val;
  }
  return undefined;
}

/**
 * Extract Relevant Experience, only if explicitly stated in text
 */
export function extractRelevantExperience(rawText: string): string | undefined {
  const match = rawText.match(
    /\b(?:relevant\s+(?:professional\s+|work\s+)?experience|relevant\s+exp(?:erience)?)\s*[:-]?\s*([^\n.;,]{1,40})/i
  );
  if (match) {
    return match[1].trim();
  }
  return undefined;
}

export interface MonthInterval {
  startMonth: number;
  endMonth: number;
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export function parseDateToMonthIndex(str: string): number | null {
  const s = str.trim().toLowerCase();
  if (s === "present" || s === "current" || s === "now") {
    const now = new Date();
    return now.getFullYear() * 12 + now.getMonth();
  }

  const monthYearMatch = s.match(/(?:([a-z]+|[0-9]{1,2})[\s/-]+)?(20\d{2}|19\d{2})/);
  if (monthYearMatch) {
    const year = parseInt(monthYearMatch[2], 10);
    let month = 1;
    if (monthYearMatch[1]) {
      const mStr = monthYearMatch[1].toLowerCase();
      if (MONTH_NAMES[mStr]) {
        month = MONTH_NAMES[mStr];
      } else {
        const parsed = parseInt(mStr, 10);
        if (parsed >= 1 && parsed <= 12) month = parsed;
      }
    }
    return year * 12 + (month - 1);
  }
  return null;
}

export function mergeMonthIntervals(intervals: MonthInterval[]): MonthInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.startMonth - b.startMonth);
  const merged: MonthInterval[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr.startMonth <= prev.endMonth) {
      prev.endMonth = Math.max(prev.endMonth, curr.endMonth);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

export interface ExperienceResult {
  experienceYears?: string;
  experienceMonths?: string;
  totalExperience?: string;
}

export function formatTotalExperience(years: number, months: number): string | undefined {
  if (years > 0 && months > 0) {
    return `${years} year${years > 1 ? "s" : ""} ${months} month${months > 1 ? "s" : ""}`;
  }
  if (years > 0) {
    return `${years} year${years > 1 ? "s" : ""}`;
  }
  if (months > 0) {
    return `${months} month${months > 1 ? "s" : ""}`;
  }
  return undefined;
}

/**
 * Normalized experience extraction:
 * - Supports "2 years 6 months", "2.5 years", "30 months", "6 months", "5 years".
 * - Merges overlapping employment date intervals so overlapping jobs are NOT double-counted.
 * - Distinguishes total professional experience from single technologies or internships.
 */
export function extractExperience(
  rawText: string,
  sections: Record<string, string[]> = {}
): ExperienceResult {
  // 1. Explicit expressions in text
  // Pattern a: "X years Y months" (e.g. "2 years 6 months", "2 yrs and 6 mos")
  const ymMatch = rawText.match(
    /\b(\d{1,2})\s*(?:years?|yrs?)\s*(?:and\s*)?(\d{1,2})\s*(?:months?|mos?)\b/i
  );
  if (ymMatch) {
    const y = parseInt(ymMatch[1], 10);
    const m = parseInt(ymMatch[2], 10);
    return {
      experienceYears: String(y),
      experienceMonths: String(m),
      totalExperience: formatTotalExperience(y, m),
    };
  }

  // Pattern b: Decimals like "2.5 years", "3.5 yrs"
  const decMatch = rawText.match(
    /\b(\d{1,2})\.(\d{1,2})\s*(?:years?|yrs?)(?:\s+(?:of\s+)?experience)?\b/i
  );
  if (decMatch) {
    const y = parseInt(decMatch[1], 10);
    const decFraction = parseFloat(`0.${decMatch[2]}`);
    const m = Math.round(decFraction * 12);
    return {
      experienceYears: String(y),
      experienceMonths: String(m),
      totalExperience: formatTotalExperience(y, m),
    };
  }

  // Pattern c: Total months only, e.g. "30 months", "6 months"
  const moMatch = rawText.match(
    /(?:total\s+experience\s*[:-]?\s*|\bexperience\s*(?:of|:|-)?\s*|\bover\s*)?(\d{1,3})\s*(?:months?|mos?)(?:\s+(?:of\s+)?experience)?\b/i
  );
  if (moMatch) {
    const matchIndex = moMatch.index ?? 0;
    const surrounding = rawText
      .substring(Math.max(0, matchIndex - 30), matchIndex + 30)
      .toLowerCase();
    if (
      !surrounding.includes("notice") &&
      !surrounding.includes("commitment") &&
      !surrounding.includes("stipend")
    ) {
      const totalMo = parseInt(moMatch[1], 10);
      if (totalMo > 0 && totalMo <= 600) {
        const y = Math.floor(totalMo / 12);
        const m = totalMo % 12;
        return {
          experienceYears: String(y),
          experienceMonths: String(m),
          totalExperience: formatTotalExperience(y, m),
        };
      }
    }
  }

  // Pattern d: Explicit years like "5+ years", "3 years of experience", "over 4 years"
  const expMatch = rawText.match(
    /\b(\d{1,2})\+?\s*(?:years|yrs)(?:\s+of)?\s+(?:experience|exp)?\b/i
  );
  if (expMatch) {
    const y = parseInt(expMatch[1], 10);
    if (y > 0 && y < 50) {
      return {
        experienceYears: String(y),
        experienceMonths: "0",
        totalExperience: formatTotalExperience(y, 0),
      };
    }
  }

  // 2. Calculate from non-overlapping employment date ranges in Experience section
  const expKey = Object.keys(sections).find(
    (k) =>
      (k.includes("EXPERIENCE") || k.includes("EMPLOYMENT") || k.includes("WORK HISTORY")) &&
      !k.includes("EDUCATION") &&
      !k.includes("PROJECT")
  );

  if (expKey && sections[expKey]) {
    const expLines = sections[expKey];
    const intervals: MonthInterval[] = [];

    const dateRangeRegex =
      /\b((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}))\s*(?:-|–|—|to)\s*((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}|present|current|now))\b/i;

    for (const line of expLines) {
      if (/\b(?:internship|student\s+intern|summer\s+intern)\b/i.test(line)) {
        continue;
      }

      const match = line.match(dateRangeRegex);
      if (match) {
        const start = parseDateToMonthIndex(match[1]);
        const end = parseDateToMonthIndex(match[2]);
        if (start !== null && end !== null && end >= start) {
          intervals.push({ startMonth: start, endMonth: end });
        }
      }
    }

    if (intervals.length > 0) {
      const merged = mergeMonthIntervals(intervals);
      let totalMonths = 0;
      for (const inv of merged) {
        const diff = Math.max(1, inv.endMonth - inv.startMonth);
        totalMonths += diff;
      }

      const y = Math.floor(totalMonths / 12);
      const m = totalMonths % 12;
      return {
        experienceYears: String(y),
        experienceMonths: String(m),
        totalExperience: formatTotalExperience(y, m),
      };
    }
  }

  // 3. Fallback: check date ranges across raw text if not in structured section
  const rawDateRanges = rawText.match(
    /\b(20\d{2}|19\d{2})\s*(?:-|–|—|to)\s*(20\d{2}|present|current)\b/gi
  );
  if (rawDateRanges && rawDateRanges.length > 0) {
    let earliest = 9999;
    const currentYear = new Date().getFullYear();

    for (const range of rawDateRanges) {
      const startMatch = range.match(/\b(20\d{2}|19\d{2})\b/);
      if (startMatch) {
        const yr = parseInt(startMatch[1], 10);
        if (yr < earliest && yr > 1980) earliest = yr;
      }
    }

    if (earliest <= currentYear) {
      const calculatedYears = Math.max(1, currentYear - earliest);
      return {
        experienceYears: String(calculatedYears),
        experienceMonths: "0",
        totalExperience: formatTotalExperience(calculatedYears, 0),
      };
    }
  }

  return {};
}

/**
 * Backward compatible helper
 */
export function extractExperienceYears(rawText: string): string | undefined {
  const res = extractExperience(rawText);
  return res.experienceYears;
}

function extractEmploymentType(text: string): string | undefined {
  if (/\b(?:full[- ]?time)\b/i.test(text)) return "Full-time";
  if (/\b(?:part[- ]?time)\b/i.test(text)) return "Part-time";
  if (/\b(?:contract(?:or)?)\b/i.test(text)) return "Contract";
  if (/\b(?:intern(?:ship)?)\b/i.test(text)) return "Internship";
  if (/\b(?:freelance)\b/i.test(text)) return "Freelance";
  return undefined;
}

function extractEntryLocation(text: string): string | undefined {
  if (/\b(remote|hybrid)\b/i.test(text)) {
    const m = text.match(/\b(remote|hybrid)\b/i);
    return m ? m[0].charAt(0).toUpperCase() + m[0].slice(1).toLowerCase() : undefined;
  }
  const match = text.match(/\b([A-Z][a-zA-Z\s]{1,25}),\s*([A-Z]{2})\b/);
  if (match) {
    const p1 = match[1].trim();
    const p2 = match[2].trim();
    const validStates = new Set([
      "AL",
      "AK",
      "AZ",
      "AR",
      "CA",
      "CO",
      "CT",
      "DE",
      "FL",
      "GA",
      "HI",
      "ID",
      "IL",
      "IN",
      "IA",
      "KS",
      "KY",
      "LA",
      "ME",
      "MD",
      "MA",
      "MI",
      "MN",
      "MS",
      "MO",
      "MT",
      "NE",
      "NV",
      "NH",
      "NJ",
      "NM",
      "NY",
      "NC",
      "ND",
      "OH",
      "OK",
      "OR",
      "PA",
      "RI",
      "SC",
      "SD",
      "TN",
      "TX",
      "UT",
      "VT",
      "VA",
      "WA",
      "WV",
      "WI",
      "WY",
      "DC",
      "ON",
      "BC",
      "QC",
      "AB",
      "MB",
      "UK",
      "US",
      "IN",
    ]);
    if (
      validStates.has(p2) &&
      !LOCATION_BLACKLIST.has(p1.toUpperCase()) &&
      !NAME_BLACKLIST.has(p1.toUpperCase()) &&
      !/(?:engineer|developer|manager|specialist|designer|analyst|industries|corp|inc|ltd|app|program)\b/i.test(
        p1
      )
    ) {
      return `${p1}, ${p2}`;
    }
  }
  return undefined;
}

function finalizeWorkEntry(entry: WorkExperienceEntry): WorkExperienceEntry {
  const role = entry.role || entry.jobTitle;
  const company = entry.company;
  let startDate = entry.startDate;
  let endDate = entry.endDate;
  let isCurrent = entry.isCurrent;
  let employmentType = entry.employmentType;
  let location = entry.location;
  let achievements = entry.achievements;

  if (entry.dates && (!startDate || !endDate)) {
    const dMatch = entry.dates.match(
      /\b((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}))\s*(?:-|–|—|to)\s*((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}|present|current|now))\b/i
    );
    if (dMatch) {
      startDate = startDate || dMatch[1].trim();
      endDate = endDate || dMatch[2].trim();
      if (isCurrent === undefined) {
        isCurrent = /present|current|now/i.test(dMatch[2]);
      }
    }
  }

  // Detect employment type
  const combined = `${role || ""} ${company || ""} ${entry.description || ""} ${entry.dates || ""}`;
  if (!employmentType) {
    employmentType = extractEmploymentType(combined);
  }

  // Detect location from company or lines
  if (!location) {
    location = extractEntryLocation(combined);
    if (!location && company) {
      const locMatch = company.match(/,\s*([A-Za-z\s]+(?:,\s*[A-Z]{2}|\s+[A-Z]{2}))$/);
      if (locMatch) {
        location = locMatch[1].trim();
      }
    }
  }

  // Detect achievements
  if (!achievements && entry.description) {
    const achLines = entry.description
      .split("\n")
      .filter((l) =>
        /^(?:[-•*]\s*)?(?:achieved|increased|reduced|improved|led|spearheaded|generated|awarded|grew)\b/i.test(
          l.trim()
        )
      );
    if (achLines.length > 0) {
      achievements = achLines.map((l) => l.replace(/^[-•*]\s*/, "").trim()).join("; ");
    }
  }

  return {
    ...entry,
    role,
    jobTitle: role,
    startDate,
    endDate,
    isCurrent,
    employmentType,
    location,
    achievements,
  };
}

function isBulletOrActionLine(line: string): boolean {
  const trimmed = line.trim();
  if (/^[•●▪■◆★*-]/.test(trimmed)) return true;
  if (
    /^(?:led|developed|designed|built|managed|streamlined|implemented|coordinated|provided|created|engineered|spearheaded|achieved|reduced|increased|improved|automated|conducted|delivered|facilitated|optimized|collaborated|authored|maintained|deployed|established|oversaw|trained|executed|resolved|analyzed)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Extract structured Work Experience Entries with company, role, dates, description
 */
export function extractWorkExperienceEntries(
  sections: Record<string, string[]>
): WorkExperienceEntry[] {
  const expKey = Object.keys(sections).find(
    (k) =>
      (k.includes("EXPERIENCE") || k.includes("EMPLOYMENT") || k.includes("WORK HISTORY")) &&
      !k.includes("EDUCATION")
  );
  if (!expKey || !sections[expKey]) return [];

  const lines = sections[expKey];
  const entries: WorkExperienceEntry[] = [];
  let currentEntry: WorkExperienceEntry | null = null;

  const dateRangeRegex =
    /\b((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}))\s*(?:-|–|—|to)\s*((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}|present|current|now))\b/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const hasDate = dateRangeRegex.test(line);
    const hasRoleOrCompany =
      /(?:engineer|developer|manager|lead|architect|accountant|analyst|specialist|designer|consultant|officer|associate|director|intern)\b/i.test(
        line
      ) || /\bat\b|\b@\b/i.test(line);

    const nextLine = i + 1 < lines.length ? lines[i + 1].trim() : "";
    const isFollowedByBullet = nextLine.length > 0 && isBulletOrActionLine(nextLine);
    const hasDelimitedTitle = /[,|–—-]|(?:\bat\b|\b@\b)/.test(line) && line.length < 80;

    const isContinuation =
      currentEntry !== null &&
      (/^[a-z]/.test(line) ||
        (!hasDate && !hasRoleOrCompany && !hasDelimitedTitle && line.split(/\s+/).length <= 3));

    // Multi-line entry metadata: line contains dates/location but no role keyword, attaching to current entry
    if (currentEntry && !currentEntry.dates && hasDate && !hasRoleOrCompany) {
      const dateMatch = line.match(dateRangeRegex);
      if (dateMatch) {
        currentEntry.dates = dateMatch[0];
        const emp = extractEmploymentType(line);
        if (emp && !currentEntry.employmentType) currentEntry.employmentType = emp;
        const loc = extractEntryLocation(line);
        if (loc && !currentEntry.location) currentEntry.location = loc;

        const remaining = line.replace(dateMatch[0], "").trim();
        if (remaining && !currentEntry.company) {
          const comp = cleanCompanyName(remaining);
          if (comp) currentEntry.company = comp;
        }
        continue;
      }
    }

    const isHeaderLine =
      !isContinuation &&
      !isBulletOrActionLine(line) &&
      (hasRoleOrCompany ||
        (hasDate && !!currentEntry?.dates) ||
        isFollowedByBullet ||
        hasDelimitedTitle ||
        !currentEntry);

    if (isHeaderLine) {
      if (
        hasRoleOrCompany ||
        (hasDate && !!currentEntry?.dates) ||
        isFollowedByBullet ||
        hasDelimitedTitle ||
        !currentEntry
      ) {
        if (currentEntry) {
          entries.push(finalizeWorkEntry(currentEntry));
        }
        currentEntry = {
          role: undefined,
          jobTitle: undefined,
          company: undefined,
          dates: undefined,
          description: "",
        };

        const emp = extractEmploymentType(line);
        if (emp) currentEntry.employmentType = emp;
        const loc = extractEntryLocation(line);
        if (loc) currentEntry.location = loc;

        const dateMatch = line.match(dateRangeRegex);
        if (dateMatch) {
          currentEntry.dates = dateMatch[0];
          const remaining = line.replace(dateMatch[0], "").trim();
          if (remaining) {
            const split = splitRoleAndCompany(remaining);
            if (split.role) {
              currentEntry.role = split.role;
              currentEntry.jobTitle = split.role;
            }
            if (split.company) currentEntry.company = split.company;
          }
        } else {
          const split = splitRoleAndCompany(line);
          if (split.role) {
            currentEntry.role = split.role;
            currentEntry.jobTitle = split.role;
          }
          if (split.company) currentEntry.company = split.company;
        }
        continue;
      } else if (hasDate && currentEntry && !currentEntry.dates) {
        const dateMatch = line.match(dateRangeRegex);
        if (dateMatch) {
          currentEntry.dates = dateMatch[0];
          const emp = extractEmploymentType(line);
          if (emp && !currentEntry.employmentType) currentEntry.employmentType = emp;
          const loc = extractEntryLocation(line);
          if (loc && !currentEntry.location) currentEntry.location = loc;

          const remaining = line.replace(dateMatch[0], "").trim();
          if (remaining && !currentEntry.company) {
            const comp = cleanCompanyName(remaining);
            if (comp) currentEntry.company = comp;
          }
          continue;
        }
      }
    }

    if (currentEntry) {
      const emp = extractEmploymentType(line);
      if (emp && !currentEntry.employmentType) currentEntry.employmentType = emp;
      const loc = extractEntryLocation(line);
      if (loc && !currentEntry.location) currentEntry.location = loc;

      if (
        !currentEntry.company &&
        line.length < 60 &&
        !isBulletOrActionLine(line) &&
        !isContinuation
      ) {
        const comp = cleanCompanyName(line);
        if (comp) currentEntry.company = comp;
      } else {
        currentEntry.description = currentEntry.description
          ? `${currentEntry.description}\n${line}`
          : line;
      }
    }
  }

  if (currentEntry) {
    entries.push(finalizeWorkEntry(currentEntry));
  }

  const validEntries = entries.filter(
    (e) => (e.role || e.company) && (!e.company || !isLikelyDateString(e.company))
  );

  validEntries.sort((a, b) => {
    if (a.isCurrent && !b.isCurrent) return -1;
    if (!a.isCurrent && b.isCurrent) return 1;
    const yrA = parseInt(
      a.endDate?.match(/\b(?:19|20)\d{2}\b/)?.[0] ||
        a.startDate?.match(/\b(?:19|20)\d{2}\b/)?.[0] ||
        "0",
      10
    );
    const yrB = parseInt(
      b.endDate?.match(/\b(?:19|20)\d{2}\b/)?.[0] ||
        b.startDate?.match(/\b(?:19|20)\d{2}\b/)?.[0] ||
        "0",
      10
    );
    return yrB - yrA;
  });

  return validEntries;
}

function getDegreeRank(degree?: string): number {
  if (!degree) return 0;
  const d = degree.toLowerCase();
  if (/\b(?:ph\.?d|doctorate|doctor)\b/i.test(d)) return 5;
  if (/\b(?:master(?:'s)?|m\.?tech|m\.?s\.?|m\.?b\.?a\.?|m\.?a\.?|m\.?sc)\b/i.test(d)) return 4;
  if (/\b(?:bachelor(?:'s)?|b\.?tech|b\.?e\.?|b\.?s\.?|b\.?a\.?|b\.?sc)\b/i.test(d)) return 3;
  if (/\b(?:associate(?:'s)?|diploma)\b/i.test(d)) return 2;
  return 1;
}

/**
 * Extract multiple structured Education Entries
 */
export function extractEducationEntries(sections: Record<string, string[]>): EducationEntry[] {
  const eduKey = Object.keys(sections).find(
    (k) => k.includes("EDUCATION") || k.includes("ACADEMIC") || k.includes("QUALIFICATION")
  );
  if (!eduKey || !sections[eduKey]) {
    return [];
  }

  const lines = sections[eduKey];
  const entries: EducationEntry[] = [];
  let current: EducationEntry | null = null;

  const degreeRegex =
    /\b(B\.?Tech(?:(?:\s+in)?\s+[A-Za-z\s]+)?|B\.?E\.?|B\.?S\.?|B\.?A\.?|M\.?Tech|M\.?S\.?|M\.?B\.?A\.?|Ph\.?D|Bachelor(?:'s)?(?:\s+of\s+[A-Za-z\s]+)?|Master(?:'s)?(?:\s+of\s+[A-Za-z\s]+)?|Diploma|Associate(?:'s)?)\b/i;
  const institutionRegex = /\b(university|college|institute|polytechnic|academy|school)\b/i;
  const dateRangeRegex =
    /\b((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}))\s*(?:-|–|—|to)\s*((?:(?:[a-zA-Z]{3,9}|[0-9]{1,2})[\s/-]+)?(?:20\d{2}|19\d{2}|present|current|now))\b/i;
  const singleYearRegex = /\b(19\d{2}|20[0-3]\d)\b/;
  const gpaRegex = /\b(?:GPA|CGPA)[:\s]*([0-9]\.[0-9]{1,2}(?:\s*\/\s*[0-9](?:\.0)?)?)/i;
  const courseworkRegex = /(?:relevant\s+coursework|coursework|courses)[:\s]*([^\n]+)/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const isInst = institutionRegex.test(line) && line.length < 90;
    const isDeg = degreeRegex.test(line) && line.length < 100;
    const hasDateRange = dateRangeRegex.test(line);

    const isNewEntry =
      (isInst && !!current?.institution) ||
      (isDeg && !!current?.degree && !!current?.institution) ||
      (hasDateRange &&
        (!!current?.startDate || !!current?.endDate || !!current?.graduationYear) &&
        (!!current?.institution || !!current?.degree)) ||
      (isDeg && !!current?.institution && !!current?.degree);

    if (isNewEntry && current) {
      if (current.institution || current.degree) {
        entries.push(current);
      }
      current = null;
    }

    if (!current) {
      current = {};
    }

    if (isInst && !current.institution) {
      let instLine = line.split("|")[0].trim();
      if (isDeg) {
        instLine = instLine
          .replace(degreeRegex, "")
          .replace(/^[\s,\-–—|]+|[\s,\-–—|]+$/g, "")
          .trim();
      }
      const cleanInst = instLine
        .replace(/\s*,\s*[A-Za-z\s]+(?:\s+|,)[A-Z]{2}\s*$/, "")
        .replace(/\s*,\s*[A-Z]{2}\s*$/, "")
        .trim();
      if (cleanInst) {
        current.institution = cleanInst;
        current.university = cleanInst;
      }
    }

    if (isDeg && !current.degree) {
      const match = line.match(degreeRegex);
      if (match) {
        const cleaned = cleanDegree(match[0]);
        if (cleaned) {
          current.degree = cleaned;
          const majorMatch = cleaned.match(/(?:in|of)\s+([A-Za-z\s]+?)(?:\||\/|,|\b\d{4}\b|$)/i);
          if (majorMatch && majorMatch[1].trim().length > 2) {
            const m = majorMatch[1].trim();
            if (!/^(?:science|arts|business|engineering)$/i.test(m)) {
              current.fieldOfStudy = m;
              current.major = m;
            }
          }
        }
      }
    } else if (!current.degree && !isInst && hasDateRange) {
      const remaining = line.replace(dateRangeRegex, "").trim();
      const cleaned = cleanDegree(remaining);
      if (cleaned && cleaned.length > 2 && !/^(?:graduated|class of)/i.test(cleaned)) {
        current.degree = cleaned;
      }
    }

    const dMatch = line.match(dateRangeRegex);
    if (dMatch) {
      const rawStart = dMatch[1].trim();
      const rawEnd = dMatch[2].trim();
      current.startDate = rawStart;
      current.endDate = rawEnd;

      const startParts = rawStart.match(/^([A-Za-z]{3,9}|[0-9]{1,2})[\s/-]+(19\d{2}|20\d{2})$/);
      if (startParts) {
        current.startMonth = startParts[1];
        current.startYear = startParts[2];
      } else if (/^(19\d{2}|20\d{2})$/.test(rawStart)) {
        current.startYear = rawStart;
      }

      if (/present|current|now/i.test(rawEnd)) {
        current.isCurrent = true;
      } else {
        const endParts = rawEnd.match(/^([A-Za-z]{3,9}|[0-9]{1,2})[\s/-]+(19\d{2}|20\d{2})$/);
        if (endParts) {
          current.endMonth = endParts[1];
          current.endYear = endParts[2];
          current.graduationYear = endParts[2];
        } else {
          const yr = rawEnd.match(/\b(19\d{2}|20\d{2})\b/);
          if (yr) {
            current.endYear = yr[1];
            current.graduationYear = yr[1];
          }
        }
      }
    } else {
      const yMatch = line.match(singleYearRegex);
      if (yMatch && !current.graduationYear) {
        current.graduationYear = yMatch[1];
        if (!current.endYear) current.endYear = yMatch[1];
        if (!current.endDate) current.endDate = yMatch[1];
      }
    }

    // Major / Department / Specialization line
    const mMatch = line.match(
      /(?:major\s+in|major:|field\s+of\s+study:|department(?:\s+of)?:|speciali[zs]ation:)\s*([A-Za-z\s&]+)/i
    );
    if (mMatch && !current.major) {
      const m = mMatch[1].replace(/[.;]+$/, "").trim();
      current.major = m;
      current.fieldOfStudy = m;
    }

    const gMatch = line.match(gpaRegex);
    if (gMatch && !current.gpa) {
      current.gpa = gMatch[1].trim();
    }

    const cMatch = line.match(courseworkRegex);
    if (cMatch && !current.coursework) {
      current.coursework = cMatch[1].replace(/[.;]+$/, "").trim();
    }
  }

  if (current && (current.institution || current.degree)) {
    entries.push(current);
  }

  // Sort entries: highest degree rank first, or most recent graduation year first
  entries.sort((a, b) => {
    const rankDiff = getDegreeRank(b.degree) - getDegreeRank(a.degree);
    if (rankDiff !== 0) return rankDiff;
    const yrA = parseInt(a.graduationYear || a.endDate || "0", 10);
    const yrB = parseInt(b.graduationYear || b.endDate || "0", 10);
    return yrB - yrA;
  });

  return entries;
}

/**
 * Extract skills list
 */
export function extractSkills(
  sections: Record<string, string[]>,
  rawText?: string
): string | undefined {
  const skillItems: string[] = [];

  // 1. From all sections matching SKILL, COMPETENC, TECHNOLOG, EXPERTISE
  const skillKeys = Object.keys(sections).filter(
    (k) =>
      k.includes("SKILL") ||
      k.includes("COMPETENC") ||
      k.includes("TECHNOLOG") ||
      k.includes("EXPERTISE")
  );

  for (const k of skillKeys) {
    const lines = sections[k];
    if (!lines) continue;
    for (const line of lines) {
      if (
        /^(?:dear\b|best regards|our \d{4}|if you['’]re|once you|how to|free resume)/i.test(line)
      ) {
        continue;
      }
      const parts = line
        .replace(/[•●▪■◆★*|]/g, ",")
        .split(/[,;\n]|\s{2,}/)
        .map((s) => s.replace(/([A-Z])\s+([a-z]{3,})/g, "$1$2").trim())
        .filter(
          (s) =>
            s.length > 1 &&
            s.length < 40 &&
            !s.includes("%") &&
            !/^(?:dear|template|seeker|regards)/i.test(s)
        );
      for (const p of parts) {
        if (/\s{2,}|\b(?:Lr|Ps|Ai|Xd|Ae|Figma|HTML|CSS|Blender|Sketchbook)\b/i.test(p)) {
          const sub = p
            .split(/\s+/)
            .map((s) => s.trim())
            .filter(Boolean);
          if (sub.length > 1 && sub.every((w) => w.length < 15)) {
            skillItems.push(...sub);
            continue;
          }
        }
        skillItems.push(p);
      }
    }
  }

  // 2. Extract from summary or "Skilled with...", "Proficient in..."
  if (rawText) {
    const skilledWithMatch = rawText.match(
      /(?:skilled with|proficient in|experienced in|knowledge of)\s+([^.]{1,300})/i
    );
    if (skilledWithMatch) {
      const phrase = skilledWithMatch[1].replace(/\r?\n/g, " ");
      const cleanPhrase = phrase
        .replace(/\(|\)/g, ",")
        .replace(/\band\b/gi, ",")
        .replace(/Adobe Creative Suite|Microsoft Office|web design applications/gi, "");
      const parts = cleanPhrase
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter((s) => s.length > 1 && s.length < 35);
      skillItems.push(...parts);
    }
  }

  // Clean and deduplicate
  const unique = Array.from(
    new Set(
      skillItems
        .map((s) => s.replace(/^[•\-\s]+/, "").trim())
        .filter(
          (s) =>
            s.length > 1 &&
            s.length < 40 &&
            !NAME_BLACKLIST.has(s.toUpperCase()) &&
            !/^(?:dear|job seeker|template|seeker|regards|cover letter)/i.test(s) &&
            !/^\d+$/.test(s)
        )
    )
  );

  return unique.length > 0 ? unique.join(", ") : undefined;
}

/**
 * Extract summary or objective text
 */
export function extractSummary(sections: Record<string, string[]>): string | undefined {
  const summaryKey = Object.keys(sections).find(
    (k) =>
      k.includes("SUMMARY") ||
      k.includes("PROFILE") ||
      k.includes("ABOUT") ||
      k.includes("OBJECTIVE")
  );
  if (summaryKey && sections[summaryKey]) {
    const text = sections[summaryKey].join(" ").replace(/\s+/g, " ").trim();
    if (text.length > 20) return text;
  }

  // Fallback: check header section for summary paragraph
  if (sections["header"]) {
    const candidates = sections["header"].filter(
      (l) =>
        l.length > 40 &&
        !l.includes("@") &&
        !l.includes(".com") &&
        !/^\+?\d/.test(l) &&
        !/^(?:Senior|Lead|Junior|Principal)?\s*(?:Operations|Software|Project|Financial)?\s*(?:Analyst|Engineer|Specialist|Manager|Director|Designer|Developer)\b/i.test(
          l
        )
    );
    if (candidates.length > 0) {
      return candidates.join(" ").replace(/\s+/g, " ").trim();
    }
  }

  return undefined;
}

/**
 * Extract education info
 */
export function extractEducation(sections: Record<string, string[]>): {
  university?: string;
  degree?: string;
  graduationYear?: string;
  educationGpa?: string;
} {
  const entries = extractEducationEntries(sections);
  if (entries.length > 0) {
    const top = entries[0];
    return {
      university: top.institution || top.university,
      degree: top.degree,
      graduationYear: top.graduationYear || top.endDate,
      educationGpa: top.gpa,
    };
  }
  return {};
}

/**
 * Main parse function converting raw resume text into ExtractedResumeFields with detection status
 */
export function parseResumeText(rawText: string): ResumeParseResult {
  const lines = normalizeResumeLines(rawText);
  const sections = extractSections(lines);

  const name = extractCandidateName(lines);
  const email = extractEmail(rawText);
  const phone = extractPhone(rawText);
  const social = extractSocialLinks(rawText);
  const location = extractLocation(rawText, lines);
  const job = extractJobTitleAndCompany(sections, lines);
  const exp = extractExperience(rawText, sections);
  const skills = extractSkills(sections, rawText);
  const summary = extractSummary(sections);
  const edu = extractEducation(sections);
  const eduEntries = extractEducationEntries(sections);
  const salary = extractSalaryAndCtc(rawText);
  const notice = extractNoticePeriod(rawText);
  const relevantExp = extractRelevantExperience(rawText);
  const workEntries = extractWorkExperienceEntries(sections);

  // Experience section raw text
  const expKey = Object.keys(sections).find(
    (k) => k.includes("EXPERIENCE") || k.includes("EMPLOYMENT")
  );
  const workExp = expKey && sections[expKey] ? sections[expKey].join("\n") : undefined;

  // Highest qualification: from explicit text or degree
  const highestQualMatch = rawText.match(
    /\bhighest\s*(?:qualification|degree|education)\s*[:-]?\s*([^\n.;,]{1,50})/i
  );
  const highestQualification = highestQualMatch
    ? highestQualMatch[1].trim()
    : edu.degree || eduEntries[0]?.degree;

  const activeWorkEntry =
    workEntries.find((e) => e.isCurrent) ||
    workEntries.find(
      (e) => e.company && !isLikelyDateString(e.company) && (e.jobTitle || e.role)
    ) ||
    workEntries[0];

  const currentTitle = job.currentTitle || activeWorkEntry?.jobTitle || activeWorkEntry?.role;
  const currentCompany =
    (job.currentCompany && !isLikelyDateString(job.currentCompany)
      ? job.currentCompany
      : undefined) ||
    (activeWorkEntry?.company && !isLikelyDateString(activeWorkEntry.company)
      ? activeWorkEntry.company
      : undefined);

  const primaryEdu = eduEntries[0];
  const university = primaryEdu?.institution || primaryEdu?.university || edu.university;
  const degree = primaryEdu?.degree || edu.degree;
  const major = primaryEdu?.fieldOfStudy || primaryEdu?.major;
  const graduationYear = primaryEdu?.graduationYear || edu.graduationYear;
  const educationGpa = primaryEdu?.gpa || edu.educationGpa;

  const fields: ExtractedResumeFields = {
    fullName: name.fullName,
    firstName: name.firstName,
    middleName: name.middleName,
    lastName: name.lastName,
    email,
    phone,
    street: location.street,
    city: location.city,
    state: location.state,
    country: location.country,
    postalCode: location.postalCode,
    currentAddress: location.currentAddress,
    currentLocation: location.currentLocation,
    linkedin: social.linkedin,
    github: social.github,
    portfolio: social.portfolio,
    currentTitle,
    currentCompany,
    experienceYears: exp.experienceYears,
    experienceMonths: exp.experienceMonths,
    totalExperience: exp.totalExperience,
    relevantExperience: relevantExp,
    noticePeriod: notice,
    currentCtc: salary.currentCtc,
    expectedCtc: salary.expectedCtc,
    salaryCurrency: salary.salaryCurrency,
    salaryPeriod: salary.salaryPeriod,
    skills,
    summary,
    university,
    degree,
    major,
    highestQualification,
    graduationYear,
    educationGpa,
    workExperience: workExp,
    experienceDetails: workExp,
    workExperienceEntries: workEntries.length > 0 ? workEntries : undefined,
    educationEntries: eduEntries.length > 0 ? eduEntries : undefined,
  };

  const detectionStatus = {} as Record<keyof ExtractedResumeFields, FieldDetectionStatus>;
  let detectedCount = 0;

  for (const key of Object.keys(fields) as (keyof ExtractedResumeFields)[]) {
    const val = fields[key];
    const isPresent = Array.isArray(val)
      ? val.length > 0
      : val !== undefined && val !== null && String(val).trim().length > 0;

    if (!isPresent) {
      detectionStatus[key] = "empty";
    } else {
      let isUncertain = false;
      if (key === "phone" && typeof val === "string" && val.replace(/\D/g, "").length < 7) {
        isUncertain = true;
      } else if (
        key === "totalExperience" &&
        !rawText.match(/\b\d+\+?\s*(?:years?|yrs?)\b/i) &&
        !sections[expKey || ""]
      ) {
        isUncertain = true;
      } else if (key === "noticePeriod" && typeof val === "string" && val.length > 30) {
        isUncertain = true;
      }

      if (isUncertain) {
        detectionStatus[key] = "uncertain";
      } else {
        detectionStatus[key] = "detected";
        detectedCount++;
      }
    }
  }

  return {
    fields,
    detectionStatus,
    detectedCount,
    rawText,
  };
}
