export type EmailPriority = 1 | 2 | 3 | 4;
export type EmailCategoryName = "careers" | "contact" | "support" | "other";

/** The result of categorizing a single email address by user-part and source context. */
export interface EmailCategory {
  priority: EmailPriority;
  category: EmailCategoryName;
  label: string;
  tag: string;
}

/**
 * A raw email discovered during extraction from text or HTML.
 * `source` is a human-readable label describing where it came from
 * (e.g. "Current page (mailto link)", "Notion Careers").
 */
export interface EmailMatch {
  email: string;
  source: string;
}

/** A fully ranked, deduplicated email result as returned by the crawler. */
export interface RankedEmail extends EmailCategory {
  email: string;
  /** True when the email domain matches the crawled site's base domain. */
  isDomainMatch: boolean;
  /** All sources from which this email was discovered (accumulated during dedup). */
  sources: string[];
}

/** The type of page a CrawlCandidate represents. */
export type CrawlCandidateType =
  "careers" | "contact" | "support" | "about" | "app_page" | "subdomain" | "playstore" | "ats";

/** A scored candidate URL to crawl for email addresses. */
export interface CrawlCandidate {
  href: string;
  text: string;
  type: CrawlCandidateType;
  score: number;
}

/** Configuration constants for the email crawler. All fields mirror legacy behavior. */
export interface CrawlConfig {
  /** Maximum number of candidate URLs to crawl concurrently. */
  maxCandidates: number;
  /** Domains whose email addresses are always rejected (false positives). */
  ignoredDomains: readonly string[];
  /** File extensions that are invalid as email TLDs. */
  invalidTldExtensions: readonly string[];
  /** Keywords used to classify emails/pages as careers/hiring. */
  careerKeywords: readonly string[];
  /** Keywords used to classify emails/pages as contact/info. */
  contactKeywords: readonly string[];
  /** Keywords used to classify emails/pages as customer support. */
  supportKeywords: readonly string[];
  /** Known external ATS/job-board domains to crawl as career candidates. */
  knownAtsDomains: readonly string[];
}

/** Mutable state managed by the pure crawler logic between steps. */
export interface CrawlState {
  visitedUrls: Set<string>;
  candidates: CrawlCandidate[];
  discovered: EmailMatch[];
}

/** The final result returned after a full crawl of a website. */
export interface CrawlResult {
  domain: string;
  baseDomain?: string;
  total: number;
  emails: RankedEmail[];
}
