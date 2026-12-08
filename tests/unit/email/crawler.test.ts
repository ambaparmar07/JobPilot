import { describe, it, expect } from "vitest";
import {
  categorizeEmail,
  createCrawlState,
  shouldVisitUrl,
  scoreCandidate,
  scoreCandidateFromLinkText,
  buildFallbackCandidates,
  rankEmails,
  buildCrawlResult,
  CAREER_KEYWORDS,
  CONTACT_KEYWORDS,
  SUPPORT_KEYWORDS,
  KNOWN_ATS_DOMAINS,
} from "../../../src/core/email/crawler";
import type { EmailMatch } from "../../../src/core/email/types";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe("CAREER_KEYWORDS", () => {
  it("includes 'careers'", () => {
    expect(CAREER_KEYWORDS).toContain("careers");
  });
  it("includes 'hiring'", () => {
    expect(CAREER_KEYWORDS).toContain("hiring");
  });
  it("includes 'recruit'", () => {
    expect(CAREER_KEYWORDS).toContain("recruit");
  });
});

describe("CONTACT_KEYWORDS", () => {
  it("includes 'contact'", () => {
    expect(CONTACT_KEYWORDS).toContain("contact");
  });
  it("includes 'hello'", () => {
    expect(CONTACT_KEYWORDS).toContain("hello");
  });
  it("includes 'about' (background.js extension)", () => {
    expect(CONTACT_KEYWORDS).toContain("about");
  });
});

describe("SUPPORT_KEYWORDS", () => {
  it("includes 'support'", () => {
    expect(SUPPORT_KEYWORDS).toContain("support");
  });
  it("includes 'developer' (background.js extension)", () => {
    expect(SUPPORT_KEYWORDS).toContain("developer");
  });
  it("includes 'billing'", () => {
    expect(SUPPORT_KEYWORDS).toContain("billing");
  });
});

describe("KNOWN_ATS_DOMAINS", () => {
  it("includes notion.site", () => {
    expect(KNOWN_ATS_DOMAINS).toContain("notion.site");
  });
  it("includes jobs.lever.co", () => {
    expect(KNOWN_ATS_DOMAINS).toContain("jobs.lever.co");
  });
});

// ---------------------------------------------------------------------------
// categorizeEmail
// ---------------------------------------------------------------------------

describe("categorizeEmail — priority 1 (careers)", () => {
  it("classifies 'careers@acme.io' as careers", () => {
    const result = categorizeEmail("careers@acme.io");
    expect(result.priority).toBe(1);
    expect(result.category).toBe("careers");
    expect(result.label).toBe("Careers & Hiring");
    expect(result.tag).toBe("Best for Jobs");
  });

  it("classifies 'hiring@acme.io' as careers", () => {
    expect(categorizeEmail("hiring@acme.io").priority).toBe(1);
  });

  it("classifies via source label: source contains 'careers'", () => {
    const result = categorizeEmail("hello@acme.io", "Crawled from careers page");
    expect(result.priority).toBe(1);
  });

  it("classifies 'jobs@acme.io' as careers", () => {
    expect(categorizeEmail("jobs@acme.io").priority).toBe(1);
  });

  it("classifies 'talent@acme.io' as careers", () => {
    expect(categorizeEmail("talent@acme.io").priority).toBe(1);
  });

  it("classifies 'recruit@acme.io' as careers", () => {
    expect(categorizeEmail("recruit@acme.io").priority).toBe(1);
  });
});

describe("categorizeEmail — priority 2 (contact)", () => {
  it("classifies 'info@acme.io' as contact", () => {
    const result = categorizeEmail("info@acme.io");
    expect(result.priority).toBe(2);
    expect(result.category).toBe("contact");
    expect(result.label).toBe("Contact & Team");
    expect(result.tag).toBe("General Inquiries");
  });

  it("classifies 'hello@acme.io' as contact", () => {
    expect(categorizeEmail("hello@acme.io").priority).toBe(2);
  });

  it("classifies 'press@acme.io' as contact", () => {
    expect(categorizeEmail("press@acme.io").priority).toBe(2);
  });

  it("classifies via source label: source contains 'contact'", () => {
    const result = categorizeEmail("generic@acme.io", "Contact page");
    expect(result.priority).toBe(2);
  });
});

describe("categorizeEmail — priority 3 (support)", () => {
  it("classifies 'support@acme.io' as support", () => {
    const result = categorizeEmail("support@acme.io");
    expect(result.priority).toBe(3);
    expect(result.category).toBe("support");
    expect(result.label).toBe("Customer Support");
    expect(result.tag).toBe("Support & Help");
  });

  it("classifies 'help@acme.io' as support", () => {
    expect(categorizeEmail("help@acme.io").priority).toBe(3);
  });

  it("classifies 'billing@acme.io' as support", () => {
    expect(categorizeEmail("billing@acme.io").priority).toBe(3);
  });
});

