/**
 * TypeScript Email Finder Runtime Replacement.
 *
 * Reproduces the global API surface exposed by legacy scripts/emailFinder.js:
 * - window.EmailFinder.cleanEmail
 * - window.EmailFinder.extractEmailsFromText
 * - window.EmailFinder.extractFromDOM
 * - window.EmailFinder.findCandidateLinks
 * - window.EmailFinder.categorizeEmail
 * - window.EmailFinder.scanAndCrawlWebsite
 *
 * Uses tested logic from src/core/email/* via legacyAdapter.ts.
 */

import {
  cleanEmail,
  extractEmailsFromText,
  categorizeEmail,
  rankLegacyEmails,
  getBaseDomain,
  CAREER_KEYWORDS,
  CONTACT_KEYWORDS,
  SUPPORT_KEYWORDS,
  type LegacyEmailMatch,
  type LegacyEmailCategory,
  type LegacyCrawlCandidate,
  type LegacyCrawlUrlResponse,
  type LegacyCrawlResult,
} from "../core/email/index.js";

declare global {
  interface Window {
    EmailFinder: typeof EmailFinder;
  }
}

const STRICT_JOB_BOARDS = [
  "jobs.lever.co",
  "boards.greenhouse.io",
  "jobs.ashbyhq.com",
  "apply.workable.com",
  "recruitee.com",
  "bamboohr.com",
  "breezy.hr",
];

/**
 * Extracts emails from document DOM elements: mailto links, meta tags,
 * priority containers (footer, contact, etc.), and body text.
 */
export function extractFromDOM(
  doc: Document = document,
  sourceLabel = "Current page"
): LegacyEmailMatch[] {
  const results: LegacyEmailMatch[] = [];
  if (!doc || typeof doc.querySelectorAll !== "function") return results;

  // 1. Mailto links
  try {
    const mailtoLinks = doc.querySelectorAll('a[href^="mailto:"]');
    mailtoLinks.forEach((a) => {
      try {
        const href = a.getAttribute("href") || "";
        const rawEmail = href.replace(/^mailto:/i, "").split("?")[0];
        const cleaned = cleanEmail(rawEmail);
        if (cleaned && !results.some((r) => r.email === cleaned)) {
          results.push({ email: cleaned, source: `${sourceLabel} (mailto link)` });
        }
      } catch {
        // Ignore invalid mailto link format
      }
    });
  } catch {
    // Ignore querySelectorAll error
  }

  // 2. Meta tags
  try {
    const metaTags = doc.querySelectorAll(
      'meta[name="author"], meta[name="contact"], meta[property="business:contact_data:email"]'
    );
    metaTags.forEach((meta) => {
      const content = meta.getAttribute("content") || "";
      const extracted = extractEmailsFromText(content, `${sourceLabel} (meta tag)`);
      for (const item of extracted) {
        if (!results.some((r) => r.email === item.email)) {
          results.push({ email: item.email, source: item.source });
        }
      }
    });
  } catch {
    // Ignore meta tag query error
  }

  // 3. Scan high-probability sections (footer, address, header, nav, contact)
  try {
    const priorityContainers = doc.querySelectorAll(
      "footer, address, header, nav, .contact, .footer, #footer, #contact"
    );
    priorityContainers.forEach((container) => {
      const text = (container as HTMLElement).innerText || container.textContent || "";
      const extracted = extractEmailsFromText(text, `${sourceLabel} (footer/contact section)`);
      for (const item of extracted) {
        if (!results.some((r) => r.email === item.email)) {
          results.push({ email: item.email, source: item.source });
        }
      }
    });
  } catch {
    // Ignore container query error
  }

  // 4. Scan whole body text
  try {
    if (doc.body) {
      const bodyText = doc.body.innerText || doc.body.textContent || "";
      const extracted = extractEmailsFromText(bodyText, sourceLabel);
      for (const item of extracted) {
        if (!results.some((r) => r.email === item.email)) {
          results.push({ email: item.email, source: item.source });
        }
      }
    }
  } catch {
    // Ignore body text extraction error
  }

  return results;
}

/**
 * Smart Discovery: Finds all internal subpages and external job boards.
 */
