/**
 * Background Service Worker for Manifest V3.
 *
 * Handles cross-origin deep crawling without CORS/CSP restrictions,
 * app store / Notion / ATS candidate crawling, keyboard shortcuts, and extension events.
 *
 * Implements the exact message contracts from scripts/background.js:
 * - SMART_SCAN_WEBSITE
 * - CRAWL_URL
 * - autofill_page command
 */

import {
  extractEmailsFromText,
  getBaseDomain,
  rankLegacyEmails,
  CAREER_KEYWORDS,
  type LegacyEmailMatch,
  type LegacyCrawlCandidate,
} from "../core/email/index.js";
import type {
  BackgroundInboundMessage,
  SmartScanResponse,
  CrawlUrlResponse,
  ExtractPageEmailsResponse,
} from "../core/background/index.js";

export const BACKGROUND_ENTRY = "background";

export interface BackgroundRuntimeInfo {
  entrypoint: "background";
  version: string;
  isServiceWorkerReady: boolean;
}

export function getBackgroundRuntimeInfo(): BackgroundRuntimeInfo {
  return {
    entrypoint: BACKGROUND_ENTRY,
    version: "1.0.0",
    isServiceWorkerReady: true,
  };
}

const STRICT_ATS_DOMAINS = [
  "jobs.lever.co",
  "boards.greenhouse.io",
  "jobs.ashbyhq.com",
  "apply.workable.com",
  "recruitee.com",
  "bamboohr.com",
  "breezy.hr",
];

/**
 * Fetch helper with AbortController timeout.
 */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "text/html,application/xhtml+xml,application/json,*/*",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        ...(options.headers || {}),
      },
    });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

/**
 * Crawl single candidate URL (handles Notion, Play Store, ATS, HTML).
 */
export async function crawlCandidateUrl(
  url: string,
  candidateInfo: { text?: string; type?: string; score?: number } = {}
): Promise<{ emails: LegacyEmailMatch[]; url: string; html: string }> {
  const sourceLabel = candidateInfo.text ? `${candidateInfo.text} (${url})` : url;

  // 1. Notion API crawler (bypasses empty React shell)
  if (url.includes("notion.site") || url.includes("notion.so")) {
    const idMatch =
      url.match(/([0-9a-f]{32})/i) ||
      url.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    if (idMatch) {
      const rawId = idMatch[1].replace(/-/g, "");
      const formattedId = `${rawId.slice(0, 8)}-${rawId.slice(8, 12)}-${rawId.slice(12, 16)}-${rawId.slice(16, 20)}-${rawId.slice(20)}`;
      try {
        const res = await fetchWithTimeout(
          "https://www.notion.so/api/v3/loadPageChunk",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              pageId: formattedId,
              limit: 100,
              cursor: { stack: [] },
              chunkNumber: 0,
              verticalColumns: false,
            }),
          },
          5000
        );
        if (res.ok) {
          const text = await res.text();
          const extracted = extractEmailsFromText(
            text,
            `Notion Careers (${candidateInfo.text || "Careers"})`
          );
          const emails: LegacyEmailMatch[] = extracted.map((m) => ({
            email: m.email,
            source: m.source,
          }));
          if (emails.length > 0) {
            return { emails, url, html: text };
          }
        }
      } catch {
        // Fall back to standard fetch
      }
    }
  }

  // 2. Standard fetch
  try {
    const res = await fetchWithTimeout(url, {}, 5000);
    if (res.ok) {
      const text = await res.text();
      const extracted = extractEmailsFromText(text, sourceLabel);
      const emails: LegacyEmailMatch[] = extracted.map((m) => ({
        email: m.email,
        source: m.source,
      }));
      return { emails, url, html: text };
    }
  } catch {
    // Return empty on network error
  }

  return { emails: [], url, html: "" };
}

/**
 * Master Intelligent Crawler: Executes adaptive multi-layered crawling.
 */
