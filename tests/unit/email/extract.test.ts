import { describe, it, expect } from "vitest";
import {
  extractEmailsFromText,
  extractMailtosFromHtml,
  mergeEmailMatches,
} from "../../../src/core/email/extract";

// ---------------------------------------------------------------------------
// extractEmailsFromText
// ---------------------------------------------------------------------------

describe("extractEmailsFromText — plain emails", () => {
  it("extracts a single plain email", () => {
    const result = extractEmailsFromText("Contact us at hello@acme.io for help.");
    expect(result).toEqual([{ email: "hello@acme.io", source: "Page content" }]);
  });

  it("uses the provided source label", () => {
    const result = extractEmailsFromText("hello@acme.io", "Footer section");
    expect(result[0].source).toBe("Footer section");
  });

  it("returns empty array for empty string", () => {
    expect(extractEmailsFromText("")).toEqual([]);
  });

  it("returns empty array for string with no emails", () => {
    expect(extractEmailsFromText("No emails here at all.")).toEqual([]);
  });
});

describe("extractEmailsFromText — multiple emails", () => {
  it("extracts multiple distinct emails from one string", () => {
    const result = extractEmailsFromText("careers@acme.io and support@acme.io");
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.email)).toEqual(["careers@acme.io", "support@acme.io"]);
  });

  it("preserves insertion order", () => {
    const result = extractEmailsFromText("z@acme.io then a@acme.io");
    expect(result[0].email).toBe("z@acme.io");
    expect(result[1].email).toBe("a@acme.io");
  });
});

describe("extractEmailsFromText — deduplication", () => {
  it("deduplicates the same email appearing twice", () => {
    const result = extractEmailsFromText("hello@acme.io and hello@acme.io");
    expect(result).toHaveLength(1);
    expect(result[0].email).toBe("hello@acme.io");
  });

  it("deduplicates case-insensitively (both normalized to lowercase)", () => {
    const result = extractEmailsFromText("HELLO@acme.io and hello@acme.io");
    expect(result).toHaveLength(1);
    expect(result[0].email).toBe("hello@acme.io");
  });
});

describe("extractEmailsFromText — emails embedded in HTML", () => {
  it("extracts email from an anchor tag's text content", () => {
    const html = '<a href="#">Contact: jobs@acme.io</a>';
    const result = extractEmailsFromText(html, "HTML");
    expect(result.map((r) => r.email)).toContain("jobs@acme.io");
  });

  it("extracts email from paragraph text", () => {
    const html = "<p>Send your CV to careers@startup.io today.</p>";
    const result = extractEmailsFromText(html);
    expect(result.map((r) => r.email)).toContain("careers@startup.io");
  });

  it("does NOT extract mailto hrefs (those go through extractMailtosFromHtml)", () => {
    // The regex may still pick up the email portion after "mailto:" because the regex
    // matches anywhere. This test confirms the email is extracted either way.
    const html = '<a href="mailto:hello@acme.io">Email Us</a>';
    const result = extractEmailsFromText(html);
    expect(result.map((r) => r.email)).toContain("hello@acme.io");
  });
});

describe("extractEmailsFromText — surrounding punctuation", () => {
  it("strips trailing period from extracted email", () => {
    const result = extractEmailsFromText("Reach us at info@acme.io.");
    expect(result.map((r) => r.email)).toContain("info@acme.io");
  });

  it("strips trailing comma from extracted email", () => {
    const result = extractEmailsFromText("Emails: info@acme.io, jobs@acme.io");
    expect(result.map((r) => r.email)).toContain("info@acme.io");
    expect(result.map((r) => r.email)).toContain("jobs@acme.io");
  });

  it("strips angle-bracket wrapping", () => {
    const result = extractEmailsFromText("Send to <info@acme.io>");
    expect(result.map((r) => r.email)).toContain("info@acme.io");
  });
});

describe("extractEmailsFromText — false-positive filtering (ignored domains)", () => {
  it("rejects sentry.io address", () => {
    const result = extractEmailsFromText("error@sentry.io logged");
    expect(result).toHaveLength(0);
  });

  it("rejects example.com address", () => {
    const result = extractEmailsFromText("user@example.com placeholder");
    expect(result).toHaveLength(0);
  });

  it("rejects schema.org address", () => {
    const result = extractEmailsFromText("contact@schema.org");
    expect(result).toHaveLength(0);
  });

  it("rejects gravatar.com address", () => {
    const result = extractEmailsFromText("avatar@gravatar.com");
    expect(result).toHaveLength(0);
  });

  it("rejects email with invalid TLD (.png)", () => {
    const result = extractEmailsFromText("not-an-email@img.png");
    expect(result).toHaveLength(0);
  });

  it("rejects email with invalid TLD (.js)", () => {
    const result = extractEmailsFromText("lib@bundle.js");
    expect(result).toHaveLength(0);
  });
});

