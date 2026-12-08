/**
 * Background Service Worker for Manifest V3
 * Handles cross-origin deep crawling without CORS/CSP restrictions,
 * app store / Notion / ATS candidate crawling, keyboard shortcuts, and extension events.
 */

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;

const INVALID_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "svg", "webp", "ico",
  "css", "js", "map", "ts", "tsx", "jsx", "html", "htm", "php", "json", "woff", "woff2", "ttf", "eot"
]);

const IGNORED_DOMAINS = [
  "sentry.io", "wixpress.com", "example.com", "domain.com", "yourdomain.com",
  "email.com", "test.com", "cloudflare.com", "gravatar.com", "github.com",
  "w3.org", "schema.org", "googleapis.com", "gstatic.com", "splunkcloud.com"
];

const CAREER_KEYWORDS = [
  "hiring", "hire", "we're hiring", "we are hiring", "career", "careers", "job", "jobs",
  "join us", "work with us", "work at", "openings", "positions", "opportunities",
  "talent", "people", "apply", "applicant", "recruitment", "recruiter", "recruit"
];

const CONTACT_KEYWORDS = [
  "contact", "contact us", "reach us", "get in touch", "talk to us", "connect",
  "info", "hello", "team", "inquiry", "inquiries", "general", "office", "press", "about", "about us"
];

const SUPPORT_KEYWORDS = [
  "help", "help center", "support", "care", "service", "developer", "app support",
  "faq", "feedback", "billing"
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

// Fetch helper with timeout
async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "text/html,application/xhtml+xml,application/json,*/*",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        ...(options.headers || {})
      }
    });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

// Crawl single candidate URL (handles Notion, Play Store, ATS, HTML)
async function crawlCandidateUrl(url, candidateInfo = {}) {
  const sourceLabel = candidateInfo.text ? `${candidateInfo.text} (${url})` : url;

  // 1. Notion API crawler (bypasses empty React shell)
  if (url.includes("notion.site") || url.includes("notion.so")) {
    const idMatch = url.match(/([0-9a-f]{32})/i) ||
                    url.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    if (idMatch) {
      const rawId = idMatch[1].replace(/-/g, "");
      const formattedId = `${rawId.slice(0, 8)}-${rawId.slice(8, 12)}-${rawId.slice(12, 16)}-${rawId.slice(16, 20)}-${rawId.slice(20)}`;
      try {
        const res = await fetchWithTimeout("https://www.notion.so/api/v3/loadPageChunk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pageId: formattedId,
            limit: 100,
            cursor: { stack: [] },
            chunkNumber: 0,
            verticalColumns: false
          })
        }, 5000);
        if (res.ok) {
          const text = await res.text();
          const emails = extractEmailsFromText(text, `Notion Careers (${candidateInfo.text || "Careers"})`);
          if (emails.length > 0) {
            return { emails, url, html: text };
          }
        }
      } catch (e) {}
    }
  }

  // 2. Standard fetch
  try {
    const res = await fetchWithTimeout(url, {}, 5000);
    if (res.ok) {
      const text = await res.text();
      const emails = extractEmailsFromText(text, sourceLabel);
      return { emails, url, html: text };
    }
  } catch (err) {}

  return { emails: [], url, html: "" };
}

function categorizeEmail(email, source = "") {
  const user = email.split("@")[0].toLowerCase();
  const src = source.toLowerCase();

  for (const kw of CAREER_KEYWORDS) {
    if (user.includes(kw) || src.includes(kw)) {
      return { priority: 1, category: "careers", label: "Careers & Hiring", tag: "Best for Jobs" };
    }
  }

  for (const kw of CONTACT_KEYWORDS) {
    if (user.includes(kw) || src.includes(kw)) {
      return { priority: 2, category: "contact", label: "Contact & Team", tag: "General Inquiries" };
    }
  }

  for (const kw of SUPPORT_KEYWORDS) {
    if (user.includes(kw) || src.includes(kw)) {
      return { priority: 3, category: "support", label: "Customer Support", tag: "Support & Help" };
    }
  }

  return { priority: 4, category: "other", label: "General Email", tag: "Direct Contact" };
}

