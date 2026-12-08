/**
 * Email Finder Compatibility Adapter
 *
 * Provides a clean compatibility boundary between legacy browser/network layers
 * (scripts/emailFinder.js, scripts/background.js, scripts/content.js)
 * and the pure, tested TypeScript email core (src/core/email/*).
 *
 * Pure data transformation only:
 * - NO DOM dependencies (document, window, querySelector)
 * - NO Chrome API dependencies (chrome.runtime, chrome.tabs)
 * - NO Network dependencies (fetch, AbortController)
 */

import type {
  CrawlCandidate,
  CrawlCandidateType,
  CrawlResult,
  EmailCategory,
  EmailCategoryName,
  EmailMatch,
  EmailPriority,
  RankedEmail,
} from "./types.js";
import { cleanEmail, getBaseDomain } from "./normalize.js";
import { extractEmailsFromText } from "./extract.js";
import { categorizeEmail, rankEmails } from "./crawler.js";

// ---------------------------------------------------------------------------
// Legacy Data Types
// ---------------------------------------------------------------------------

/**
 * Raw email match shape as produced by legacy scripts/emailFinder.js and scripts/background.js.
 */
export interface LegacyEmailMatch {
  email: string;
  source: string;
}

/**
 * Legacy category metadata shape produced by categorizeEmail in legacy scripts.
 */
export interface LegacyEmailCategory {
  priority: number;
  category: string;
  label: string;
  tag: string;
}

/**
 * Candidate link object discovered in scripts/emailFinder.js (findCandidateLinks)
 * or scripts/background.js (candidates array).
 */
export interface LegacyCrawlCandidate {
  href: string;
  text?: string;
  type?: string;
  score?: number;
}

/**
 * Fully ranked and categorized email item as returned in the `emails` array of
 * scanAndCrawlWebsite (emailFinder.js) and smartScanWebsite (background.js).
 */
export interface LegacyRankedEmail {
  email: string;
  priority: number;
  category: string;
  label: string;
  tag: string;
  isDomainMatch: boolean;
  sources: string[];
}

/**
 * Response structure returned by background.js CRAWL_URL message handler.
 */
export interface LegacyCrawlUrlResponse {
  emails: LegacyEmailMatch[];
  url?: string;
  html?: string;
  error?: string;
}

/**
 * Master crawl result structure returned to callers (e.g. content.js renderEmailFinderResults).
 */
export interface LegacyCrawlResult {
  domain: string;
  baseDomain?: string;
  total: number;
  emails: LegacyRankedEmail[];
  error?: string;
}

/**
 * Domain-match sort order options:
 * - "domain_first": Domain-matched emails appear first within each priority tier (emailFinder.js & TypeScript core behavior).
 * - "background_inverted": Preserves the inverted sort order found in legacy background.js line 389.
 */
export type DomainMatchSortOrder = "domain_first" | "background_inverted";

// ---------------------------------------------------------------------------
// Conversion Functions: EmailMatch
// ---------------------------------------------------------------------------

/**
 * Converts a TypeScript EmailMatch into the legacy match format.
 */
export function toLegacyEmailMatch(match: EmailMatch): LegacyEmailMatch {
  return {
    email: match.email,
    source: match.source,
  };
}

/**
 * Converts a legacy match into a TypeScript EmailMatch.
 */
export function fromLegacyEmailMatch(legacy: LegacyEmailMatch): EmailMatch {
  return {
    email: legacy.email,
    source: legacy.source || "Page content",
  };
}

/**
 * Converts an array of TypeScript EmailMatch objects into legacy match objects.
 */
export function toLegacyEmailMatches(matches: EmailMatch[]): LegacyEmailMatch[] {
  return matches.map(toLegacyEmailMatch);
}

/**
 * Converts an array of legacy match objects into TypeScript EmailMatch objects.
 */
export function fromLegacyEmailMatches(legacies: LegacyEmailMatch[]): EmailMatch[] {
  return legacies.map(fromLegacyEmailMatch);
}

// ---------------------------------------------------------------------------
// Conversion Functions: RankedEmail
// ---------------------------------------------------------------------------

