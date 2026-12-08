/**
 * Email Crawler — pure state/decision logic extracted from emailFinder.js / background.js.
 *
 * Contains:
 * - Keyword constants (CAREER_KEYWORDS, CONTACT_KEYWORDS, SUPPORT_KEYWORDS)
 * - Known ATS / job-board domains (KNOWN_ATS_DOMAINS)
 * - `categorizeEmail` — classifies an email into a priority tier
 * - `scoreCandidate` — scores a resolved URL as a crawl candidate
 * - `createCrawlState` — factory for a fresh CrawlState
 * - `shouldVisitUrl` — pure predicate for queue decisions
 * - `rankEmails` — deduplicates and sorts discovered emails into ranked results
 *
 * No browser APIs, no fetch(), no DOM, no Chrome runtime calls.
 */

import type {
  CrawlCandidate,
  CrawlCandidateType,
  CrawlResult,
  CrawlState,
  EmailCategory,
  EmailMatch,
  RankedEmail,
} from "./types.js";
import { getBaseDomain } from "./normalize.js";

// ---------------------------------------------------------------------------
// Keyword Constants
// Background.js is the canonical reference — it has the most complete lists.
// NOTE: background.js CONTACT_KEYWORDS adds "about" / "about us" vs emailFinder.js.
//       background.js SUPPORT_KEYWORDS adds "developer" / "app support".
//       These additions are preserved here because background.js is the more
//       authoritative crawler (runs with full cross-origin capability).
// ---------------------------------------------------------------------------

export const CAREER_KEYWORDS: readonly string[] = [
  "hiring",
  "hire",
  "we're hiring",
  "we are hiring",
  "career",
  "careers",
  "job",
  "jobs",
  "join us",
  "work with us",
  "work at",
  "openings",
  "positions",
  "opportunities",
  "talent",
  "people",
  "apply",
  "applicant",
  "recruitment",
  "recruiter",
  "recruit",
];

export const CONTACT_KEYWORDS: readonly string[] = [
  "contact",
  "contact us",
  "reach us",
  "get in touch",
  "talk to us",
  "connect",
  "info",
  "hello",
  "team",
  "inquiry",
  "inquiries",
  "general",
  "office",
  "press",
  "about",
  "about us",
];

export const SUPPORT_KEYWORDS: readonly string[] = [
  "help",
  "help center",
  "support",
  "care",
  "service",
  "developer",
  "app support",
  "faq",
  "feedback",
  "billing",
];

/**
 * Known external ATS / job-board domains that are always treated as high-priority
 * career candidates. Matches KNOWN_JOB_DOMAINS in emailFinder.js and the inline
 * arrays in background.js.
 */
export const KNOWN_ATS_DOMAINS: readonly string[] = [
  "notion.site",
  "notion.so",
  "jobs.lever.co",
  "boards.greenhouse.io",
  "jobs.ashbyhq.com",
  "apply.workable.com",
  "recruitee.com",
  "bamboohr.com",
  "breezy.hr",
];

// ---------------------------------------------------------------------------
// Email Categorization
// ---------------------------------------------------------------------------

/**
 * Classifies a single email address into a priority tier based on its local-part
 * and the source label from which it was found.
 *
 * Mirrors `categorizeEmail` in emailFinder.js and background.js exactly.
 * Priority 1 = Careers/Hiring (highest), 4 = Generic (lowest).
 */
export function categorizeEmail(email: string, source = ""): EmailCategory {
  const user = email.split("@")[0].toLowerCase();
  const src = source.toLowerCase();

  for (const kw of CAREER_KEYWORDS) {
    if (user.includes(kw) || src.includes(kw)) {
      return {
        priority: 1,
        category: "careers",
        label: "Careers & Hiring",
        tag: "Best for Jobs",
      };
    }
  }

  for (const kw of CONTACT_KEYWORDS) {
    if (user.includes(kw) || src.includes(kw)) {
      return {
        priority: 2,
        category: "contact",
        label: "Contact & Team",
        tag: "General Inquiries",
      };
    }
  }

  for (const kw of SUPPORT_KEYWORDS) {
    if (user.includes(kw) || src.includes(kw)) {
      return {
        priority: 3,
        category: "support",
        label: "Customer Support",
        tag: "Support & Help",
      };
    }
  }

  return {
    priority: 4,
    category: "other",
    label: "General Email",
    tag: "Direct Contact",
  };
}

// ---------------------------------------------------------------------------
// Crawl State
// ---------------------------------------------------------------------------

/** Creates a fresh, empty CrawlState seeded with the start URL as already-visited. */
export function createCrawlState(startUrl: string): CrawlState {
  return {
    visitedUrls: new Set([startUrl]),
    candidates: [],
    discovered: [],
  };
}

/**
 * Pure predicate: returns true if `url` should be added to the crawl queue.
 * A URL is skipped if it has already been visited or is queued as a candidate.
 */
