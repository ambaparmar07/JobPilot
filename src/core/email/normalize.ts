/**
 * Email Normalization - pure functions extracted from emailFinder.js / background.js.
 *
 * These functions are browser-independent and contain no DOM/Chrome API calls.
 * They exactly replicate the normalization behavior of the legacy implementation.
 */

/**
 * File-extension-like strings that are invalid as email TLDs.
 * Matches the INVALID_EXTENSIONS constant in emailFinder.js / background.js verbatim.
 */
export const INVALID_TLD_EXTENSIONS: ReadonlySet<string> = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "svg",
  "webp",
  "ico",
  "css",
  "js",
  "map",
  "ts",
  "tsx",
  "jsx",
  "html",
  "htm",
  "php",
  "json",
  "woff",
  "woff2",
  "ttf",
  "eot",
]);

/**
 * Domains whose emails are treated as false positives and rejected.
 * Matches IGNORED_DOMAINS in emailFinder.js / background.js verbatim.
 *
 * These are legitimate crawler safeguards: placeholder/example domains,
 * infrastructure services (sentry, cloudflare), schema registries (w3.org,
 * schema.org), and CDN providers (gstatic, googleapis) that never belong
 * to a target company.
 */
export const IGNORED_EMAIL_DOMAINS: readonly string[] = [
  "sentry.io",
  "wixpress.com",
  "example.com",
  "domain.com",
  "yourdomain.com",
  "email.com",
  "test.com",
  "cloudflare.com",
  "gravatar.com",
  "github.com",
  "w3.org",
  "schema.org",
  "googleapis.com",
  "gstatic.com",
  "splunkcloud.com",
];

/**
 * Regex used to find raw email-shaped strings in arbitrary text.
 * Intentionally permissive - `cleanEmail` performs the strict filtering.
 * Must be re-created on each call because RegExp with the `g` flag is stateful.
 */
export function createEmailRegex(): RegExp {
  return /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;
}

// Characters to strip from the trailing end of an email candidate.
// Mirrors: /[.,;:)>\]'"]+$/ in legacy code (the ] must be escaped inside [...]).
const TRAILING_PUNCT = /[.,;:)>\]'"]+$/;

// Characters to strip from the leading edge of an email candidate.
// Mirrors: /^[<(['"]+/ in legacy code. Single-quote and double-quote are safe
// without escaping inside a character class; only ] needs escaping.
const LEADING_PUNCT = /^[<(['"]+/;

/**
 * Normalizes and validates a raw email string.
 *
 * Steps (mirrors legacy `cleanEmail` exactly):
 * 1. Trim and lowercase.
 * 2. Strip trailing punctuation: . , ; : ) > ] ' "
 * 3. Strip leading punctuation: < ( [ ' "
 * 4. Reject if length outside [5, 70].
 * 5. Reject if not exactly one "@".
 * 6. Reject if local-part or domain is empty, or domain has no dot.
 * 7. Reject if TLD is a known file extension.
 * 8. Reject if domain matches any IGNORED_EMAIL_DOMAIN (exact match or subdomain).
 *
 * @returns Cleaned lowercase email string, or `null` if invalid.
 */
export function cleanEmail(
  raw: string,
  ignoredDomains: readonly string[] = IGNORED_EMAIL_DOMAINS,
  invalidTlds: ReadonlySet<string> = INVALID_TLD_EXTENSIONS
): string | null {
  if (!raw) return null;

  let email = raw.trim().toLowerCase();
  email = email.replace(TRAILING_PUNCT, "");
  email = email.replace(LEADING_PUNCT, "");

  if (email.length < 5 || email.length > 70) return null;

  const parts = email.split("@");
  if (parts.length !== 2) return null;

  const [user, domain] = parts;
  if (!user || !domain || !domain.includes(".")) return null;

  const domainParts = domain.split(".");
  const tld = domainParts[domainParts.length - 1];
  if (invalidTlds.has(tld)) return null;

  for (const ignored of ignoredDomains) {
    if (domain === ignored || domain.endsWith("." + ignored)) {
      return null;
    }
  }

  return email;
}

/**
 * Strips the `mailto:` prefix and any query string from a raw mailto href value,
 * then passes it through `cleanEmail`.
 *
 * @example
 *   cleanMailtoHref("mailto:hello@example.org?subject=Hi") => null (example.com ignored)
 *   cleanMailtoHref("mailto:jobs@acme.io")                 => "jobs@acme.io"
 */
export function cleanMailtoHref(href: string): string | null {
  const raw = href.replace(/^mailto:/i, "").split("?")[0];
  return cleanEmail(raw);
}

/**
 * Extracts the base domain (last two labels) from a hostname string.
 * Mirrors the `getBaseDomain` function in emailFinder.js / background.js exactly.
 *
 * @example
 *   getBaseDomain("careers.acme.com") => "acme.com"
 *   getBaseDomain("acme.com")         => "acme.com"
 *   getBaseDomain("localhost")        => "localhost"
 */
export function getBaseDomain(hostname: string): string {
  const parts = hostname.toLowerCase().split(".");
  if (parts.length >= 2) {
    return parts.slice(-2).join(".");
  }
  return hostname.toLowerCase();
}