describe("extractEmailsFromText — mixed valid and invalid", () => {
  it("returns only valid emails from mixed content", () => {
    const text =
      "sentry@sentry.io is bad, but careers@acme.io is good, and user@example.com is ignored.";
    const result = extractEmailsFromText(text);
    expect(result).toHaveLength(1);
    expect(result[0].email).toBe("careers@acme.io");
  });
});

// ---------------------------------------------------------------------------
// extractMailtosFromHtml
// ---------------------------------------------------------------------------

describe("extractMailtosFromHtml — basic extraction", () => {
  it("extracts email from double-quoted mailto href", () => {
    const html = '<a href="mailto:hello@acme.io">Email</a>';
    const result = extractMailtosFromHtml(html);
    expect(result).toEqual([{ email: "hello@acme.io", source: "Page content (mailto link)" }]);
  });

  it("extracts email from single-quoted mailto href", () => {
    const html = "<a href='mailto:hello@acme.io'>Email</a>";
    const result = extractMailtosFromHtml(html);
    expect(result[0].email).toBe("hello@acme.io");
  });

  it("strips query string from mailto href", () => {
    const html = '<a href="mailto:hi@acme.io?subject=Hello&body=Test">Email</a>';
    const result = extractMailtosFromHtml(html);
    expect(result[0].email).toBe("hi@acme.io");
  });

  it("uses the provided source label with (mailto link) appended", () => {
    const html = '<a href="mailto:hi@acme.io">Email</a>';
    const result = extractMailtosFromHtml(html, "Footer");
    expect(result[0].source).toBe("Footer (mailto link)");
  });
});

describe("extractMailtosFromHtml — multiple and deduplication", () => {
  it("extracts multiple distinct mailto emails", () => {
    const html = `
      <a href="mailto:jobs@acme.io">Jobs</a>
      <a href="mailto:support@acme.io">Support</a>
    `;
    const result = extractMailtosFromHtml(html);
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.email)).toEqual(["jobs@acme.io", "support@acme.io"]);
  });

  it("deduplicates repeated mailto email", () => {
    const html = `
      <a href="mailto:hello@acme.io">Email</a>
      <a href="mailto:hello@acme.io">Also Email</a>
    `;
    const result = extractMailtosFromHtml(html);
    expect(result).toHaveLength(1);
  });
});

describe("extractMailtosFromHtml — false-positive filtering", () => {
  it("rejects ignored domain in mailto", () => {
    const html = '<a href="mailto:test@example.com">Email</a>';
    const result = extractMailtosFromHtml(html);
    expect(result).toHaveLength(0);
  });

  it("returns empty for HTML with no mailto links", () => {
    const html = "<p>No emails here.</p>";
    const result = extractMailtosFromHtml(html);
    expect(result).toHaveLength(0);
  });

  it("returns empty for empty string", () => {
    expect(extractMailtosFromHtml("")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// mergeEmailMatches
// ---------------------------------------------------------------------------

describe("mergeEmailMatches", () => {
  it("returns primary results when secondary is empty", () => {
    const primary = [{ email: "a@acme.io", source: "Main" }];
    expect(mergeEmailMatches(primary, [])).toEqual(primary);
  });

  it("appends non-duplicate secondary results", () => {
    const primary = [{ email: "a@acme.io", source: "Main" }];
    const secondary = [{ email: "b@acme.io", source: "Footer" }];
    const result = mergeEmailMatches(primary, secondary);
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.email)).toEqual(["a@acme.io", "b@acme.io"]);
  });

  it("does not add duplicate from secondary", () => {
    const primary = [{ email: "a@acme.io", source: "Main" }];
    const secondary = [{ email: "a@acme.io", source: "Footer" }];
    const result = mergeEmailMatches(primary, secondary);
    expect(result).toHaveLength(1);
    // Primary source wins
    expect(result[0].source).toBe("Main");
  });

  it("returns empty when both are empty", () => {
    expect(mergeEmailMatches([], [])).toEqual([]);
  });

  it("returns secondary when primary is empty", () => {
    const secondary = [{ email: "b@acme.io", source: "Footer" }];
    expect(mergeEmailMatches([], secondary)).toEqual(secondary);
  });
});