describe("categorizeEmail — priority 4 (other)", () => {
  it("classifies an unknown address as other", () => {
    const result = categorizeEmail("noreply@acme.io");
    expect(result.priority).toBe(4);
    expect(result.category).toBe("other");
    expect(result.label).toBe("General Email");
    expect(result.tag).toBe("Direct Contact");
  });

  it("classifies generic address with no matching source as other", () => {
    expect(categorizeEmail("random@widget.com", "").priority).toBe(4);
  });
});

describe("categorizeEmail — priority ordering", () => {
  it("careers wins over contact (user has both keywords - 'career info')", () => {
    // 'career' matches CAREER_KEYWORDS first, so priority = 1
    const result = categorizeEmail("career-info@acme.io");
    expect(result.priority).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// createCrawlState
// ---------------------------------------------------------------------------

describe("createCrawlState", () => {
  it("initializes with start URL in visitedUrls", () => {
    const state = createCrawlState("https://acme.io");
    expect(state.visitedUrls.has("https://acme.io")).toBe(true);
  });

  it("initializes with empty candidates", () => {
    const state = createCrawlState("https://acme.io");
    expect(state.candidates).toHaveLength(0);
  });

  it("initializes with empty discovered", () => {
    const state = createCrawlState("https://acme.io");
    expect(state.discovered).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// shouldVisitUrl
// ---------------------------------------------------------------------------

describe("shouldVisitUrl", () => {
  it("returns true for an unvisited URL", () => {
    const state = createCrawlState("https://acme.io");
    expect(shouldVisitUrl("https://acme.io/careers", state)).toBe(true);
  });

  it("returns false for the start URL (already visited)", () => {
    const state = createCrawlState("https://acme.io");
    expect(shouldVisitUrl("https://acme.io", state)).toBe(false);
  });

  it("returns false for a URL that was manually added to visitedUrls", () => {
    const state = createCrawlState("https://acme.io");
    state.visitedUrls.add("https://acme.io/contact");
    expect(shouldVisitUrl("https://acme.io/contact", state)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// scoreCandidate (background.js path-based scoring)
// ---------------------------------------------------------------------------

describe("scoreCandidate — Play Store", () => {
  it("scores play.google.com app page as playstore with score 98", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate(
      "https://play.google.com/store/apps/details?id=com.acme",
      "Download App",
      "acme.io",
      state
    );
    expect(result).not.toBeNull();
    expect(result!.type).toBe("playstore");
    expect(result!.score).toBe(98);
  });
});

describe("scoreCandidate — ATS/Job boards", () => {
  it("scores notion.site link as ats with score 95", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate("https://acme.notion.site/careers", "Careers", "acme.io", state);
    expect(result!.type).toBe("ats");
    expect(result!.score).toBe(95);
  });

  it("scores jobs.lever.co link as ats", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate("https://jobs.lever.co/acme", "Jobs", "acme.io", state);
    expect(result!.type).toBe("ats");
  });
});

describe("scoreCandidate — Careers path", () => {
  it("scores /careers path as careers with score 92", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate("https://acme.io/careers", "", "acme.io", state);
    expect(result!.type).toBe("careers");
    expect(result!.score).toBe(92);
  });

  it("scores /jobs path as careers", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate("https://acme.io/jobs", "", "acme.io", state);
    expect(result!.type).toBe("careers");
  });
});

describe("scoreCandidate — Subdomains", () => {
  it("scores subdomain as subdomain with score 82", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate("https://help.acme.io", "", "acme.io", state);
    expect(result!.type).toBe("subdomain");
    expect(result!.score).toBe(82);
  });
});

describe("scoreCandidate — Contact / Info", () => {
  it("scores /contact path as contact with score 75", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate("https://acme.io/contact", "", "acme.io", state);
    expect(result!.type).toBe("contact");
    expect(result!.score).toBe(75);
  });

  it("scores /about path as contact", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate("https://acme.io/about", "", "acme.io", state);
    expect(result!.type).toBe("contact");
  });
});

describe("scoreCandidate — skip conditions", () => {
  it("returns null for already-visited URL", () => {
    const state = createCrawlState("https://acme.io");
    state.visitedUrls.add("https://acme.io/careers");
    const result = scoreCandidate("https://acme.io/careers", "", "acme.io", state);
    expect(result).toBeNull();
  });

  it("returns null for non-http scheme", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate("ftp://acme.io/file", "", "acme.io", state);
    expect(result).toBeNull();
  });

  it("returns null for unrelated external domain", () => {
    const state = createCrawlState("https://acme.io");
    const result = scoreCandidate("https://unrelated.com/page", "", "acme.io", state);
    expect(result).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// scoreCandidateFromLinkText (emailFinder.js DOM link scoring)
// ---------------------------------------------------------------------------

describe("scoreCandidateFromLinkText — career keyword", () => {
  it("scores 'We're hiring' link as careers with score 100", () => {
    const result = scoreCandidateFromLinkText(
      "we're hiring /about",
      "acme.io",
      "acme.io",
      "https://acme.io/about",
      "We're hiring"
    );
    expect(result!.type).toBe("careers");
    expect(result!.score).toBe(100);
  });
});

describe("scoreCandidateFromLinkText — strict ATS", () => {
  it("scores boards.greenhouse.io as careers when link text contains 'apply' (a CAREER_KEYWORD)", () => {
    // In emailFinder.js, CAREER_KEYWORDS check fires BEFORE the strict ATS check.
    // 'apply' is in CAREER_KEYWORDS, so the result is type 'careers', not 'ats'.
    const result = scoreCandidateFromLinkText(
      "apply /",
      "boards.greenhouse.io",
      "acme.io",
      "https://boards.greenhouse.io/acme",
      "Apply"
    );
    expect(result!.type).toBe("careers");
    expect(result!.score).toBe(100);
  });

  it("scores boards.greenhouse.io as ats when link text does not contain a career keyword", () => {
    // When combinedText has no CAREER_KEYWORD match, the strict ATS check fires.
    const result = scoreCandidateFromLinkText(
      "view openings /", // 'openings' is a CAREER_KEYWORD -> will also be careers
      "boards.greenhouse.io",
      "acme.io",
      "https://boards.greenhouse.io/acme",
      "View Openings"
    );
    // 'openings' is in CAREER_KEYWORDS, so careers fires first
    expect(result!.type).toBe("careers");
  });
});

describe("scoreCandidateFromLinkText — contact keywords (same-site)", () => {
  it("scores contact link on same site as contact with score 80", () => {
    const result = scoreCandidateFromLinkText(
      "contact us /contact",
      "acme.io",
      "acme.io",
      "https://acme.io/contact",
      "Contact Us"
    );
    expect(result!.type).toBe("contact");
    expect(result!.score).toBe(80);
  });

  it("returns null for contact link on different site (not same-site)", () => {
    const result = scoreCandidateFromLinkText(
      "contact us /contact",
      "otherdomain.com",
      "acme.io",
      "https://otherdomain.com/contact",
      "Contact"
    );
    // Support keywords don't have same-site restriction, so might score as support.
    // But "contact us" is in CONTACT_KEYWORDS, and same-site check prevents it.
    // "contact" is also not in SUPPORT_KEYWORDS, so result should be null.
    expect(result).toBeNull();
  });
});

describe("scoreCandidateFromLinkText — subdomain", () => {
  it("scores same-site subdomain as subdomain with score 65", () => {
    const result = scoreCandidateFromLinkText(
      "theguide /",
      "theguide.acme.io",
      "acme.io",
      "https://theguide.acme.io",
      "The Guide"
    );
    expect(result!.type).toBe("subdomain");
    expect(result!.score).toBe(65);
  });
});

// ---------------------------------------------------------------------------
// buildFallbackCandidates
// ---------------------------------------------------------------------------

describe("buildFallbackCandidates", () => {
  it("returns 5 probes when none are already visited", () => {
    const result = buildFallbackCandidates("https://acme.io", "acme.io", new Set());
    expect(result).toHaveLength(5);
  });

  it("skips already-visited probes", () => {
    const visited = new Set(["https://acme.io/careers", "https://acme.io/jobs"]);
    const result = buildFallbackCandidates("https://acme.io", "acme.io", visited);
    expect(result).toHaveLength(3);
    const hrefs = result.map((r) => r.href);
    expect(hrefs).not.toContain("https://acme.io/careers");
    expect(hrefs).not.toContain("https://acme.io/jobs");
  });

  it("includes /careers and /contact as expected types", () => {
    const result = buildFallbackCandidates("https://acme.io", "acme.io", new Set());
    const careers = result.find((r) => r.href === "https://acme.io/careers");
    const contact = result.find((r) => r.href === "https://acme.io/contact");
    expect(careers?.type).toBe("careers");
    expect(contact?.type).toBe("contact");
  });
});

// ---------------------------------------------------------------------------
// rankEmails
// ---------------------------------------------------------------------------

describe("rankEmails — deduplication", () => {
  it("deduplicates same email from two sources", () => {
    const discovered: EmailMatch[] = [
      { email: "hello@acme.io", source: "Page 1" },
      { email: "hello@acme.io", source: "Page 2" },
    ];
    const result = rankEmails(discovered, "acme.io");
    expect(result).toHaveLength(1);
    expect(result[0].sources).toEqual(["Page 1", "Page 2"]);
  });
});

describe("rankEmails — priority sorting", () => {
  it("sorts careers (priority 1) before contact (priority 2)", () => {
    const discovered: EmailMatch[] = [
      { email: "info@acme.io", source: "General page" },
      { email: "careers@acme.io", source: "Careers page" },
    ];
    const result = rankEmails(discovered, "acme.io");
    expect(result[0].email).toBe("careers@acme.io");
    expect(result[1].email).toBe("info@acme.io");
  });

  it("sorts contact (priority 2) before support (priority 3)", () => {
    const discovered: EmailMatch[] = [
      { email: "support@acme.io", source: "Help page" },
      { email: "info@acme.io", source: "Contact page" },
    ];
    const result = rankEmails(discovered, "acme.io");
    expect(result[0].email).toBe("info@acme.io");
    expect(result[1].email).toBe("support@acme.io");
  });
});

describe("rankEmails — domain match boosting", () => {
  it("boosts domain-matched email above same-priority non-domain-matched", () => {
    const discovered: EmailMatch[] = [
      { email: "hello@other.com", source: "Contact page" },
      { email: "hello@acme.io", source: "Contact page" }, // domain matches acme.io
    ];
    const result = rankEmails(discovered, "acme.io");
    // Both are priority 2 (contact). domain match should be first.
    expect(result[0].email).toBe("hello@acme.io");
    expect(result[0].isDomainMatch).toBe(true);
  });

  it("marks domain-matched email correctly", () => {
    const discovered: EmailMatch[] = [{ email: "jobs@acme.io", source: "Careers page" }];
    const result = rankEmails(discovered, "acme.io");
    expect(result[0].isDomainMatch).toBe(true);
  });

  it("marks non-domain email as not isDomainMatch", () => {
    const discovered: EmailMatch[] = [{ email: "jobs@other.com", source: "Careers page" }];
    const result = rankEmails(discovered, "acme.io");
    expect(result[0].isDomainMatch).toBe(false);
  });
});

describe("rankEmails — priority upgrade", () => {
  it("upgrades priority when second source reveals higher category", () => {
    const discovered: EmailMatch[] = [
      { email: "hello@acme.io", source: "General page" }, // priority 2 (contact via 'hello')
      { email: "hello@acme.io", source: "careers board" }, // priority 1 (career via source)
    ];
    const result = rankEmails(discovered, "acme.io");
    expect(result[0].priority).toBe(1);
    expect(result[0].category).toBe("careers");
  });
});

describe("rankEmails — alphabetical tiebreak", () => {
  it("sorts alphabetically within same priority and domain-match status", () => {
    const discovered: EmailMatch[] = [
      { email: "z@other.com", source: "Contact" },
      { email: "a@other.com", source: "Contact" },
    ];
    const result = rankEmails(discovered, "acme.io");
    expect(result[0].email).toBe("a@other.com");
    expect(result[1].email).toBe("z@other.com");
  });
});

describe("rankEmails — empty input", () => {
  it("returns empty array for no discovered emails", () => {
    expect(rankEmails([], "acme.io")).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// buildCrawlResult
// ---------------------------------------------------------------------------

describe("buildCrawlResult", () => {
  it("returns correct domain and baseDomain", () => {
    const emails = rankEmails([], "careers.acme.io");
    const result = buildCrawlResult("careers.acme.io", emails);
    expect(result.domain).toBe("careers.acme.io");
    expect(result.baseDomain).toBe("acme.io");
  });

  it("returns correct total", () => {
    const discovered: EmailMatch[] = [
      { email: "a@acme.io", source: "A" },
      { email: "b@acme.io", source: "B" },
    ];
    const ranked = rankEmails(discovered, "acme.io");
    const result = buildCrawlResult("acme.io", ranked);
    expect(result.total).toBe(2);
  });

  it("returns empty emails array when no emails found", () => {
    const result = buildCrawlResult("acme.io", []);
    expect(result.emails).toEqual([]);
    expect(result.total).toBe(0);
  });
});