/**
 * Converts a TypeScript RankedEmail into the legacy ranked shape.
 */
export function toLegacyRankedEmail(ranked: RankedEmail): LegacyRankedEmail {
  return {
    email: ranked.email,
    priority: ranked.priority,
    category: ranked.category,
    label: ranked.label,
    tag: ranked.tag,
    isDomainMatch: ranked.isDomainMatch,
    sources: [...ranked.sources],
  };
}

/**
 * Converts a legacy ranked email into a typed TypeScript RankedEmail.
 * Normalizes priority to 1 | 2 | 3 | 4 and category to EmailCategoryName.
 */
export function fromLegacyRankedEmail(legacy: LegacyRankedEmail): RankedEmail {
  const priority = ([1, 2, 3, 4].includes(legacy.priority) ? legacy.priority : 4) as EmailPriority;

  const validCategories: EmailCategoryName[] = ["careers", "contact", "support", "other"];
  const category = validCategories.includes(legacy.category as EmailCategoryName)
    ? (legacy.category as EmailCategoryName)
    : "other";

  return {
    email: legacy.email,
    priority,
    category,
    label: legacy.label || "General Email",
    tag: legacy.tag || "Direct Contact",
    isDomainMatch: Boolean(legacy.isDomainMatch),
    sources: Array.isArray(legacy.sources) ? [...legacy.sources] : [],
  };
}

/**
 * Converts an array of TypeScript RankedEmail objects into legacy ranked objects.
 */
export function toLegacyRankedEmails(ranked: RankedEmail[]): LegacyRankedEmail[] {
  return ranked.map(toLegacyRankedEmail);
}

/**
 * Converts an array of legacy ranked email objects into TypeScript RankedEmail objects.
 */
export function fromLegacyRankedEmails(legacies: LegacyRankedEmail[]): RankedEmail[] {
  return legacies.map(fromLegacyRankedEmail);
}

// ---------------------------------------------------------------------------
// Conversion Functions: CrawlCandidate
// ---------------------------------------------------------------------------

/**
 * Converts a TypeScript CrawlCandidate into the legacy candidate shape.
 */
export function toLegacyCandidate(candidate: CrawlCandidate): LegacyCrawlCandidate {
  return {
    href: candidate.href,
    text: candidate.text,
    type: candidate.type,
    score: candidate.score,
  };
}

/**
 * Normalizes and converts a legacy candidate into a TypeScript CrawlCandidate.
 * Handles singular 'career' -> 'careers' mapping used in background.js.
 */
export function fromLegacyCandidate(legacy: LegacyCrawlCandidate): CrawlCandidate {
  let type: CrawlCandidateType = "contact";

  if (legacy.type) {
    const rawType = legacy.type.toLowerCase();
    if (rawType === "career" || rawType === "careers") {
      type = "careers";
    } else if (
      [
        "careers",
        "contact",
        "support",
        "about",
        "app_page",
        "subdomain",
        "playstore",
        "ats",
      ].includes(rawType)
    ) {
      type = rawType as CrawlCandidateType;
    }
  }

  return {
    href: legacy.href,
    text: legacy.text || legacy.href,
    type,
    score: typeof legacy.score === "number" ? legacy.score : 50,
  };
}

// ---------------------------------------------------------------------------
// Conversion Functions: CrawlResult
// ---------------------------------------------------------------------------

/**
 * Converts a TypeScript CrawlResult into the legacy crawl result shape.
 */
export function toLegacyCrawlResult(result: CrawlResult): LegacyCrawlResult {
  return {
    domain: result.domain,
    baseDomain: result.baseDomain,
    total: result.total,
    emails: toLegacyRankedEmails(result.emails),
  };
}

/**
 * Converts a legacy crawl result into a TypeScript CrawlResult.
 */
export function fromLegacyCrawlResult(legacy: LegacyCrawlResult): CrawlResult {
  const emails = Array.isArray(legacy.emails) ? fromLegacyRankedEmails(legacy.emails) : [];
  return {
    domain: legacy.domain || "unknown",
    baseDomain: legacy.baseDomain,
    total: typeof legacy.total === "number" ? legacy.total : emails.length,
    emails,
  };
}

