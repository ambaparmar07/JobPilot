import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as vm from "node:vm";
import { build } from "vite";

describe("Phase 1.1 — Production Classic Matcher Runtime Artifact", () => {
  const rootDir = path.resolve(__dirname, "../../..");
  const distDir = path.join(rootDir, "dist");
  const matcherArtifactPath = path.join(distDir, "matcher.js");
  const legacyMatcherPath = path.join(rootDir, "scripts", "matcher.js");
  const manifestPath = path.join(rootDir, "manifest.json");

  beforeAll(async () => {
    // Ensure both builds have run if dist/matcher.js does not exist
    if (!fs.existsSync(matcherArtifactPath)) {
      await build({
        configFile: path.join(rootDir, "vite.config.ts"),
      });
      await build({
        configFile: path.join(rootDir, "vite.matcher.config.ts"),
      });
    }
  });

  it("1. build produces the matcher artifact at the expected path", () => {
    expect(fs.existsSync(matcherArtifactPath)).toBe(true);
    const stat = fs.statSync(matcherArtifactPath);
    expect(stat.isFile()).toBe(true);
    expect(stat.size).toBeGreaterThan(0);
  });

  it("2. matcher artifact is syntactically valid JavaScript", () => {
    const code = fs.readFileSync(matcherArtifactPath, "utf-8");
    expect(() => new vm.Script(code)).not.toThrow();
  });

  it("3. matcher artifact does NOT contain top-level ES module syntax (export / import)", () => {
    const code = fs.readFileSync(matcherArtifactPath, "utf-8");
    // Should NOT have top-level export or import
    expect(code).not.toMatch(/\bexport\s+\{/);
    expect(code).not.toMatch(/\bexport\s+default\b/);
    expect(code).not.toMatch(/\bexport\s+(class|const|let|var|function)\b/);
    expect(code).not.toMatch(/\bimport\s+.*\s+from\s+['"]/);
  });

  it("4. matcher artifact does NOT contain require(", () => {
    const code = fs.readFileSync(matcherArtifactPath, "utf-8");
    expect(code).not.toMatch(/\brequire\s*\(/);
  });

  it("5. matcher artifact does NOT reference Node.js built-ins", () => {
    const code = fs.readFileSync(matcherArtifactPath, "utf-8");
    expect(code).not.toMatch(/\bprocess\.env\b/);
    expect(code).not.toMatch(/\b__dirname\b/);
    expect(code).not.toMatch(/\b__filename\b/);
    expect(code).not.toMatch(/\bBuffer\b/);
    expect(code).not.toMatch(/node:[a-z]+/);
  });

  it("6. loads and evaluates cleanly in a browser-like sandbox exposing window.FormMatcher and window.FIELD_RULES", () => {
    const code = fs.readFileSync(matcherArtifactPath, "utf-8");

    // Create a sandboxed browser-like window context
    const sandboxWindow: Record<string, unknown> = {};
    const sandbox: Record<string, unknown> = {
      window: sandboxWindow,
      globalThis: sandboxWindow,
      document: {
        body: {},
        getElementById: () => null,
        querySelector: () => null,
      },
    };
    sandboxWindow.window = sandboxWindow;
    sandboxWindow.globalThis = sandboxWindow;

    const context = vm.createContext(sandbox);
    vm.runInContext(code, context);

    // Verify window globals were populated
    const win = sandbox.window as Record<string, unknown>;
    expect(win.FormMatcher).toBeDefined();
    expect(win.FIELD_RULES).toBeDefined();

    const FormMatcher = win.FormMatcher as {
      getElementContext: (el: unknown) => string;
      matchElement: (el: unknown, profile: unknown) => unknown;
      matchContext: (ctx: string, profile: unknown) => unknown;
    };
    expect(typeof FormMatcher.getElementContext).toBe("function");
    expect(typeof FormMatcher.matchElement).toBe("function");
    expect(typeof FormMatcher.matchContext).toBe("function");

    const rules = win.FIELD_RULES as Array<{ key: string }>;
    expect(Array.isArray(rules)).toBe(true);
    expect(rules.length).toBeGreaterThanOrEqual(48);
  });

  it("7. executes matchContext and matchElement successfully inside the sandbox", () => {
    const code = fs.readFileSync(matcherArtifactPath, "utf-8");

    const sandboxWindow: Record<string, unknown> = {};
    const sandbox: Record<string, unknown> = {
      window: sandboxWindow,
      globalThis: sandboxWindow,
      document: {
        body: {},
        getElementById: () => null,
        querySelector: () => null,
      },
    };
    sandboxWindow.window = sandboxWindow;
    sandboxWindow.globalThis = sandboxWindow;

    const context = vm.createContext(sandbox);
    vm.runInContext(code, context);

    const win = sandbox.window as Record<string, unknown>;
    const FormMatcher = win.FormMatcher as {
      matchContext: (
        ctx: string,
        profile: unknown
      ) => { key: string; value: string; isCustom?: boolean } | null;
      matchElement: (
        el: unknown,
        profile: unknown
      ) => { key: string; value: string; isCustom?: boolean } | null;
    };

    const profile = {
      firstName: "Jane",
      lastName: "Doe",
      email: "jane.doe@example.com",
      phone: "555-123-4567",
      customFields: [{ key: "preferred pronoun", value: "she/her" }],
    };

    // Standard matchContext
    const emailMatch = FormMatcher.matchContext("email address", profile);
    expect(emailMatch).not.toBeNull();
    expect(emailMatch?.key).toBe("email");
    expect(emailMatch?.value).toBe("jane.doe@example.com");

    // Custom field matchContext
    const customMatch = FormMatcher.matchContext("preferred pronoun", profile);
    expect(customMatch).not.toBeNull();
    expect(customMatch?.key).toBe("preferred pronoun");
    expect(customMatch?.value).toBe("she/her");
    expect(customMatch?.isCustom).toBe(true);

    // Negative pattern / no match
    const noMatch = FormMatcher.matchContext("random unknown field 12345", profile);
    expect(noMatch).toBeNull();

    // Mock DOM Element matchElement (exact contract from scripts/content.js:305)
    const el = {
      id: "first_name",
      name: "applicant_first_name",
      labels: [{ innerText: "First Name *" }],
    };
    const elementMatch = FormMatcher.matchElement(el, profile);
    expect(elementMatch).not.toBeNull();
    expect(elementMatch?.key).toBe("firstName");
    expect(elementMatch?.value).toBe("Jane");
  });

  it("8. preserves the legacy scripts/matcher.js file intact on disk as rollback reference", () => {
    expect(fs.existsSync(legacyMatcherPath)).toBe(true);
    const content = fs.readFileSync(legacyMatcherPath, "utf-8");
    expect(content).toContain("Smart Form Matching Engine");
    expect(content).toContain("window.FormMatcher = FormMatcher;");
    expect(content).toContain("window.FIELD_RULES = FIELD_RULES;");
  });

  it("9. validates manifest content script ordering when production wiring is active", () => {
    const manifestContent = fs.readFileSync(manifestPath, "utf-8");
    const manifest = JSON.parse(manifestContent);

    const mainContentScript = manifest.content_scripts.find((cs: { matches: string[] }) =>
      cs.matches.includes("<all_urls>")
    );
    expect(mainContentScript).toBeDefined();

    const jsList: string[] = mainContentScript.js;

    // Verify ordering requirements:
    // 1. profile/default data
    // 2. matcher runtime (dist/matcher.js)
    // 3. email finder
    // 4. content runtime
    expect(jsList[0]).toBe("data/defaultProfile.js");
    expect(jsList[1]).toBe("dist/matcher.js");
    expect(jsList[2]).toMatch(/(dist|scripts)\/emailFinder\.js/);
    expect(jsList[3]).toBe("scripts/content.js");
  });
});