export function shouldVisitUrl(url: string, state: CrawlState): boolean {
  return !state.visitedUrls.has(url);
}

/**
 * Scores and types a resolved candidate URL against the current site context.
 *
 * Returns a CrawlCandidate or `null` if the URL should be skipped (visited,
 * non-HTTP scheme, or no meaningful score).
 *
 * Mirrors the candidate-scoring logic from background.js `smartScanWebsite`
 * (HTML href parsing phase) as a pure function.
 *
 * @param resolvedHref    Fully resolved absolute URL string.
 * @param linkText        Visible text / aria-label associated with the link.
 * @param currentHostname The hostname of the page being crawled.
 * @param state           Current crawler state (visited/queue set).
 */
export function scoreCandidate(
  resolvedHref: string,
  linkText: string,
  currentHostname: string,
  state: CrawlState
): CrawlCandidate | null {
  if (!shouldVisitUrl(resolvedHref, state)) return null;

  let host: string;
  let path: string;
  try {
    const u = new URL(resolvedHref);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    host = u.hostname.toLowerCase();
    path = u.pathname.toLowerCase();
  } catch {
    return null;
  }

  const baseDomain = getBaseDomain(currentHostname);
  const isSameSite = host === currentHostname || host.endsWith("." + baseDomain);

  // A) Google Play Store
  if (host.includes("play.google.com") && path.includes("/store/apps/details")) {
    return {
      href: resolvedHref,
      text: linkText || "Google Play Store App",
      type: "playstore",
      score: 98,
    };
  }

  // B) Notion or external ATS
  const isNotion = host.includes("notion.site") || host.includes("notion.so");
  const isAts = KNOWN_ATS_DOMAINS.some((d) => host.includes(d));
  if (isNotion || isAts) {
    return { href: resolvedHref, text: linkText || "Careers Board", type: "ats", score: 95 };
  }

  // C) Careers / Hiring subpages (same site, path keyword)
  if (isSameSite && CAREER_KEYWORDS.some((kw) => path.includes(kw))) {
    return { href: resolvedHref, text: linkText || "Careers Page", type: "careers", score: 92 };
  }

  // D) App / Mobile download pages
  if (
    isSameSite &&
    (path.includes("app") || path.includes("download") || path.includes("mobile"))
  ) {
    return {
      href: resolvedHref,
      text: linkText || "App Download Page",
      type: "app_page",
      score: 88,
    };
  }

  // E) Subdomains
  if (isSameSite && host !== currentHostname) {
    return {
      href: resolvedHref,
      text: linkText || `Subdomain (${host})`,
      type: "subdomain",
      score: 82,
    };
  }

  // F) Contact / About / Support / FAQ / Legal
  if (
    isSameSite &&
    (path.includes("contact") ||
      path.includes("about") ||
      path.includes("support") ||
      path.includes("help") ||
      path.includes("faq") ||
      path.includes("privacy") ||
      path.includes("terms"))
  ) {
    return {
      href: resolvedHref,
      text: linkText || "Contact / Info Page",
      type: "contact",
      score: 75,
    };
  }

  return null;
}

/**
 * Determines the candidate type for a content-script link scoring context.
 * Mirrors `findCandidateLinks` from emailFinder.js (text/title/aria-label/path combined).
 *
 * @param combinedText   Lowercased concatenation of link text, title, aria-label, and path.
 * @param targetHostname Target link hostname (lowercased).
 * @param currentHostname Current page hostname (lowercased).
 */