// ---------------------------------------------------------------------------
// Ranking & Execution Adapter
// ---------------------------------------------------------------------------

/**
 * Pure adapter function to rank discovered emails into legacy ranked email objects.
 * Supports both standard domain-match-first sorting (emailFinder.js) and the legacy
 * background.js inverted sort ordering.
 *
 * @param discovered       List of discovered email matches.
 * @param currentHostname  Hostname of the crawled website.
 * @param sortOrder        "domain_first" (default) or "background_inverted".
 */
export function rankLegacyEmails(
  discovered: LegacyEmailMatch[],
  currentHostname: string,
  sortOrder: DomainMatchSortOrder = "domain_first"
): LegacyRankedEmail[] {
  const matches = fromLegacyEmailMatches(discovered);

  if (sortOrder === "domain_first") {
    const ranked = rankEmails(matches, currentHostname);
    return toLegacyRankedEmails(ranked);
  }

  // "background_inverted" mode: reproduces legacy background.js sort direction
  // where `b.isDomainMatch ? -1 : 1` puts non-domain matches first
  const baseDomain = getBaseDomain(currentHostname);
  const emailMap = new Map<string, RankedEmail>();

  for (const { email, source } of matches) {
    const cat = categorizeEmail(email, source);
    const isDomainMatch = email.endsWith("@" + baseDomain) || email.endsWith("@" + currentHostname);

    if (!emailMap.has(email)) {
      emailMap.set(email, {
        email,
        ...cat,
        isDomainMatch,
        sources: [source],
      });
    } else {
      const existing = emailMap.get(email)!;
      if (cat.priority < existing.priority) {
        existing.priority = cat.priority;
        existing.category = cat.category;
        existing.label = cat.label;
        existing.tag = cat.tag;
      }
      if (isDomainMatch) existing.isDomainMatch = true;
      if (!existing.sources.includes(source)) {
        existing.sources.push(source);
      }
    }
  }

  const sorted = Array.from(emailMap.values()).sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.isDomainMatch !== b.isDomainMatch) {
      // Legacy background.js line 389 inverted comparison
      return b.isDomainMatch ? -1 : 1;
    }
    return a.email.localeCompare(b.email);
  });

  return toLegacyRankedEmails(sorted);
}

// ---------------------------------------------------------------------------
// Legacy Compatibility Namespace / Class
// ---------------------------------------------------------------------------

/**
 * Adapter class mirroring the public API expectations of scripts/emailFinder.js
 * and scripts/background.js using pure TypeScript core functions.
 */
export class LegacyEmailFinderAdapter {
  /**
   * Cleans and validates an email string.
   */
  static cleanEmail(raw: string): string | null {
    return cleanEmail(raw);
  }

  /**
   * Extracts and deduplicates emails from text or markup.
   */
  static extractEmailsFromText(text: string, sourceLabel = "Page content"): LegacyEmailMatch[] {
    const matches = extractEmailsFromText(text, sourceLabel);
    return toLegacyEmailMatches(matches);
  }

  /**
   * Categorizes an email address according to keyword priority rules.
   */
  static categorizeEmail(email: string, source = ""): LegacyEmailCategory {
    const cat: EmailCategory = categorizeEmail(email, source);
    return {
      priority: cat.priority,
      category: cat.category,
      label: cat.label,
      tag: cat.tag,
    };
  }

  /**
   * Pure deduplication and ranking of discovered emails for a site.
   */
  static rankEmails(
    discovered: LegacyEmailMatch[],
    currentHostname: string,
    sortOrder: DomainMatchSortOrder = "domain_first"
  ): LegacyRankedEmail[] {
    return rankLegacyEmails(discovered, currentHostname, sortOrder);
  }

  /**
   * Builds a legacy crawl result object from a list of ranked emails.
   */
  static buildResult(currentHostname: string, ranked: LegacyRankedEmail[]): LegacyCrawlResult {
    return {
      domain: currentHostname,
      baseDomain: getBaseDomain(currentHostname),
      total: ranked.length,
      emails: ranked,
    };
  }
}