export async function smartScanWebsite(
  startUrl: string,
  tabId: number | null = null
): Promise<SmartScanResponse> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(startUrl);
  } catch {
    return { domain: "unknown", baseDomain: "unknown", total: 0, emails: [] };
  }

  const currentHostname = parsedUrl.hostname.toLowerCase();
  const baseDomain = getBaseDomain(currentHostname);
  const allDiscovered: LegacyEmailMatch[] = [];
  const visitedUrls = new Set<string>();
  visitedUrls.add(startUrl);

  // Step 1: Check live tab DOM if available
  if (tabId && typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.sendMessage) {
    try {
      const domResponse = await new Promise<ExtractPageEmailsResponse | null>((resolve) => {
        chrome.tabs.sendMessage(tabId, { action: "EXTRACT_PAGE_EMAILS" }, (res) => {
          if (chrome.runtime && chrome.runtime.lastError) resolve(null);
          else resolve(res);
        });
      });
      if (domResponse && domResponse.emails && domResponse.emails.length > 0) {
        allDiscovered.push(...domResponse.emails);
      }
    } catch {
      // Tab communication error
    }
  }

  // Step 2: Fetch the active page directly via Background worker
  let mainHtml = "";
  try {
    const mainResult = await crawlCandidateUrl(startUrl, {
      text: `Active Page (${currentHostname})`,
    });
    allDiscovered.push(...mainResult.emails);
    mainHtml = mainResult.html || "";
  } catch {
    // Page fetch error
  }

  // Step 2b: If the active page is Google Play Store, extract developer details
  if (
    currentHostname.includes("play.google.com") &&
    parsedUrl.pathname.includes("/store/apps/details")
  ) {
    const devWebMatch =
      mainHtml.match(/href="(https?:\/\/[^"]+)"[^>]*>Website<\/a>/i) ||
      mainHtml.match(/Website<\/div><div[^>]*><a[^>]*href="([^"]+)"/i) ||
      mainHtml.match(/\[null,null,"(https?:\/\/(?:www\.)?[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})"]/i);
    if (devWebMatch) {
      const devWebUrl = devWebMatch[1].replace(/\\u003d/g, "=").replace(/\\/g, "");
      try {
        const resolvedDevUrl = new URL(devWebUrl).href;
        if (!visitedUrls.has(resolvedDevUrl)) {
          visitedUrls.add(resolvedDevUrl);
          const devResult = await crawlCandidateUrl(resolvedDevUrl, {
            text: `Developer Website (${resolvedDevUrl})`,
          });
          allDiscovered.push(...devResult.emails);
        }
      } catch {
        // Invalid dev website URL
      }
    }
  }

  // Step 3: Parse and score candidate links from HTML
  const rawHrefs = [...mainHtml.matchAll(/href="([^"#][^"]*)"/gi)].map((m) => m[1]);
  const candidates: LegacyCrawlCandidate[] = [];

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
        candidates.push({
          href: resHref,
          type: "playstore",
          text: "Google Play Store App",
          score: 98,
        });
        continue;
      }

      // B) Notion or external ATS
      const isNotion = host.includes("notion.site") || host.includes("notion.so");
      const isAts = STRICT_ATS_DOMAINS.some((d) => host.includes(d));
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

      // D) App / Mobile download pages
      const isAppPage =
        isSameSite &&
        (path.includes("app") || path.includes("download") || path.includes("mobile"));
      if (isAppPage) {
        visitedUrls.add(resHref);
        candidates.push({
          href: resHref,
          type: "app_page",
          text: "App Download Page",
          score: 88,
        });
        continue;
      }

      // E) Subdomains of the company
      const isSubdomain = isSameSite && host !== currentHostname;
      if (isSubdomain) {
        visitedUrls.add(resHref);
        candidates.push({
          href: resHref,
          type: "subdomain",
          text: `Subdomain (${host})`,
          score: 82,
        });
        continue;
      }

      // F) Contact / About / Support / FAQ / Legal pages
      const isContactOrSupport =
        isSameSite &&
        (path.includes("contact") ||
          path.includes("about") ||
          path.includes("support") ||
          path.includes("help") ||
          path.includes("faq") ||
          path.includes("privacy") ||
          path.includes("terms"));
      if (isContactOrSupport) {
        visitedUrls.add(resHref);
        candidates.push({
          href: resHref,
          type: "contact",
          text: "Contact / Info Page",
          score: 75,
        });
        continue;
      }
    } catch {
      // Ignore malformed href
    }
  }

  // Fallback candidate probes if few were discovered
  if (candidates.length < 3 && !currentHostname.includes("play.google.com")) {
    const origin = parsedUrl.origin;
    const fallbacks: LegacyCrawlCandidate[] = [
      { href: `${origin}/careers`, type: "career", text: "/careers", score: 60 },
      { href: `${origin}/jobs`, type: "career", text: "/jobs", score: 60 },
      { href: `${origin}/contact`, type: "contact", text: "/contact", score: 50 },
      { href: `${origin}/contact-us`, type: "contact", text: "/contact-us", score: 50 },
      {
        href: `https://${baseDomain}/`,
        type: "subdomain",
        text: `Base Domain (${baseDomain})`,
        score: 55,
      },
    ];
    for (const fb of fallbacks) {
      if (!visitedUrls.has(fb.href)) {
        visitedUrls.add(fb.href);
        candidates.push(fb);
      }
    }
  }

  // Sort candidates by priority score descending
  candidates.sort((a, b) => (b.score || 0) - (a.score || 0));

  // Step 4: Crawl top candidate links concurrently (max 8)
  const topCandidates = candidates.slice(0, 8);
  const crawlPromises = topCandidates.map(async (cand) => {
    try {
      const result = await crawlCandidateUrl(cand.href, cand);
      allDiscovered.push(...result.emails);

      // Adaptive Deepening: If it's an App landing page, check for Play Store link inside HTML
      if (cand.type === "app_page" && result.html) {
        const nestedHrefs = [...result.html.matchAll(/href="([^"#][^"]*)"/gi)].map((m) => m[1]);
        for (const nh of nestedHrefs) {
          if (nh.includes("play.google.com/store/apps/details")) {
            try {
              const playUrl = new URL(nh, cand.href).href;
              if (!visitedUrls.has(playUrl)) {
                visitedUrls.add(playUrl);
                const playResult = await crawlCandidateUrl(playUrl, {
                  text: "Google Play Store (from App page)",
                });
                allDiscovered.push(...playResult.emails);
              }
            } catch {
              // Ignore invalid nested URL
            }
          }
        }
      }
    } catch {
      // Ignore candidate crawl failure
    }
  });

  await Promise.all(crawlPromises);

  // Step 5: Deduplicate, categorize, and rank results using legacy background inverted sort
  const ranked = rankLegacyEmails(allDiscovered, currentHostname, "background_inverted");

  return {
    domain: currentHostname,
    baseDomain,
    total: ranked.length,
    emails: ranked,
  };
}

/**
 * Handles incoming command events (e.g. keyboard shortcuts).
 */
export async function handleCommand(command: string): Promise<void> {
  if (command === "autofill_page" && typeof chrome !== "undefined" && chrome.tabs) {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];
      if (tab && tab.id) {
        chrome.tabs.sendMessage(tab.id, { action: "AUTOFILL_NOW" }).catch(() => {});
      }
    } catch {
      // Ignore tab query failure
    }
  }
}