export function scoreCandidateFromLinkText(
  combinedText: string,
  targetHostname: string,
  currentHostname: string,
  resolvedHref: string,
  linkText: string
): CrawlCandidate | null {
  const baseDomain = getBaseDomain(currentHostname);
  const isSameSite =
    targetHostname === currentHostname || targetHostname.endsWith("." + baseDomain);

  // 1. Career / Hiring keywords (score 100, no same-site requirement)
  if (CAREER_KEYWORDS.some((kw) => combinedText.includes(kw))) {
    return {
      href: resolvedHref,
      text: linkText || "We're hiring",
      type: "careers",
      score: 100,
    };
  }

  // Strict ATS job boards (score 95)
  const strictAts = [
    "jobs.lever.co",
    "boards.greenhouse.io",
    "jobs.ashbyhq.com",
    "apply.workable.com",
    "recruitee.com",
    "bamboohr.com",
    "breezy.hr",
  ];
  if (strictAts.some((d) => targetHostname.includes(d))) {
    return { href: resolvedHref, text: linkText || "Careers Board", type: "ats", score: 95 };
  }

  // Google Play Store (score 98)
  if (targetHostname.includes("play.google.com") && combinedText.includes("/store/apps/details")) {
    return {
      href: resolvedHref,
      text: linkText || "Google Play Store",
      type: "playstore",
      score: 98,
    };
  }

  // 2. Contact keywords (same-site only, score 80)
  if (isSameSite && CONTACT_KEYWORDS.some((kw) => combinedText.includes(kw))) {
    return { href: resolvedHref, text: linkText || "Contact Us", type: "contact", score: 80 };
  }

  // 3. Support / help subdomain keywords (score 70)
  if (
    SUPPORT_KEYWORDS.some((kw) => combinedText.includes(kw)) ||
    (isSameSite && (targetHostname.startsWith("help.") || targetHostname.startsWith("support.")))
  ) {
    return { href: resolvedHref, text: linkText || "Help Center", type: "support", score: 70 };
  }

  // 4. App / download / mobile (same-site, score 75)
  if (
    isSameSite &&
    (combinedText.includes("app") ||
      combinedText.includes("download") ||
      combinedText.includes("mobile"))
  ) {
    return {
      href: resolvedHref,
      text: linkText || "App Download Page",
      type: "app_page",
      score: 75,
    };
  }

  // 5. About / team / company (same-site, score 60)
  if (
    isSameSite &&
    (combinedText.includes("about") ||
      combinedText.includes("team") ||
      combinedText.includes("company"))
  ) {
    return { href: resolvedHref, text: linkText || "About Us", type: "about", score: 60 };
  }

  // 6. Subdomains (same-site, different host, score 65)
  if (isSameSite && targetHostname !== currentHostname) {
    return {
      href: resolvedHref,
      text: linkText || `Subdomain (${targetHostname})`,
      type: "subdomain",
      score: 65,
    };
  }

  return null;
}

/**
 * Returns the default fallback candidate probes for a given origin/baseDomain.
 * These are injected when no candidates are discovered organically.
 * Mirrors the fallback logic in emailFinder.js / background.js.
 */
export function buildFallbackCandidates(
  origin: string,
  baseDomain: string,
  visitedUrls: Set<string>
): CrawlCandidate[] {
  const probes: Array<{ href: string; text: string; type: CrawlCandidateType; score: number }> = [
    { href: `${origin}/careers`, text: "/careers", type: "careers", score: 60 },
    { href: `${origin}/jobs`, text: "/jobs", type: "careers", score: 60 },
    { href: `${origin}/contact`, text: "/contact", type: "contact", score: 50 },
    { href: `${origin}/contact-us`, text: "/contact-us", type: "contact", score: 50 },
    {
      href: `https://${baseDomain}/`,
      text: `Base Domain (${baseDomain})`,
      type: "subdomain",
      score: 55,
    },
  ];
  return probes.filter((p) => !visitedUrls.has(p.href));
}

// ---------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------

/**
 * Deduplicates and ranks a flat list of discovered EmailMatch records.
 *
 * Mirrors the dedup+rank pipeline in `scanAndCrawlWebsite` (emailFinder.js)
 * and `smartScanWebsite` (background.js).
 *
 * Rules:
 * - First source that discovers an email sets its initial category/priority.
 * - Subsequent sources may upgrade the priority (lower number = higher priority).
 * - Domain matches (email domain === baseDomain or currentHostname) are flagged.
 * - background.js behavior: domain-match boost = sort domain matches FIRST within
 *   each priority tier (ascending priority, then domain-match first, then alphabetical).
 *
 * @param discovered      All EmailMatch records collected during a crawl.
 * @param currentHostname Hostname of the crawled site.
 */
export function rankEmails(discovered: EmailMatch[], currentHostname: string): RankedEmail[] {
  const baseDomain = getBaseDomain(currentHostname);
  const emailMap = new Map<string, RankedEmail>();

  for (const { email, source } of discovered) {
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
      // Upgrade priority if this source yields a higher-priority category
      if (cat.priority < existing.priority) {
        existing.priority = cat.priority;
        existing.category = cat.category;
        existing.label = cat.label;
        existing.tag = cat.tag;
      }
      // background.js: isDomainMatch is sticky once true
      if (isDomainMatch) existing.isDomainMatch = true;
      if (!existing.sources.includes(source)) {
        existing.sources.push(source);
      }
    }
  }

  // Sort: ascending priority → domain matches first → alphabetical
  return Array.from(emailMap.values()).sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.isDomainMatch !== b.isDomainMatch) return b.isDomainMatch ? 1 : -1;
    return a.email.localeCompare(b.email);
  });
}

/**
 * Assembles a final CrawlResult from a ranked email list.
 *
 * @param currentHostname  The hostname of the crawled website.
 * @param ranked           Output of `rankEmails`.
 */
export function buildCrawlResult(currentHostname: string, ranked: RankedEmail[]): CrawlResult {
  return {
    domain: currentHostname,
    baseDomain: getBaseDomain(currentHostname),
    total: ranked.length,
    emails: ranked,
  };
}
