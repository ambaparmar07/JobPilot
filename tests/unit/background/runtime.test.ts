import { describe, it, expect, beforeAll, vi } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as vm from "node:vm";
import { build } from "vite";
import {
  handleCommand,
  handleMessage,
  crawlCandidateUrl,
  smartScanWebsite,
} from "../../../src/extension/background.js";
import type {
  SmartScanWebsiteRequest,
  CrawlUrlRequest,
  SmartScanResponse,
  CrawlUrlResponse,
} from "../../../src/core/background/types.js";

describe("Phase 1.3 — Production Background Service Worker Runtime", () => {
  const rootDir = path.resolve(__dirname, "../../..");
  const distDir = path.join(rootDir, "dist");
  const backgroundArtifactPath = path.join(distDir, "background.js");
  const legacyBackgroundPath = path.join(rootDir, "scripts", "background.js");

  beforeAll(async () => {
    // Ensure all builds have run if dist/background.js does not exist
    if (!fs.existsSync(backgroundArtifactPath)) {
      await build({ configFile: path.join(rootDir, "vite.config.ts") });
      await build({ configFile: path.join(rootDir, "vite.matcher.config.ts") });
      await build({ configFile: path.join(rootDir, "vite.email.config.ts") });
      await build({ configFile: path.join(rootDir, "vite.background.config.ts") });
    }
  });

  describe("Artifact Verification", () => {
    it("1. generates dist/background.js at the expected path", () => {
      expect(fs.existsSync(backgroundArtifactPath)).toBe(true);
      const stat = fs.statSync(backgroundArtifactPath);
      expect(stat.isFile()).toBe(true);
      expect(stat.size).toBeGreaterThan(0);
    });

    it("2. produces syntactically valid JavaScript code", () => {
      const code = fs.readFileSync(backgroundArtifactPath, "utf-8");
      expect(() => new vm.Script(code)).not.toThrow();
    });

    it("3. does NOT contain top-level ES module syntax (export / import)", () => {
      const code = fs.readFileSync(backgroundArtifactPath, "utf-8");
      expect(code).not.toMatch(/\bexport\s+\{/);
      expect(code).not.toMatch(/\bexport\s+default\b/);
      expect(code).not.toMatch(/\bexport\s+(class|const|let|var|function)\b/);
      expect(code).not.toMatch(/\bimport\s+.*\s+from\s+['"]/);
    });

    it("4. does NOT contain require(", () => {
      const code = fs.readFileSync(backgroundArtifactPath, "utf-8");
      expect(code).not.toMatch(/\brequire\s*\(/);
    });

    it("5. does NOT reference Node built-ins", () => {
      const code = fs.readFileSync(backgroundArtifactPath, "utf-8");
      expect(code).not.toMatch(/\bprocess\.env\b/);
      expect(code).not.toMatch(/\b__dirname\b/);
      expect(code).not.toMatch(/\b__filename\b/);
      expect(code).not.toMatch(/\bBuffer\b/);
      expect(code).not.toMatch(/node:[a-z]+/);
    });
  });

  describe("MV3 Service Worker Sandbox Initialization", () => {
    it("6. initializes cleanly in a realistic Chrome MV3 mock sandbox", () => {
      const code = fs.readFileSync(backgroundArtifactPath, "utf-8");

      let messageListenerAttached = false;
      let commandListenerAttached = false;
      let sidePanelConfigured = false;

      const mockChrome = {
        commands: {
          onCommand: {
            addListener: (fn: unknown) => {
              if (typeof fn === "function") commandListenerAttached = true;
            },
          },
        },
        runtime: {
          onMessage: {
            addListener: (fn: unknown) => {
              if (typeof fn === "function") messageListenerAttached = true;
            },
          },
        },
        sidePanel: {
          setPanelBehavior: () => {
            sidePanelConfigured = true;
            return Promise.resolve();
          },
        },
      };

      const sandbox: Record<string, unknown> = {
        chrome: mockChrome,
        fetch: vi.fn(),
        URL: globalThis.URL,
        AbortController: globalThis.AbortController,
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
      };

      const context = vm.createContext(sandbox);
      expect(() => vm.runInContext(code, context)).not.toThrow();

      expect(messageListenerAttached).toBe(true);
      expect(commandListenerAttached).toBe(true);
      expect(sidePanelConfigured).toBe(true);
    });
  });

  describe("Message Contracts & Dispatching", () => {
    it("7. handles autofill_page command by querying active tab and sending AUTOFILL_NOW", async () => {
      const sentMessages: Array<{ tabId: number; message: unknown }> = [];

      (globalThis as unknown as { chrome: unknown }).chrome = {
        tabs: {
          query: vi.fn().mockResolvedValue([{ id: 42, active: true, currentWindow: true }]),
          sendMessage: vi.fn().mockImplementation((tabId: number, message: unknown) => {
            sentMessages.push({ tabId, message });
            return Promise.resolve();
          }),
        },
      };

      await handleCommand("autofill_page");

      expect(sentMessages).toHaveLength(1);
      expect(sentMessages[0]).toEqual({
        tabId: 42,
        message: { action: "AUTOFILL_NOW" },
      });
    });

    it("8. handles CRAWL_URL message asynchronously and returns true", async () => {
      // Mock fetch returning sample HTML with an email
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        text: () =>
          Promise.resolve(
            "<html><body>Contact our talent team at recruiting@startup.io</body></html>"
          ),
      });
      globalThis.fetch = mockFetch as unknown as typeof fetch;

      const request: CrawlUrlRequest = {
        action: "CRAWL_URL",
        url: "https://startup.io/careers",
        candidateInfo: { text: "Careers" },
      };

      let responsePayload: CrawlUrlResponse | null = null;
      const sendResponse = (res: CrawlUrlResponse) => {
        responsePayload = res;
      };

      const keepOpen = handleMessage(
        request,
        {} as chrome.runtime.MessageSender,
        sendResponse as (r: unknown) => void
      );

      // Must return true for MV3 async sendResponse
      expect(keepOpen).toBe(true);

      // Await async handler completion
      await vi.waitFor(() => {
        expect(responsePayload).not.toBeNull();
      });

      expect(responsePayload).toBeDefined();
      const success = responsePayload as unknown as {
        emails: Array<{ email: string }>;
        url: string;
      };
      expect(success.emails).toHaveLength(1);
      expect(success.emails[0].email).toBe("recruiting@startup.io");
      expect(success.url).toBe("https://startup.io/careers");
    });

    it("9. handles SMART_SCAN_WEBSITE querying active tab DOM and crawling discovered links", async () => {
      // Mock tab DOM returning a mailto email
      (globalThis as unknown as { chrome: unknown }).chrome = {
        tabs: {
          sendMessage: vi
            .fn()
            .mockImplementation(
              (_tabId: number, msg: { action: string }, cb: (res: unknown) => void) => {
                if (msg.action === "EXTRACT_PAGE_EMAILS") {
                  cb({ emails: [{ email: "dom@company.com", source: "Active Page DOM" }] });
                }
              }
            ),
        },
        runtime: {},
      };

      // Mock fetch for the active page and candidates
      const mockFetch = vi.fn().mockImplementation((url: string) => {
        if (url === "https://company.com") {
          return Promise.resolve({
            ok: true,
            text: () =>
              Promise.resolve(
                '<html><body><a href="https://company.com/contact">Contact Us</a><p>Email: info@company.com</p></body></html>'
              ),
          });
        }
        if (url === "https://company.com/contact") {
          return Promise.resolve({
            ok: true,
            text: () =>
              Promise.resolve("<html><body>Reach support at support@company.com</body></html>"),
          });
        }
        return Promise.resolve({ ok: true, text: () => Promise.resolve("") });
      });
      globalThis.fetch = mockFetch as unknown as typeof fetch;

      const request: SmartScanWebsiteRequest = {
        action: "SMART_SCAN_WEBSITE",
        tabUrl: "https://company.com",
        tabId: 99,
      };

      let scanResponse: SmartScanResponse | null = null;
      const sendResponse = (res: SmartScanResponse) => {
        scanResponse = res;
      };

      const keepOpen = handleMessage(
        request,
        {} as chrome.runtime.MessageSender,
        sendResponse as (r: unknown) => void
      );

      expect(keepOpen).toBe(true);

      await vi.waitFor(() => {
        expect(scanResponse).not.toBeNull();
      });

      expect(scanResponse).toBeDefined();
      const successScan = scanResponse as unknown as {
        domain: string;
        baseDomain: string;
        total: number;
        emails: Array<{ email: string }>;
      };
      expect(successScan.domain).toBe("company.com");
      expect(successScan.baseDomain).toBe("company.com");
      expect(successScan.total).toBeGreaterThanOrEqual(1);

      const foundEmails = successScan.emails.map((e) => e.email);
      expect(foundEmails).toContain("dom@company.com");
      expect(foundEmails).toContain("info@company.com");
    });

    it("10. returns false for unknown message actions without breaking channel", () => {
      const sendResponse = vi.fn();
      const handled = handleMessage(
        { action: "UNKNOWN_ACTION" as unknown as "CRAWL_URL", url: "" },
        {} as chrome.runtime.MessageSender,
        sendResponse
      );

      expect(handled).toBe(false);
      expect(sendResponse).not.toHaveBeenCalled();
    });

    it("11. handles malformed URLs gracefully in smartScanWebsite", async () => {
      const res = (await smartScanWebsite("invalid-url-string")) as {
        domain: string;
        total: number;
        emails: unknown[];
      };
      expect(res.domain).toBe("unknown");
      expect(res.total).toBe(0);
      expect(res.emails).toEqual([]);
    });

    it("12. handles fetch network errors gracefully in crawlCandidateUrl", async () => {
      globalThis.fetch = vi.fn().mockRejectedValue(new Error("Network connection refused"));

      const res = await crawlCandidateUrl("https://failed-site.org/careers");
      expect(res.emails).toEqual([]);
      expect(res.url).toBe("https://failed-site.org/careers");
      expect(res.html).toBe("");
    });
  });

  describe("Legacy Integrity", () => {
    it("13. preserves legacy scripts/background.js file unchanged on disk", () => {
      expect(fs.existsSync(legacyBackgroundPath)).toBe(true);
      const content = fs.readFileSync(legacyBackgroundPath, "utf-8");
      expect(content).toContain("Background Service Worker for Manifest V3");
      expect(content).toContain("smartScanWebsite");
      expect(content).toContain("crawlCandidateUrl");
    });
  });
});