export function findCandidateLinks(
  doc: Document = document,
  win: Window = window
): LegacyCrawlCandidate[] {
  if (!win || !win.location) return [];

  const currentOrigin = win.location.origin || "";
  const currentHostname = (win.location.hostname || "").toLowerCase();
  const baseDomain = getBaseDomain(currentHostname);

  if (!doc || typeof doc.querySelectorAll !== "function") return [];

  const links = Array.from(doc.querySelectorAll("a[href]"));

  const careerCandidates: LegacyCrawlCandidate[] = [];
  const contactCandidates: LegacyCrawlCandidate[] = [];
  const supportCandidates: LegacyCrawlCandidate[] = [];
  const aboutCandidates: LegacyCrawlCandidate[] = [];

  const seenUrls = new Set<string>();
  if (win.location.href) {
    seenUrls.add(win.location.href);
  }

  links.forEach((a) => {
    try {
      const rawHref = a.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("javascript:") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      const resolved = new URL(rawHref, win.location.href);
      const resolvedHref = resolved.href;
      if (seenUrls.has(resolvedHref)) return;

      const linkText = ((a as HTMLElement).innerText || a.textContent || "").trim();
      const linkTitle = (a.getAttribute("title") || "").trim();
      const linkAria = (a.getAttribute("aria-label") || "").trim();
      const combinedText =
        `${linkText} ${linkTitle} ${linkAria} ${resolved.pathname}`.toLowerCase();
      const targetHostname = resolved.hostname.toLowerCase();

      const isSameSite =
        targetHostname === currentHostname || targetHostname.endsWith("." + baseDomain);

      // 1. CAREERS / HIRING Link (Score 100)
      const isCareerMatch = CAREER_KEYWORDS.some((kw) => combinedText.includes(kw));
      if (isCareerMatch) {
        seenUrls.add(resolvedHref);
        careerCandidates.push({
          href: resolvedHref,
          text: linkText || "We're hiring",
          type: "careers",
          score: 100,
        });
        return;
      }

      // Strict ATS / Job Boards (Score 95)
      const isStrictJobBoard = STRICT_JOB_BOARDS.some((jd) => targetHostname.includes(jd));
      if (isStrictJobBoard) {
        seenUrls.add(resolvedHref);
        careerCandidates.push({
          href: resolvedHref,
          text: linkText || "Careers Board",
          type: "careers",
          score: 95,
        });
        return;
      }

      // 2. CONTACT Link (Score 80)
      const isContactMatch = CONTACT_KEYWORDS.some((kw) => combinedText.includes(kw));
      if (isContactMatch && isSameSite) {
        seenUrls.add(resolvedHref);
        contactCandidates.push({
          href: resolvedHref,
          text: linkText || "Contact Us",
          type: "contact",
          score: 80,
        });
        return;
      }

      // 3. SUPPORT / HELP Link (Score 70)
      const isSupportMatch = SUPPORT_KEYWORDS.some((kw) => combinedText.includes(kw));
      if (
        isSupportMatch ||
        (isSameSite &&
          (targetHostname.startsWith("help.") || targetHostname.startsWith("support.")))
      ) {
        seenUrls.add(resolvedHref);
        supportCandidates.push({
          href: resolvedHref,
          text: linkText || "Help Center",
          type: "support",
          score: 70,
        });
        return;
      }

      // 4. PLAY STORE App Link (Score 98)
      if (
        targetHostname.includes("play.google.com") &&
        resolved.pathname.includes("/store/apps/details")
      ) {
        seenUrls.add(resolvedHref);
        supportCandidates.push({
          href: resolvedHref,
          text: linkText || "Google Play Store",
          type: "support",
          score: 98,
        });
        return;
      }

      // 5. APP / Mobile landing page (Score 75)
      if (
        isSameSite &&
        (combinedText.includes("app") ||
          combinedText.includes("download") ||
          combinedText.includes("mobile"))
      ) {
        seenUrls.add(resolvedHref);
        contactCandidates.push({
          href: resolvedHref,
          text: linkText || "App Download Page",
          type: "contact",
          score: 75,
        });
        return;
      }

      // 6. ABOUT / TEAM Link (Score 60)
      if (
        isSameSite &&
        (combinedText.includes("about") ||
          combinedText.includes("team") ||
          combinedText.includes("company"))
      ) {
        seenUrls.add(resolvedHref);
        aboutCandidates.push({
          href: resolvedHref,
          text: linkText || "About Us",
          type: "about",
          score: 60,
        });
        return;
      }

      // 7. Brand Subdomains (Score 65)
      if (isSameSite && targetHostname !== currentHostname) {
        seenUrls.add(resolvedHref);
        contactCandidates.push({
          href: resolvedHref,
          text: linkText || `Subdomain (${targetHostname})`,
          type: "contact",
          score: 65,
        });
      }
    } catch {
      // Ignore malformed URL or attribute access error
    }
  });

  // Fallback standard probe URLs if none detected
  const fallbackProbes: LegacyCrawlCandidate[] = [
    { href: `${currentOrigin}/careers`, text: "/careers", type: "careers", score: 50 },
    { href: `${currentOrigin}/jobs`, text: "/jobs", type: "careers", score: 50 },
    { href: `${currentOrigin}/contact`, text: "/contact", type: "contact", score: 40 },
    { href: `${currentOrigin}/contact-us`, text: "/contact-us", type: "contact", score: 40 },
    {
      href: `https://${baseDomain}/`,
      text: `Base Domain (${baseDomain})`,
      type: "contact",
      score: 45,
    },
  ];

  const finalCandidates: LegacyCrawlCandidate[] = [
    ...careerCandidates.slice(0, 4),
    ...supportCandidates.slice(0, 3),
    ...contactCandidates.slice(0, 3),
    ...aboutCandidates.slice(0, 1),
  ];

  if (finalCandidates.length === 0) {
    finalCandidates.push(...fallbackProbes.slice(0, 4));
  }

  return finalCandidates;
}

