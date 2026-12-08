import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as vm from "node:vm";
import { build } from "vite";

describe("Phase 1.2 — Production Classic Email Finder Runtime Artifact", () => {
  const rootDir = path.resolve(__dirname, "../../..");
  const distDir = path.join(rootDir, "dist");
  const emailFinderArtifactPath = path.join(distDir, "emailFinder.js");
  const legacyEmailFinderPath = path.join(rootDir, "scripts", "emailFinder.js");
  const manifestPath = path.join(rootDir, "manifest.json");

  beforeAll(async () => {
    // Ensure all builds have run if dist/emailFinder.js does not exist
    if (!fs.existsSync(emailFinderArtifactPath)) {
      await build({
        configFile: path.join(rootDir, "vite.config.ts"),
      });
      await build({
        configFile: path.join(rootDir, "vite.matcher.config.ts"),
      });
      await build({
        configFile: path.join(rootDir, "vite.email.config.ts"),
      });
    }
  });

  it("1. build produces the emailFinder artifact at the expected path", () => {
    expect(fs.existsSync(emailFinderArtifactPath)).toBe(true);
    const stat = fs.statSync(emailFinderArtifactPath);
    expect(stat.isFile()).toBe(true);
    expect(stat.size).toBeGreaterThan(0);
  });

  it("2. emailFinder artifact is syntactically valid JavaScript", () => {
    const code = fs.readFileSync(emailFinderArtifactPath, "utf-8");
    expect(() => new vm.Script(code)).not.toThrow();
  });

  it("3. emailFinder artifact does NOT contain top-level ES module syntax", () => {
    const code = fs.readFileSync(emailFinderArtifactPath, "utf-8");
    expect(code).not.toMatch(/\bexport\s+\{/);
    expect(code).not.toMatch(/\bexport\s+default\b/);
    expect(code).not.toMatch(/\bexport\s+(class|const|let|var|function)\b/);
    expect(code).not.toMatch(/\bimport\s+.*\s+from\s+['"]/);
  });

  it("4. emailFinder artifact does NOT contain require(", () => {
    const code = fs.readFileSync(emailFinderArtifactPath, "utf-8");
    expect(code).not.toMatch(/\brequire\s*\(/);
  });

  it("5. emailFinder artifact does NOT reference Node.js built-ins", () => {
    const code = fs.readFileSync(emailFinderArtifactPath, "utf-8");
    expect(code).not.toMatch(/\bprocess\.env\b/);
    expect(code).not.toMatch(/\b__dirname\b/);
    expect(code).not.toMatch(/\b__filename\b/);
    expect(code).not.toMatch(/\bBuffer\b/);
    expect(code).not.toMatch(/node:[a-z]+/);
  });

  it("6. loads and evaluates cleanly in a browser-like sandbox exposing window.EmailFinder", () => {
    const code = fs.readFileSync(emailFinderArtifactPath, "utf-8");

    const sandboxWindow: Record<string, unknown> = {
      location: {
        origin: "https://example.com",
        hostname: "example.com",
        href: "https://example.com/about",
      },
    };
    const sandbox: Record<string, unknown> = {
      window: sandboxWindow,
      globalThis: sandboxWindow,
      document: {
        querySelectorAll: () => [],
        body: { innerText: "" },
      },
      URL: globalThis.URL,
    };
    sandboxWindow.window = sandboxWindow;
    sandboxWindow.globalThis = sandboxWindow;

    const context = vm.createContext(sandbox);
    vm.runInContext(code, context);

    const win = sandbox.window as Record<string, unknown>;
    expect(win.EmailFinder).toBeDefined();

    const ef = win.EmailFinder as Record<string, unknown>;
    expect(typeof ef.cleanEmail).toBe("function");
    expect(typeof ef.extractEmailsFromText).toBe("function");
    expect(typeof ef.extractFromDOM).toBe("function");
    expect(typeof ef.findCandidateLinks).toBe("function");
    expect(typeof ef.categorizeEmail).toBe("function");
    expect(typeof ef.scanAndCrawlWebsite).toBe("function");
  });

  it("7. executes cleanEmail and extractEmailsFromText correctly inside the sandbox", () => {
    const code = fs.readFileSync(emailFinderArtifactPath, "utf-8");

    const sandboxWindow: Record<string, unknown> = {
      location: { hostname: "company.com", href: "https://company.com" },
    };
    const sandbox: Record<string, unknown> = {
      window: sandboxWindow,
      globalThis: sandboxWindow,
      document: { querySelectorAll: () => [], body: { innerText: "" } },
      URL: globalThis.URL,
    };
    sandboxWindow.window = sandboxWindow;
    sandboxWindow.globalThis = sandboxWindow;

    const context = vm.createContext(sandbox);
    vm.runInContext(code, context);

    const ef = sandboxWindow.EmailFinder as {
      cleanEmail: (raw: string) => string | null;
      extractEmailsFromText: (
        text: string,
        label?: string
      ) => Array<{ email: string; source: string }>;
    };

    expect(ef.cleanEmail("<talent@company.com>")).toBe("talent@company.com");
    expect(ef.cleanEmail("info@sentry.io")).toBeNull();
    expect(ef.cleanEmail("avatar@gravatar.com")).toBeNull();
    expect(ef.cleanEmail("image@company.png")).toBeNull();

    const text =
      "Please reach out to careers@company.com or contact our team at hello@company.com.";
    const extracted = ef.extractEmailsFromText(text, "Job Post");
    expect(extracted).toHaveLength(2);
    expect(extracted[0]).toEqual({ email: "careers@company.com", source: "Job Post" });
    expect(extracted[1]).toEqual({ email: "hello@company.com", source: "Job Post" });
  });

  it("8. executes categorizeEmail preserving exact legacy categories and priorities", () => {
    const code = fs.readFileSync(emailFinderArtifactPath, "utf-8");

    const sandboxWindow: Record<string, unknown> = {
      location: { hostname: "company.com", href: "https://company.com" },
    };
    const sandbox: Record<string, unknown> = {
      window: sandboxWindow,
      globalThis: sandboxWindow,
      document: { querySelectorAll: () => [], body: { innerText: "" } },
      URL: globalThis.URL,
    };
    sandboxWindow.window = sandboxWindow;
    sandboxWindow.globalThis = sandboxWindow;

    const context = vm.createContext(sandbox);
    vm.runInContext(code, context);

    const ef = sandboxWindow.EmailFinder as {
      categorizeEmail: (
        email: string,
        source?: string
      ) => { priority: number; category: string; label: string; tag: string };
    };

    const careers = ef.categorizeEmail("recruiter@company.com");
    expect(careers).toEqual({
      priority: 1,
      category: "careers",
      label: "Careers & Hiring",
      tag: "Best for Jobs",
    });

    const contact = ef.categorizeEmail("hello@company.com");
    expect(contact).toEqual({
      priority: 2,
      category: "contact",
      label: "Contact & Team",
      tag: "General Inquiries",
    });

    const support = ef.categorizeEmail("support@company.com");
    expect(support).toEqual({
      priority: 3,
      category: "support",
      label: "Customer Support",
      tag: "Support & Help",
    });

    const other = ef.categorizeEmail("john.smith@company.com");
    expect(other).toEqual({
      priority: 4,
      category: "other",
      label: "General Email",
      tag: "Direct Contact",
    });
  });

  it("9. executes extractFromDOM with realistic DOM nodes", () => {
    const code = fs.readFileSync(emailFinderArtifactPath, "utf-8");

    const mailtoElem = {
      getAttribute: (attr: string) =>
        attr === "href" ? "mailto:hr@company.com?subject=Job" : null,
    };
    const metaElem = {
      getAttribute: (attr: string) => (attr === "content" ? "contact@company.com" : null),
    };
    const footerElem = {
      innerText: "Questions? Write to info@company.com anytime.",
    };

    const mockDoc = {
      querySelectorAll: (selector: string) => {
        if (selector.includes('a[href^="mailto:"]')) return [mailtoElem];
        if (selector.includes("meta")) return [metaElem];
        if (selector.includes("footer")) return [footerElem];
        return [];
      },
      body: {
        innerText: "General inquiry to press@company.com.",
      },
    };

    const sandboxWindow: Record<string, unknown> = {
      location: { hostname: "company.com", href: "https://company.com" },
    };
    const sandbox: Record<string, unknown> = {
      window: sandboxWindow,
      globalThis: sandboxWindow,
      document: mockDoc,
      URL: globalThis.URL,
    };
    sandboxWindow.window = sandboxWindow;
    sandboxWindow.globalThis = sandboxWindow;

    const context = vm.createContext(sandbox);
    vm.runInContext(code, context);

    const ef = sandboxWindow.EmailFinder as {
      extractFromDOM: (doc?: unknown, label?: string) => Array<{ email: string; source: string }>;
    };

    const found = ef.extractFromDOM(mockDoc, "Test Page");
    expect(found.some((e) => e.email === "hr@company.com")).toBe(true);
    expect(found.some((e) => e.email === "contact@company.com")).toBe(true);
    expect(found.some((e) => e.email === "info@company.com")).toBe(true);
    expect(found.some((e) => e.email === "press@company.com")).toBe(true);
  });

  it("10. executes scanAndCrawlWebsite and returns legacy crawl result shape", async () => {
    const code = fs.readFileSync(emailFinderArtifactPath, "utf-8");

    const mockDoc = {
      querySelectorAll: () => [],
      body: {
        innerText: "We are hiring! Send your resume to careers@company.com or hr@company.com",
      },
    };

    const sandboxWindow: Record<string, unknown> = {
      location: {
        origin: "https://company.com",
        hostname: "company.com",
        href: "https://company.com",
      },
    };
    const sandbox: Record<string, unknown> = {
      window: sandboxWindow,
      globalThis: sandboxWindow,
      document: mockDoc,
      URL: globalThis.URL,
    };
    sandboxWindow.window = sandboxWindow;
    sandboxWindow.globalThis = sandboxWindow;

    const context = vm.createContext(sandbox);
    vm.runInContext(code, context);

    const ef = sandboxWindow.EmailFinder as {
      scanAndCrawlWebsite: (cb?: (text: string) => void) => Promise<{
        domain: string;
        total: number;
        emails: Array<{ email: string; priority: number }>;
      }>;
    };

    let progressStatus = "";
    const res = await ef.scanAndCrawlWebsite((status) => {
      progressStatus = status;
    });

    expect(res).toBeDefined();
    expect(res.domain).toBe("company.com");
    expect(res.total).toBe(2);
    expect(res.emails).toHaveLength(2);
    expect(res.emails[0].priority).toBe(1); // careers priority
    expect(progressStatus).toContain("Done!");
  });

  it("11. preserves legacy scripts/emailFinder.js unchanged on disk as rollback reference", () => {
    expect(fs.existsSync(legacyEmailFinderPath)).toBe(true);
    const content = fs.readFileSync(legacyEmailFinderPath, "utf-8");
    expect(content).toContain("Ultra-Smart Email Crawler & Finder");
    expect(content).toContain("window.EmailFinder = {");
  });

  it("12. validates manifest content script ordering when production wiring is active", () => {
    const manifestContent = fs.readFileSync(manifestPath, "utf-8");
    const manifest = JSON.parse(manifestContent);

    const mainContentScript = manifest.content_scripts.find((cs: { matches: string[] }) =>
      cs.matches.includes("<all_urls>")
    );
    expect(mainContentScript).toBeDefined();

    const jsList: string[] = mainContentScript.js;

    // Strict ordering required:
    // 1. data/defaultProfile.js
    // 2. dist/matcher.js
    // 3. dist/emailFinder.js (Email Finder runtime)
    // 4. scripts/content.js
    expect(jsList[0]).toBe("data/defaultProfile.js");
    expect(jsList[1]).toBe("dist/matcher.js");
    expect(jsList[2]).toBe("dist/emailFinder.js");
    expect(jsList[3]).toBe("scripts/content.js");
  });
});
