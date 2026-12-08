/**
 * Ultra-Smart Email Crawler & Finder for Job Seekers
 * Deep crawls active page, external career boards (Notion, Lever, Greenhouse, Ashby),
 * subdomains (help.*, careers.*), and internal candidate pages (/careers, /jobs, /contact).
 * Prioritizes: Careers & Hiring > Contact & Team > Customer Support > General.
 */

(function () {
  const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;

  const INVALID_EXTENSIONS = new Set([
    "png", "jpg", "jpeg", "gif", "svg", "webp", "ico",
    "css", "js", "map", "ts", "tsx", "jsx", "html", "htm", "php", "json", "woff", "woff2", "ttf", "eot"
  ]);

  const IGNORED_DOMAINS = [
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
    "splunkcloud.com"
  ];

  const CAREER_KEYWORDS = [
    "hiring", "hire", "we're hiring", "we are hiring", "career", "careers", "job", "jobs",
    "join us", "work with us", "work at", "openings", "positions", "opportunities",
    "talent", "people", "apply", "applicant", "recruitment", "recruiter", "recruit"
  ];

  const CONTACT_KEYWORDS = [
    "contact", "contact us", "reach us", "get in touch", "talk to us", "connect",
    "info", "hello", "team", "inquiry", "inquiries", "general", "office", "press"
  ];

  const SUPPORT_KEYWORDS = [
    "help", "help center", "support", "care", "service", "customerservice",
    "faq", "feedback", "billing"
  ];

  const KNOWN_JOB_DOMAINS = [
    "notion.site", "notion.so", "jobs.lever.co", "boards.greenhouse.io",
    "jobs.ashbyhq.com", "apply.workable.com", "recruitee.com", "bamboohr.com", "breezy.hr"
  ];

  function getBaseDomain(hostname) {
    const parts = hostname.toLowerCase().split(".");
    if (parts.length >= 2) {
      return parts.slice(-2).join(".");
    }
    return hostname.toLowerCase();
  }

  function cleanEmail(raw) {
    if (!raw) return null;
    let email = raw.trim().toLowerCase();
    email = email.replace(/[.,;:)>\]\'\"]+$/, "");
    email = email.replace(/^[<(\[\'\"]+/, "");

    if (email.length < 5 || email.length > 70) return null;

    const parts = email.split("@");
    if (parts.length !== 2) return null;

    const [user, domain] = parts;
    if (!user || !domain || !domain.includes(".")) return null;

    const domainParts = domain.split(".");
    const tld = domainParts[domainParts.length - 1];
    if (INVALID_EXTENSIONS.has(tld)) return null;

    for (const ignored of IGNORED_DOMAINS) {
      if (domain === ignored || domain.endsWith("." + ignored)) {
        return null;
      }
    }

    return email;
  }

  function extractEmailsFromText(text, sourceLabel = "Page content") {
    const results = [];
    if (!text) return results;

    const matches = text.match(EMAIL_REGEX) || [];
    for (const match of matches) {
      const cleaned = cleanEmail(match);
      if (cleaned && !results.some((r) => r.email === cleaned)) {
        results.push({ email: cleaned, source: sourceLabel });
      }
    }
    return results;
  }

  function extractFromDOM(doc = document, sourceLabel = "Current page") {
    const results = [];

    // 1. Mailto links
    const mailtoLinks = doc.querySelectorAll('a[href^="mailto:"]');
    mailtoLinks.forEach((a) => {
      try {
        const href = a.getAttribute("href") || "";
        const rawEmail = href.replace(/^mailto:/i, "").split("?")[0];
        const cleaned = cleanEmail(rawEmail);
        if (cleaned && !results.some((r) => r.email === cleaned)) {
          results.push({ email: cleaned, source: `${sourceLabel} (mailto link)` });
        }
      } catch (e) {}
    });

    // 2. Meta tags
    const metaTags = doc.querySelectorAll('meta[name="author"], meta[name="contact"], meta[property="business:contact_data:email"]');
    metaTags.forEach((meta) => {
      const content = meta.getAttribute("content") || "";
      results.push(...extractEmailsFromText(content, `${sourceLabel} (meta tag)`));
    });

    // 3. Scan high-probability sections (footer, address, header, nav, contact)
    const priorityContainers = doc.querySelectorAll("footer, address, header, nav, .contact, .footer, #footer, #contact");
    priorityContainers.forEach((container) => {
      results.push(...extractEmailsFromText(container.innerText || "", `${sourceLabel} (footer/contact section)`));
    });

    // 4. Scan whole body text
    if (doc.body) {
      results.push(...extractEmailsFromText(doc.body.innerText || "", sourceLabel));
    }

    return results;
  }

  // Smart Discovery: Finds all internal subpages AND external job boards (Notion, Lever, etc.)
  function findCandidateLinks() {
    const currentOrigin = window.location.origin;
    const currentHostname = window.location.hostname.toLowerCase();
    const baseDomain = getBaseDomain(currentHostname);

    const links = Array.from(document.querySelectorAll("a[href]"));

    const careerCandidates = [];
    const contactCandidates = [];
    const supportCandidates = [];
    const aboutCandidates = [];

    const seenUrls = new Set();
    seenUrls.add(window.location.href);

    links.forEach((a) => {
      try {
        const rawHref = a.getAttribute("href");
        if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("javascript:") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) return;

        const resolved = new URL(rawHref, window.location.href);
        const resolvedHref = resolved.href;
        if (seenUrls.has(resolvedHref)) return;

        const linkText = (a.innerText || a.textContent || "").trim();
        const linkTitle = (a.getAttribute("title") || "").trim();
        const linkAria = (a.getAttribute("aria-label") || "").trim();
        const combinedText = `${linkText} ${linkTitle} ${linkAria} ${resolved.pathname}`.toLowerCase();
        const targetHostname = resolved.hostname.toLowerCase();

        const isSameSite = targetHostname === currentHostname || targetHostname.endsWith("." + baseDomain);
        const isJobDomain = KNOWN_JOB_DOMAINS.some((jd) => targetHostname.includes(jd));

        // 1. CAREERS / HIRING Link (Top Priority - Score 100)
        // Matches "We're hiring", "Careers", "Jobs", "Join us", etc.
        const isCareerMatch = CAREER_KEYWORDS.some((kw) => combinedText.includes(kw));
        if (isCareerMatch) {
          seenUrls.add(resolvedHref);
          careerCandidates.push({
            href: resolvedHref,
            text: linkText || "We're hiring",
            type: "careers",
            score: 100
          });
          return;
        }

        // Strict ATS / Job Boards (Lever, Greenhouse, Ashby, Workable, etc.)
        const isStrictJobBoard = ["jobs.lever.co", "boards.greenhouse.io", "jobs.ashbyhq.com", "apply.workable.com", "recruitee.com", "bamboohr.com", "breezy.hr"].some((jd) => targetHostname.includes(jd));
        if (isStrictJobBoard) {
          seenUrls.add(resolvedHref);
          careerCandidates.push({
            href: resolvedHref,
            text: linkText || "Careers Board",
            type: "careers",
            score: 95
          });
          return;
        }

        // 2. CONTACT Link
        const isContactMatch = CONTACT_KEYWORDS.some((kw) => combinedText.includes(kw));
        if (isContactMatch && isSameSite) {
          seenUrls.add(resolvedHref);
          contactCandidates.push({
            href: resolvedHref,
            text: linkText || "Contact Us",
            type: "contact",
            score: 80
          });
          return;
        }

        // 3. SUPPORT / HELP Link (e.g. help.atlas.kitchen)
        const isSupportMatch = SUPPORT_KEYWORDS.some((kw) => combinedText.includes(kw));
        if (isSupportMatch || (isSameSite && (targetHostname.startsWith("help.") || targetHostname.startsWith("support.")))) {
          seenUrls.add(resolvedHref);
          supportCandidates.push({
            href: resolvedHref,
            text: linkText || "Help Center",
            type: "support",
            score: 70
          });
          return;
        }

        // 4. PLAY STORE App Link (Contains mandatory developer email)
        if (targetHostname.includes("play.google.com") && resolved.pathname.includes("/store/apps/details")) {
          seenUrls.add(resolvedHref);
          supportCandidates.push({
            href: resolvedHref,
            text: linkText || "Google Play Store",
            type: "support",
            score: 98
          });
          return;
        }

        // 5. APP / Mobile landing page (often links to Play Store)
        if (isSameSite && (combinedText.includes("app") || combinedText.includes("download") || combinedText.includes("mobile"))) {
          seenUrls.add(resolvedHref);
          contactCandidates.push({
            href: resolvedHref,
            text: linkText || "App Download Page",
            type: "contact",
            score: 75
          });
          return;
        }

        // 6. ABOUT / TEAM Link
        if (isSameSite && (combinedText.includes("about") || combinedText.includes("team") || combinedText.includes("company"))) {
          seenUrls.add(resolvedHref);
          aboutCandidates.push({
            href: resolvedHref,
            text: linkText || "About Us",
            type: "about",
            score: 60
          });
          return;
        }

        // 7. Brand Subdomains (e.g. theguide.tab.travel, status.tab.travel)
        if (isSameSite && targetHostname !== currentHostname) {
          seenUrls.add(resolvedHref);
          contactCandidates.push({
            href: resolvedHref,
            text: linkText || `Subdomain (${targetHostname})`,
            type: "contact",
            score: 65
          });
        }
      } catch (e) {}
    });

    // Fallback standard probe URLs if none detected
    const fallbackProbes = [
      { href: `${currentOrigin}/careers`, text: "/careers", type: "careers", score: 50 },
      { href: `${currentOrigin}/jobs`, text: "/jobs", type: "careers", score: 50 },
      { href: `${currentOrigin}/contact`, text: "/contact", type: "contact", score: 40 },
      { href: `${currentOrigin}/contact-us`, text: "/contact-us", type: "contact", score: 40 },
      { href: `https://${baseDomain}/`, text: `Base Domain (${baseDomain})`, type: "contact", score: 45 }
    ];

    const finalCandidates = [
      ...careerCandidates.slice(0, 4),
      ...supportCandidates.slice(0, 3),
      ...contactCandidates.slice(0, 3),
      ...aboutCandidates.slice(0, 1)
    ];

    if (finalCandidates.length === 0) {
      finalCandidates.push(...fallbackProbes.slice(0, 4));
    }

    return finalCandidates;
  }

  // Crawl a candidate URL via background service worker (bypasses CORS/CSP restrictions)
  async function crawlCandidate(candidate) {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      try {
        const response = await new Promise((resolve) => {
          chrome.runtime.sendMessage(
            { action: "CRAWL_URL", url: candidate.href, candidateInfo: candidate },
            (res) => resolve(res)
          );
        });
        if (response && response.emails && response.emails.length > 0) {
          return response.emails;
        }
      } catch (e) {}
    }

    // Direct fetch fallback for same-origin
    try {
      const res = await fetch(candidate.href, { headers: { Accept: "text/html,application/json" } });
      if (res.ok) {
        const text = await res.text();
        return extractEmailsFromText(text, candidate.text || candidate.href);
      }
    } catch (e) {}

    return [];
  }

  function categorizeEmail(email, source = "") {
    const user = email.split("@")[0].toLowerCase();
    const sourceLower = source.toLowerCase();

    // Priority 1: Careers / Jobs
    for (const kw of CAREER_KEYWORDS) {
      if (user.includes(kw) || sourceLower.includes(kw)) {
        return {
          priority: 1,
          category: "careers",
          label: "Careers & Hiring",
          tag: "Best for Jobs"
        };
      }
    }

    // Priority 2: Contact / About
    for (const kw of CONTACT_KEYWORDS) {
      if (user.includes(kw) || sourceLower.includes(kw)) {
        return {
          priority: 2,
          category: "contact",
          label: "Contact & Team",
          tag: "General Inquiries"
        };
      }
    }

    // Priority 3: Support
    for (const kw of SUPPORT_KEYWORDS) {
      if (user.includes(kw) || sourceLower.includes(kw)) {
        return {
          priority: 3,
          category: "support",
          label: "Customer Support",
          tag: "Support & Help"
        };
      }
    }

    // Priority 4: Other
    return {
      priority: 4,
      category: "other",
      label: "General Email",
      tag: "Direct Contact"
    };
  }

  // Master Crawl Function
  async function scanAndCrawlWebsite(progressCallback) {
    if (progressCallback) progressCallback("Scanning current page...");

    const allDiscovered = [];

    // 1. Current page DOM scan (handles active Notion page, Ashby page, or company page)
    const currentPageEmails = extractFromDOM(document, "Current page");
    allDiscovered.push(...currentPageEmails);

    // 2. Discover candidate links (both internal and external Notion / Lever / Ashby boards)
    const candidateLinks = findCandidateLinks();

    if (candidateLinks.length > 0 && progressCallback) {
      const hiringCount = candidateLinks.filter((c) => c.type === "careers").length;
      progressCallback(`Found ${candidateLinks.length} candidate links (${hiringCount} hiring/careers). Crawling now...`);
    }

    // 3. Crawl candidates concurrently via Background Service Worker
    const crawlPromises = candidateLinks.map(async (candidate) => {
      try {
        const found = await crawlCandidate(candidate);
        return found;
      } catch (err) {
        return [];
      }
    });

    const crawlResults = await Promise.all(crawlPromises);
    crawlResults.forEach((res) => allDiscovered.push(...res));

    // 4. Deduplicate, categorize, and rank
    const currentHostname = window.location.hostname.toLowerCase();
    const baseDomain = getBaseDomain(currentHostname);

    const emailMap = new Map();

    allDiscovered.forEach(({ email, source }) => {
      const cat = categorizeEmail(email, source);
      const isDomainMatch = email.endsWith("@" + baseDomain) || email.endsWith("@" + currentHostname);

      if (!emailMap.has(email)) {
        emailMap.set(email, {
          email,
          ...cat,
          isDomainMatch,
          sources: [source]
        });
      } else {
        const existing = emailMap.get(email);
        if (cat.priority < existing.priority) {
          existing.priority = cat.priority;
          existing.category = cat.category;
          existing.label = cat.label;
          existing.tag = cat.tag;
        }
        if (!existing.sources.includes(source)) {
          existing.sources.push(source);
        }
      }
    });

    // Sort: Careers first, then Contact, then Support, with domain matches boosted
    const ranked = Array.from(emailMap.values()).sort((a, b) => {
      if (a.priority !== b.priority) {
        return a.priority - b.priority;
      }
      if (a.isDomainMatch !== b.isDomainMatch) {
        return b.isDomainMatch ? 1 : -1;
      }
      return a.email.localeCompare(b.email);
    });

    if (progressCallback) progressCallback(`Done! Found ${ranked.length} email${ranked.length === 1 ? "" : "s"}.`);

    return {
      domain: window.location.hostname,
      total: ranked.length,
      emails: ranked
    };
  }

  window.EmailFinder = {
    cleanEmail,
    extractEmailsFromText,
    extractFromDOM,
    findCandidateLinks,
    categorizeEmail,
    scanAndCrawlWebsite
  };
})();