/**
 * Handles runtime messages from popup and content scripts.
 */
export function handleMessage(
  request: BackgroundInboundMessage,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: SmartScanResponse | CrawlUrlResponse | { ok: boolean }) => void
): boolean {
  if (request.action === "TRIGGER_AUTOFILL_ALL_FRAMES") {
    if (typeof chrome !== "undefined" && chrome.tabs && sender.tab && sender.tab.id) {
      chrome.tabs
        .sendMessage(sender.tab.id, { action: "AUTOFILL_NOW", fromTopFrame: true })
        .catch(() => {});
    }
    sendResponse({ ok: true });
    return false;
  }

  if (request.action === "SMART_SCAN_WEBSITE") {
    smartScanWebsite(request.tabUrl, request.tabId)
      .then((res) => sendResponse(res))
      .catch((err: Error) => sendResponse({ error: err.message, emails: [] }));
    return true; // Keep channel open for async response
  }

  if (request.action === "CRAWL_URL") {
    crawlCandidateUrl(request.url, request.candidateInfo)
      .then((res) => sendResponse(res))
      .catch((err: Error) => sendResponse({ error: err.message, emails: [] }));
    return true; // Keep channel open for async response
  }

  return false;
}

// ---------------------------------------------------------------------------
// Extension Runtime Initialization
// ---------------------------------------------------------------------------

if (typeof chrome !== "undefined") {
  // Keyboard shortcut (Alt+Shift+F)
  if (chrome.commands && chrome.commands.onCommand) {
    chrome.commands.onCommand.addListener((command) => {
      handleCommand(command).catch(() => {});
    });
  }

  // Runtime Message Listener
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(
      (
        request: BackgroundInboundMessage,
        sender: chrome.runtime.MessageSender,
        sendResponse: (response: SmartScanResponse | CrawlUrlResponse | { ok: boolean }) => void
      ) => {
        return handleMessage(request, sender, sendResponse);
      }
    );
  }

  // Side Panel configuration: opens side panel on toolbar icon click
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
}