// Master Intelligent Crawler: Executes adaptive multi-layered crawling
async function smartScanWebsite(startUrl, tabId = null) {
  console.log("[Smart Crawler] Starting crawl for:", startUrl);
  let parsedUrl;
  try {
    parsedUrl = new URL(startUrl);
  } catch (e) {
    return { domain: "unknown", total: 0, emails: [] };
  }

  const currentHostname = parsedUrl.hostname.toLowerCase();
  const baseDomain = getBaseDomain(currentHostname);
  const allDiscovered = [];
  const visitedUrls = new Set();
  visitedUrls.add(startUrl);

  // Step 1: Check live tab DOM if available (extracts rendered text, open accordions, mailto)
  if (tabId) {
    try {
      const domResponse = await new Promise((resolve) => {
        chrome.tabs.sendMessage(tabId, { action: "EXTRACT_PAGE_EMAILS" }, (res) => {
          if (chrome.runtime.lastError || !res) resolve(null);
          else resolve(res);
        });
      });
      if (domResponse && domResponse.emails && domResponse.emails.length > 0) {
        allDiscovered.push(...domResponse.emails);
      }
    } catch (e) {}
  }

  // Step 2: Fetch the active page directly via Background worker
  let mainHtml = "";
  try {
    const mainResult = await crawlCandidateUrl(startUrl, { text: `Active Page (${currentHostname})` });
    allDiscovered.push(...mainResult.emails);
    mainHtml = mainResult.html || "";
  } catch (e) {}

  // If the active page is ALREADY Google Play Store, extract developer details
  if (currentHostname.includes("play.google.com") && parsedUrl.pathname.includes("/store/apps/details")) {
    // Also look for developer website link in the Play Store page
    const devWebMatch = mainHtml.match(/href="(https?:\/\/[^"]+)"[^>]*>Website<\/a>/i) ||
                        mainHtml.match(/Website<\/div><div[^>]*><a[^>]*href="([^"]+)"/i) ||
                        mainHtml.match(/\[null,null,"(https?:\/\/(?:www\.)?[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})"]/i);
    if (devWebMatch) {
      const devWebUrl = devWebMatch[1].replace(/\\u003d/g, "=").replace(/\\/g, "");
      try {
        const resolvedDevUrl = new URL(devWebUrl).href;
        if (!visitedUrls.has(resolvedDevUrl)) {
          visitedUrls.add(resolvedDevUrl);
          const devResult = await crawlCandidateUrl(resolvedDevUrl, { text: `Developer Website (${resolvedDevUrl})` });
          allDiscovered.push(...devResult.emails);
        }
      } catch (e) {}
    }
  }

  // Step 3: Parse and score candidate links from HTML
  const rawHrefs = [...mainHtml.matchAll(/href="([^"#][^"]*)"/gi)].map((m) => m[1]);
  const candidates = [];

  for (const raw of rawHrefs) {
    try {
      const resolved = new URL(raw, startUrl);
      const resHref = resolved.href;
      if (visitedUrls.has(resHref)) continue;

      const host = resolved.hostname.toLowerCase();
      const path = resolved.pathname.toLowerCase();
      const isSameSite = host === currentHostname || host.endsWith("." + baseDomain);

      // A) Play Store app link
      if (host.includes("play.google.com") && path.includes("/store/apps/details")) {
        visitedUrls.add(resHref);
        candidates.push({ href: resHref, type: "playstore", text: "Google Play Store App", score: 98 });
        continue;
      }

      // B) Notion or external ATS
      const isNotion = host.includes("notion.site") || host.includes("notion.so");
      const isAts = ["jobs.lever.co", "boards.greenhouse.io", "jobs.ashbyhq.com", "apply.workable.com", "recruitee.com", "bamboohr.com", "breezy.hr"].some((d) => host.includes(d));
      if (isNotion || isAts) {
        visitedUrls.add(resHref);
        candidates.push({ href: resHref, type: "ats", text: "Careers Board", score: 95 });
        continue;
      }

      // C) Careers / Hiring subpages
      const isCareer = isSameSite && CAREER_KEYWORDS.some((kw) => path.includes(kw));
      if (isCareer) {
        visitedUrls.add(resHref);
        candidates.push({ href: resHref, type: "career", text: "Careers Page", score: 92 });
        continue;
      }

      // D) App / Mobile download pages (e.g. /tab-for-business-app, /download, /mobile-app)
      const isAppPage = isSameSite && (path.includes("app") || path.includes("download") || path.includes("mobile"));
      if (isAppPage) {
        visitedUrls.add(resHref);
        candidates.push({ href: resHref, type: "app_page", text: "App Download Page", score: 88 });
        continue;
      }

      // E) Subdomains of the company (e.g. theguide.tab.travel, help.tab.travel, status.tab.travel)
      const isSubdomain = isSameSite && host !== currentHostname;
      if (isSubdomain) {
        visitedUrls.add(resHref);
        candidates.push({ href: resHref, type: "subdomain", text: `Subdomain (${host})`, score: 82 });
        continue;
      }

      // F) Contact / About / Support / FAQ / Legal pages
      const isContactOrSupport = isSameSite && (
        path.includes("contact") || path.includes("about") || path.includes("support") ||
        path.includes("help") || path.includes("faq") || path.includes("privacy") || path.includes("terms")
      );
      if (isContactOrSupport) {
        visitedUrls.add(resHref);
        candidates.push({ href: resHref, type: "contact", text: "Contact / Info Page", score: 75 });
        continue;
      }
    } catch (e) {}
  }

  // Fallback candidate probes if few were discovered
  if (candidates.length < 3 && !currentHostname.includes("play.google.com")) {
    const origin = parsedUrl.origin;
    const fallbacks = [
      { href: `${origin}/careers`, type: "career", text: "/careers", score: 60 },
      { href: `${origin}/jobs`, type: "career", text: "/jobs", score: 60 },
      { href: `${origin}/contact`, type: "contact", text: "/contact", score: 50 },
      { href: `${origin}/contact-us`, type: "contact", text: "/contact-us", score: 50 },
      { href: `https://${baseDomain}/`, type: "subdomain", text: `Base Domain (${baseDomain})`, score: 55 }
    ];
    for (const fb of fallbacks) {
      if (!visitedUrls.has(fb.href)) {
        visitedUrls.add(fb.href);
        candidates.push(fb);
      }
    }
  }

  // Sort candidates by priority score
  candidates.sort((a, b) => b.score - a.score);

  // Step 4: Crawl top candidate links concurrently (max 8)
  const topCandidates = candidates.slice(0, 8);
  const crawlPromises = topCandidates.map(async (cand) => {
    try {
      const result = await crawlCandidateUrl(cand.href, cand);
      allDiscovered.push(...result.emails);

      // Adaptive Deepening: If it's an App landing page (like /tab-for-business-app),
      // look for Play Store links nested inside its HTML!
      if (cand.type === "app_page" && result.html) {
        const nestedHrefs = [...result.html.matchAll(/href="([^"#][^"]*)"/gi)].map((m) => m[1]);
        for (const nh of nestedHrefs) {
          if (nh.includes("play.google.com/store/apps/details")) {
            try {
              const playUrl = new URL(nh, cand.href).href;
              if (!visitedUrls.has(playUrl)) {
                visitedUrls.add(playUrl);
                const playResult = await crawlCandidateUrl(playUrl, { text: "Google Play Store (from App page)" });
                allDiscovered.push(...playResult.emails);
              }
            } catch (e) {}
          }
        }
      }
    } catch (e) {}
  });

  await Promise.all(crawlPromises);

  // Step 5: Deduplicate, categorize, and rank results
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
      if (isDomainMatch) existing.isDomainMatch = true;
      if (!existing.sources.includes(source)) {
        existing.sources.push(source);
      }
    }
  });

  // Rank: Priority 1 (Careers) -> Priority 2 (Contact) -> Priority 3 (Support) -> Priority 4
  // Domain matches (e.g. @tab.travel) are boosted to the top of each category
  const ranked = Array.from(emailMap.values()).sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    if (a.isDomainMatch !== b.isDomainMatch) {
      return b.isDomainMatch ? -1 : 1;
    }
    return a.email.localeCompare(b.email);
  });

  console.log(`[Smart Crawler] Scan complete for ${currentHostname}: found ${ranked.length} emails.`);
  return {
    domain: currentHostname,
    baseDomain,
    total: ranked.length,
    emails: ranked
  };
}

// Keyboard shortcut (Alt+Shift+F)
chrome.commands.onCommand.addListener(async (command) => {
  if (command === "autofill_page") {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) {
      chrome.tabs.sendMessage(tab.id, { action: "AUTOFILL_NOW" }).catch(() => {});
    }
  }
});

// Runtime Message Listener
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "SMART_SCAN_WEBSITE") {
    smartScanWebsite(request.tabUrl, request.tabId)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ error: err.message, emails: [] }));
    return true; // Keep channel open for async response
  }

  if (request.action === "CRAWL_URL") {
    crawlCandidateUrl(request.url, request.candidateInfo)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ error: err.message, emails: [] }));
    return true;
  }
});

// Side Panel configuration: opens side panel on toolbar icon click
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}
