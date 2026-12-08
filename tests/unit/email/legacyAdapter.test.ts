import { describe, it, expect } from "vitest";
import {
  toLegacyEmailMatch,
  fromLegacyEmailMatch,
  toLegacyEmailMatches,
  fromLegacyEmailMatches,
  toLegacyRankedEmail,
  fromLegacyRankedEmail,
  toLegacyRankedEmails,
  fromLegacyRankedEmails,
  toLegacyCandidate,
  fromLegacyCandidate,
  toLegacyCrawlResult,
  fromLegacyCrawlResult,
  rankLegacyEmails,
  LegacyEmailFinderAdapter,
  LegacyEmailMatch,
  LegacyRankedEmail,
  LegacyCrawlCandidate,
  LegacyCrawlResult,
} from "../../../src/core/email/legacyAdapter.js";
import type {
  EmailMatch,
  RankedEmail,
  CrawlCandidate,
  CrawlResult,
} from "../../../src/core/email/types.js";

describe("Email Finder Compatibility Adapter", () => {
  // ---------------------------------------------------------------------------
  // 1. Plain extracted email conversion
  // ---------------------------------------------------------------------------
  describe("1. Plain extracted email conversion", () => {
    it("converts TypeScript EmailMatch to LegacyEmailMatch and vice versa", () => {
      const match: EmailMatch = {
        email: "jobs@acmecorp.com",
        source: "Page content",
      };

      const legacy = toLegacyEmailMatch(match);
      expect(legacy).toEqual({
        email: "jobs@acmecorp.com",
        source: "Page content",
      });

      const roundTrip = fromLegacyEmailMatch(legacy);
      expect(roundTrip).toEqual(match);
    });

    it("handles batch conversion of EmailMatch arrays", () => {
      const matches: EmailMatch[] = [
        { email: "team@acme.com", source: "Header" },
        { email: "careers@acme.com", source: "Footer" },
      ];
      const legacies = toLegacyEmailMatches(matches);
      expect(legacies).toHaveLength(2);
      expect(legacies[0].email).toBe("team@acme.com");

      const back = fromLegacyEmailMatches(legacies);
      expect(back).toEqual(matches);
    });

    it("defaults empty source when converting legacy match", () => {
      const legacy: LegacyEmailMatch = {
        email: "contact@acme.com",
        source: "",
      };
      const match = fromLegacyEmailMatch(legacy);
      expect(match.source).toBe("Page content");
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Mailto email conversion
  // ---------------------------------------------------------------------------
  describe("2. Mailto email conversion", () => {
    it("preserves mailto source label annotations", () => {
      const legacy: LegacyEmailMatch = {
        email: "hr@company.com",
        source: "Current page (mailto link)",
      };
      const match = fromLegacyEmailMatch(legacy);
      expect(match.source).toBe("Current page (mailto link)");

      const back = toLegacyEmailMatch(match);
      expect(back.source).toBe("Current page (mailto link)");
    });

    it("extracts and converts mailto href strings through adapter", () => {
      const raw = "mailto:recruiting@startup.io?subject=Job%20Application";
      const cleaned = LegacyEmailFinderAdapter.cleanEmail(
        raw.replace(/^mailto:/i, "").split("?")[0]
      );
      expect(cleaned).toBe("recruiting@startup.io");
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Duplicate email handling
  // ---------------------------------------------------------------------------
  describe("3. Duplicate email handling", () => {
    it("deduplicates multiple matches and preserves multiple source labels", () => {
      const discovered: LegacyEmailMatch[] = [
        { email: "careers@company.com", source: "Header" },
        { email: "careers@company.com", source: "Footer" },
        { email: "careers@company.com", source: "Current page (mailto link)" },
      ];

      const ranked = rankLegacyEmails(discovered, "company.com");
      expect(ranked).toHaveLength(1);
      expect(ranked[0].email).toBe("careers@company.com");
      expect(ranked[0].sources).toEqual(["Header", "Footer", "Current page (mailto link)"]);
    });

    it("upgrades priority when a subsequent duplicate has higher priority", () => {
      const discovered: LegacyEmailMatch[] = [
        { email: "hiring@company.com", source: "Contact Us" }, // priority 2 based on source
        { email: "hiring@company.com", source: "Careers Page" }, // priority 1
      ];

      const ranked = rankLegacyEmails(discovered, "company.com");
      expect(ranked).toHaveLength(1);
      expect(ranked[0].priority).toBe(1);
      expect(ranked[0].category).toBe("careers");
      expect(ranked[0].sources).toHaveLength(2);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Email category conversion
  // ---------------------------------------------------------------------------
  describe("4. Email category conversion", () => {
    it("categorizes careers/hiring emails (Priority 1)", () => {
      const cat = LegacyEmailFinderAdapter.categorizeEmail("talent@company.com");
      expect(cat.priority).toBe(1);
      expect(cat.category).toBe("careers");
      expect(cat.label).toBe("Careers & Hiring");
      expect(cat.tag).toBe("Best for Jobs");
    });

    it("categorizes contact/info emails (Priority 2)", () => {
      const cat = LegacyEmailFinderAdapter.categorizeEmail("hello@company.com");
      expect(cat.priority).toBe(2);
      expect(cat.category).toBe("contact");
      expect(cat.label).toBe("Contact & Team");
      expect(cat.tag).toBe("General Inquiries");
    });

    it("categorizes support/help emails (Priority 3)", () => {
      const cat = LegacyEmailFinderAdapter.categorizeEmail("support@company.com");
      expect(cat.priority).toBe(3);
      expect(cat.category).toBe("support");
      expect(cat.label).toBe("Customer Support");
      expect(cat.tag).toBe("Support & Help");
    });

    it("categorizes unrecognized emails as other (Priority 4)", () => {
      const cat = LegacyEmailFinderAdapter.categorizeEmail("random.employee@company.com");
      expect(cat.priority).toBe(4);
      expect(cat.category).toBe("other");
      expect(cat.label).toBe("General Email");
      expect(cat.tag).toBe("Direct Contact");
    });

    it("normalizes unknown category values to 'other' in fromLegacyRankedEmail", () => {
      const legacy: LegacyRankedEmail = {
        email: "test@company.com",
        priority: 99,
        category: "unknown_weird_category",
        label: "",
        tag: "",
        isDomainMatch: false,
        sources: [],
      };

      const converted = fromLegacyRankedEmail(legacy);
      expect(converted.priority).toBe(4);
      expect(converted.category).toBe("other");
      expect(converted.label).toBe("General Email");
      expect(converted.tag).toBe("Direct Contact");
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Candidate conversion
  // ---------------------------------------------------------------------------
  describe("5. Candidate conversion", () => {
    it("converts between TypeScript CrawlCandidate and LegacyCrawlCandidate", () => {
      const candidate: CrawlCandidate = {
        href: "https://company.com/careers",
        text: "Careers",
        type: "careers",
        score: 100,
      };

      const legacy = toLegacyCandidate(candidate);
      expect(legacy).toEqual({
        href: "https://company.com/careers",
        text: "Careers",
        type: "careers",
        score: 100,
      });

      const roundTrip = fromLegacyCandidate(legacy);
      expect(roundTrip).toEqual(candidate);
    });

    it("maps background.js singular 'career' candidate type to 'careers'", () => {
      const legacy: LegacyCrawlCandidate = {
        href: "https://company.com/jobs",
        text: "/jobs",
        type: "career",
        score: 92,
      };

      const candidate = fromLegacyCandidate(legacy);
      expect(candidate.type).toBe("careers");
      expect(candidate.score).toBe(92);
    });

    it("defaults missing candidate text and score", () => {
      const legacy: LegacyCrawlCandidate = {
        href: "https://company.com/contact",
      };

      const candidate = fromLegacyCandidate(legacy);
      expect(candidate.href).toBe("https://company.com/contact");
      expect(candidate.text).toBe("https://company.com/contact");
      expect(candidate.type).toBe("contact");
      expect(candidate.score).toBe(50);
    });
  });

  // ---------------------------------------------------------------------------
  // 6. Candidate score preservation
  // ---------------------------------------------------------------------------
  describe("6. Candidate score preservation", () => {
    it("preserves exact priority scores from legacy sources", () => {
      const candidates: LegacyCrawlCandidate[] = [
        { href: "https://play.google.com/store/apps/details?id=app", score: 98, type: "playstore" },
        { href: "https://jobs.lever.co/company", score: 95, type: "ats" },
        { href: "https://company.com/careers", score: 92, type: "career" },
        { href: "https://company.com/app", score: 88, type: "app_page" },
        { href: "https://help.company.com", score: 82, type: "subdomain" },
        { href: "https://company.com/contact", score: 75, type: "contact" },
      ];

      for (const leg of candidates) {
        const converted = fromLegacyCandidate(leg);
        expect(converted.score).toBe(leg.score);
        const back = toLegacyCandidate(converted);
        expect(back.score).toBe(leg.score);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Domain-match preservation
  // ---------------------------------------------------------------------------
  describe("7. Domain-match preservation", () => {
    it("flags emails ending with base domain as isDomainMatch = true", () => {
      const discovered: LegacyEmailMatch[] = [
        { email: "careers@acme.com", source: "page" },
        { email: "contact@external-recruiter.org", source: "page" },
      ];

      const ranked = rankLegacyEmails(discovered, "careers.acme.com");
      const acme = ranked.find((e) => e.email === "careers@acme.com");
      const ext = ranked.find((e) => e.email === "contact@external-recruiter.org");

      expect(acme?.isDomainMatch).toBe(true);
      expect(ext?.isDomainMatch).toBe(false);
    });

    it("preserves isDomainMatch across toLegacyRankedEmail and fromLegacyRankedEmail", () => {
      const ranked: RankedEmail = {
        email: "team@company.com",
        priority: 2,
        category: "contact",
        label: "Contact & Team",
        tag: "General Inquiries",
        isDomainMatch: true,
        sources: ["About"],
      };

      const legacy = toLegacyRankedEmail(ranked);
      expect(legacy.isDomainMatch).toBe(true);

      const roundTrip = fromLegacyRankedEmail(legacy);
      expect(roundTrip.isDomainMatch).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 8. Ranked email conversion
  // ---------------------------------------------------------------------------
  describe("8. Ranked email conversion", () => {
    it("converts full ranked email structures without loss", () => {
      const ranked: RankedEmail = {
        email: "careers@techcorp.io",
        priority: 1,
        category: "careers",
        label: "Careers & Hiring",
        tag: "Best for Jobs",
        isDomainMatch: true,
        sources: ["Current page", "Notion Careers"],
      };

      const legacy = toLegacyRankedEmail(ranked);
      expect(legacy).toEqual({
        email: "careers@techcorp.io",
        priority: 1,
        category: "careers",
        label: "Careers & Hiring",
        tag: "Best for Jobs",
        isDomainMatch: true,
        sources: ["Current page", "Notion Careers"],
      });

      const back = fromLegacyRankedEmail(legacy);
      expect(back).toEqual(ranked);
    });

    it("converts arrays of ranked emails", () => {
      const list: RankedEmail[] = [
        {
          email: "hr@company.com",
          priority: 1,
          category: "careers",
          label: "Careers & Hiring",
          tag: "Best for Jobs",
          isDomainMatch: true,
          sources: ["Careers"],
        },
        {
          email: "help@company.com",
          priority: 3,
          category: "support",
          label: "Customer Support",
          tag: "Support & Help",
          isDomainMatch: true,
          sources: ["Footer"],
        },
      ];

      const legacies = toLegacyRankedEmails(list);
      expect(legacies).toHaveLength(2);
      expect(fromLegacyRankedEmails(legacies)).toEqual(list);
    });
  });

  // ---------------------------------------------------------------------------
  // 9. Crawl result conversion
  // ---------------------------------------------------------------------------
  describe("9. Crawl result conversion", () => {
    it("converts CrawlResult to LegacyCrawlResult and back", () => {
      const result: CrawlResult = {
        domain: "company.com",
        baseDomain: "company.com",
        total: 1,
        emails: [
          {
            email: "jobs@company.com",
            priority: 1,
            category: "careers",
            label: "Careers & Hiring",
            tag: "Best for Jobs",
            isDomainMatch: true,
            sources: ["Page content"],
          },
        ],
      };

      const legacy = toLegacyCrawlResult(result);
      expect(legacy).toEqual({
        domain: "company.com",
        baseDomain: "company.com",
        total: 1,
        emails: [
          {
            email: "jobs@company.com",
            priority: 1,
            category: "careers",
            label: "Careers & Hiring",
            tag: "Best for Jobs",
            isDomainMatch: true,
            sources: ["Page content"],
          },
        ],
      });

      const roundTrip = fromLegacyCrawlResult(legacy);
      expect(roundTrip).toEqual(result);
    });

    it("builds a complete crawl result via LegacyEmailFinderAdapter.buildResult", () => {
      const ranked: LegacyRankedEmail[] = [
        {
          email: "support@company.com",
          priority: 3,
          category: "support",
          label: "Customer Support",
          tag: "Support & Help",
          isDomainMatch: true,
          sources: ["Help"],
        },
      ];

      const res = LegacyEmailFinderAdapter.buildResult("sub.company.com", ranked);
      expect(res.domain).toBe("sub.company.com");
      expect(res.baseDomain).toBe("company.com");
      expect(res.total).toBe(1);
      expect(res.emails).toEqual(ranked);
    });
  });

  // ---------------------------------------------------------------------------
  // 10. Empty result handling
  // ---------------------------------------------------------------------------
  describe("10. Empty result handling", () => {
    it("handles empty discovered array gracefully", () => {
      const ranked = rankLegacyEmails([], "company.com");
      expect(ranked).toEqual([]);
    });

    it("handles empty CrawlResult conversion", () => {
      const emptyResult: CrawlResult = {
        domain: "empty.com",
        total: 0,
        emails: [],
      };
      const legacy = toLegacyCrawlResult(emptyResult);
      expect(legacy.total).toBe(0);
      expect(legacy.emails).toEqual([]);

      const back = fromLegacyCrawlResult(legacy);
      expect(back.total).toBe(0);
      expect(back.emails).toEqual([]);
    });

    it("handles missing emails array in legacy result gracefully", () => {
      const legacy = { domain: "empty.com", total: 0 } as LegacyCrawlResult;
      const back = fromLegacyCrawlResult(legacy);
      expect(back.emails).toEqual([]);
      expect(back.total).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  // 11. Invalid / filtered email handling
  // ---------------------------------------------------------------------------
  describe("11. Invalid / filtered email handling", () => {
    it("filters out invalid emails via cleanEmail", () => {
      expect(LegacyEmailFinderAdapter.cleanEmail("")).toBeNull();
      expect(LegacyEmailFinderAdapter.cleanEmail("not-an-email")).toBeNull();
      expect(LegacyEmailFinderAdapter.cleanEmail("user@sentry.io")).toBeNull(); // ignored domain
      expect(LegacyEmailFinderAdapter.cleanEmail("avatar@gravatar.com")).toBeNull(); // ignored domain
      expect(LegacyEmailFinderAdapter.cleanEmail("image@company.png")).toBeNull(); // invalid TLD
      expect(LegacyEmailFinderAdapter.cleanEmail("bundle@company.js")).toBeNull(); // invalid TLD
    });

    it("cleans trailing and leading punctuation", () => {
      expect(LegacyEmailFinderAdapter.cleanEmail("<hello@company.com>")).toBe("hello@company.com");
      expect(LegacyEmailFinderAdapter.cleanEmail("hello@company.com:;")).toBe("hello@company.com");
      expect(LegacyEmailFinderAdapter.cleanEmail('"contact@company.com"')).toBe(
        "contact@company.com"
      );
    });
  });

  // ---------------------------------------------------------------------------
  // 12. Known legacy keyword behavior
  // ---------------------------------------------------------------------------
  describe("12. Known legacy keyword behavior", () => {
    it("recognizes background.js keyword additions ('about', 'about us', 'developer', 'app support')", () => {
      // background.js added "about" and "about us" to CONTACT_KEYWORDS
      const aboutCat = LegacyEmailFinderAdapter.categorizeEmail("about@company.com");
      expect(aboutCat.priority).toBe(2);
      expect(aboutCat.category).toBe("contact");

      // background.js added "developer" and "app support" to SUPPORT_KEYWORDS
      const devCat = LegacyEmailFinderAdapter.categorizeEmail("developer@company.com");
      expect(devCat.priority).toBe(3);
      expect(devCat.category).toBe("support");

      const appSupportCat = LegacyEmailFinderAdapter.categorizeEmail("appsupport@company.com");
      expect(appSupportCat.priority).toBe(3);
      expect(appSupportCat.category).toBe("support");
    });

    it("respects category precedence: careers > contact > support > other", () => {
      // "careers" in username takes priority over "contact" in source
      const cat1 = LegacyEmailFinderAdapter.categorizeEmail("careers@company.com", "Contact Page");
      expect(cat1.priority).toBe(1);
      expect(cat1.category).toBe("careers");

      // "contact" in username takes priority over "support" in source
      const cat2 = LegacyEmailFinderAdapter.categorizeEmail("contact@company.com", "Support Page");
      expect(cat2.priority).toBe(2);
      expect(cat2.category).toBe("contact");
    });
  });

  // ---------------------------------------------------------------------------
  // 13. Known domain-match sorting behavior
  // ---------------------------------------------------------------------------
  describe("13. Known domain-match sorting behavior", () => {
    it("sorts domain-matched emails first in 'domain_first' mode (emailFinder.js / TS core behavior)", () => {
      const discovered: LegacyEmailMatch[] = [
        { email: "careers@external-agency.com", source: "page" },
        { email: "careers@targetcompany.com", source: "page" },
      ];

      const ranked = rankLegacyEmails(discovered, "targetcompany.com", "domain_first");
      expect(ranked[0].email).toBe("careers@targetcompany.com");
      expect(ranked[0].isDomainMatch).toBe(true);
      expect(ranked[1].email).toBe("careers@external-agency.com");
      expect(ranked[1].isDomainMatch).toBe(false);
    });

    it("supports 'background_inverted' mode documenting background.js legacy sort direction", () => {
      const discovered: LegacyEmailMatch[] = [
        { email: "careers@external-agency.com", source: "page" },
        { email: "careers@targetcompany.com", source: "page" },
      ];

      // In background.js line 389: `b.isDomainMatch ? -1 : 1` puts non-domain matches first
      const rankedInverted = rankLegacyEmails(
        discovered,
        "targetcompany.com",
        "background_inverted"
      );
      expect(rankedInverted[0].email).toBe("careers@external-agency.com");
      expect(rankedInverted[0].isDomainMatch).toBe(false);
      expect(rankedInverted[1].email).toBe("careers@targetcompany.com");
      expect(rankedInverted[1].isDomainMatch).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 14. No Chrome APIs required
  // ---------------------------------------------------------------------------
  describe("14. No Chrome APIs required", () => {
    it("runs entirely without chrome.* in global environment", () => {
      // In this Node environment, chrome is undefined
      expect(typeof (globalThis as Record<string, unknown>).chrome).toBe("undefined");

      const match: LegacyEmailMatch = { email: "team@company.com", source: "Page" };
      const ranked = rankLegacyEmails([match], "company.com");
      expect(ranked).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------------------
  // 15. No network required
  // ---------------------------------------------------------------------------
  describe("15. No network required", () => {
    it("all conversions and ranking operate completely synchronously with zero network requests", () => {
      const input = "Reach out to jobs@company.com or info@company.com for inquiries.";
      const matches = LegacyEmailFinderAdapter.extractEmailsFromText(input, "Body");
      expect(matches).toHaveLength(2);

      const ranked = LegacyEmailFinderAdapter.rankEmails(matches, "company.com");
      expect(ranked).toHaveLength(2);
      expect(ranked[0].email).toBe("jobs@company.com");
      expect(ranked[1].email).toBe("info@company.com");
    });
  });

  // ---------------------------------------------------------------------------
  // STEP 7: Golden Parity Regression Cases
  // ---------------------------------------------------------------------------
  describe("STEP 7: Golden Parity Regression Cases", () => {
    it("Golden 1: hr@company.com (Careers, Priority 1 when from Careers source)", () => {
      const catWithSource = LegacyEmailFinderAdapter.categorizeEmail(
        "hr@company.com",
        "Careers & Jobs"
      );
      expect(catWithSource.priority).toBe(1);
      expect(catWithSource.category).toBe("careers");
      expect(catWithSource.label).toBe("Careers & Hiring");
    });

    it("Golden 2: careers@company.com (Careers, Priority 1)", () => {
      const cat = LegacyEmailFinderAdapter.categorizeEmail("careers@company.com");
      expect(cat.priority).toBe(1);
      expect(cat.category).toBe("careers");
      expect(cat.label).toBe("Careers & Hiring");
      expect(cat.tag).toBe("Best for Jobs");
    });

    it("Golden 3: support@company.com (Support, Priority 3)", () => {
      const cat = LegacyEmailFinderAdapter.categorizeEmail("support@company.com");
      expect(cat.priority).toBe(3);
      expect(cat.category).toBe("support");
      expect(cat.label).toBe("Customer Support");
      expect(cat.tag).toBe("Support & Help");
    });

    it("Golden 4: developer@company.com (Support, Priority 3 per background.js)", () => {
      const cat = LegacyEmailFinderAdapter.categorizeEmail("developer@company.com");
      expect(cat.priority).toBe(3);
      expect(cat.category).toBe("support");
      expect(cat.label).toBe("Customer Support");
    });

    it("Golden 5: domain-matched contact email boosted above non-domain matched in same priority", () => {
      const discovered: LegacyEmailMatch[] = [
        { email: "contact@agency.com", source: "Page" },
        { email: "contact@startup.com", source: "Page" },
      ];

      const ranked = rankLegacyEmails(discovered, "startup.com");
      expect(ranked[0].email).toBe("contact@startup.com");
      expect(ranked[0].isDomainMatch).toBe(true);
      expect(ranked[1].email).toBe("contact@agency.com");
      expect(ranked[1].isDomainMatch).toBe(false);
    });

    it("Golden 6: duplicate email appearing in text and mailto", () => {
      const discovered: LegacyEmailMatch[] = [
        { email: "jobs@target.com", source: "Page content" },
        { email: "jobs@target.com", source: "Current page (mailto link)" },
      ];

      const ranked = rankLegacyEmails(discovered, "target.com");
      expect(ranked).toHaveLength(1);
      expect(ranked[0].email).toBe("jobs@target.com");
      expect(ranked[0].sources).toEqual(["Page content", "Current page (mailto link)"]);
    });

    it("Golden 7: ignored / false-positive domains return null", () => {
      const ignoredSamples = [
        "errors@sentry.io",
        "user@cloudflare.com",
        "noreply@github.com",
        "info@schema.org",
        "api@googleapis.com",
      ];
      for (const raw of ignoredSamples) {
        expect(LegacyEmailFinderAdapter.cleanEmail(raw)).toBeNull();
      }
    });

    it("Golden 8: invalid TLD extensions return null", () => {
      const invalidTlds = [
        "image@company.png",
        "photo@company.jpg",
        "icon@company.svg",
        "style@company.css",
        "script@company.js",
        "font@company.woff2",
      ];
      for (const raw of invalidTlds) {
        expect(LegacyEmailFinderAdapter.cleanEmail(raw)).toBeNull();
      }
    });

    it("Golden 9: ATS/careers candidate link conversion", () => {
      const leg: LegacyCrawlCandidate = {
        href: "https://jobs.lever.co/stripe",
        text: "Stripe Careers",
        type: "ats",
        score: 95,
      };
      const candidate = fromLegacyCandidate(leg);
      expect(candidate.type).toBe("ats");
      expect(candidate.score).toBe(95);
    });

    it("Golden 10: contact candidate link conversion", () => {
      const leg: LegacyCrawlCandidate = {
        href: "https://company.com/contact-us",
        text: "Contact Us",
        type: "contact",
        score: 80,
      };
      const candidate = fromLegacyCandidate(leg);
      expect(candidate.type).toBe("contact");
      expect(candidate.score).toBe(80);
    });

    it("Golden 11: fallback candidate link conversion", () => {
      const leg: LegacyCrawlCandidate = {
        href: "https://company.com/careers",
        text: "/careers",
        type: "career",
        score: 60,
      };
      const candidate = fromLegacyCandidate(leg);
      expect(candidate.type).toBe("careers");
      expect(candidate.score).toBe(60);
    });
  });
});