/**
 * Crawls a candidate URL via background service worker (or fallback fetch).
 */
async function crawlCandidate(candidate: LegacyCrawlCandidate): Promise<LegacyEmailMatch[]> {
  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
    try {
      const response = await new Promise<LegacyCrawlUrlResponse | null>((resolve) => {
        chrome.runtime.sendMessage(
          { action: "CRAWL_URL", url: candidate.href, candidateInfo: candidate },
          (res) => resolve(res)
        );
      });
      if (response && response.emails && response.emails.length > 0) {
        return response.emails;
      }
    } catch {
      // Ignore background message failure
    }
  }

  // Direct fetch fallback for same-origin or CORS-permissive sites
  if (typeof fetch === "function") {
    try {
      const res = await fetch(candidate.href, {
        headers: { Accept: "text/html,application/json" },
      });
      if (res.ok) {
        const text = await res.text();
        const extracted = extractEmailsFromText(text, candidate.text || candidate.href);
        return extracted.map((m) => ({ email: m.email, source: m.source }));
      }
    } catch {
      // Ignore fetch network error
    }
  }

  return [];
}

/**
 * Categorize email using legacy category labels and priorities.
 */
function legacyCategorizeEmail(email: string, source = ""): LegacyEmailCategory {
  const cat = categorizeEmail(email, source);
  return {
    priority: cat.priority,
    category: cat.category,
    label: cat.label,
    tag: cat.tag,
  };
}

/**
 * Master crawl coordinator for website.
 */
export async function scanAndCrawlWebsite(
  progressCallback?: (statusText: string) => void
): Promise<LegacyCrawlResult> {
  if (progressCallback) progressCallback("Scanning current page...");

  const allDiscovered: LegacyEmailMatch[] = [];

  // 1. Current page DOM scan
  if (typeof document !== "undefined") {
    const currentPageEmails = extractFromDOM(document, "Current page");
    allDiscovered.push(...currentPageEmails);
  }

  // 2. Discover candidate links
  const candidateLinks =
    typeof window !== "undefined" && typeof document !== "undefined" ? findCandidateLinks() : [];

  if (candidateLinks.length > 0 && progressCallback) {
    const hiringCount = candidateLinks.filter((c) => c.type === "careers").length;
    progressCallback(
      `Found ${candidateLinks.length} candidate links (${hiringCount} hiring/careers). Crawling now...`
    );
  }

  // 3. Crawl candidates concurrently via background service worker
  const crawlPromises = candidateLinks.map(async (candidate) => {
    try {
      const found = await crawlCandidate(candidate);
      return found;
    } catch {
      return [];
    }
  });

  const crawlResults = await Promise.all(crawlPromises);
  crawlResults.forEach((res) => allDiscovered.push(...res));

  // 4. Deduplicate, categorize, and rank
  const currentHostname =
    typeof window !== "undefined" && window.location
      ? (window.location.hostname || "").toLowerCase()
      : "localhost";

  const ranked = rankLegacyEmails(allDiscovered, currentHostname, "domain_first");

  if (progressCallback) {
    progressCallback(`Done! Found ${ranked.length} email${ranked.length === 1 ? "" : "s"}.`);
  }

  return {
    domain: currentHostname,
    total: ranked.length,
    emails: ranked,
  };
}

/**
 * Global EmailFinder API object matching legacy scripts/emailFinder.js.
 */
export const EmailFinder = {
  cleanEmail(raw: string): string | null {
    return cleanEmail(raw);
  },
  extractEmailsFromText(text: string, sourceLabel = "Page content"): LegacyEmailMatch[] {
    const extracted = extractEmailsFromText(text, sourceLabel);
    return extracted.map((m) => ({ email: m.email, source: m.source }));
  },
  extractFromDOM,
  findCandidateLinks,
  categorizeEmail: legacyCategorizeEmail,
  scanAndCrawlWebsite,
};

// Attach to window and globalThis for classic script and test environments
const globalScope =
  typeof window !== "undefined"
    ? window
    : typeof globalThis !== "undefined"
      ? (globalThis as unknown as Window)
      : undefined;

if (globalScope) {
  globalScope.EmailFinder = EmailFinder;
}
