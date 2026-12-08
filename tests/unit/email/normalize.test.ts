import { describe, it, expect } from "vitest";
import {
  cleanEmail,
  cleanMailtoHref,
  getBaseDomain,
  IGNORED_EMAIL_DOMAINS,
  INVALID_TLD_EXTENSIONS,
} from "../../../src/core/email/normalize";

describe("cleanEmail — lowercase normalization", () => {
  it("lowercases uppercase input", () => {
    expect(cleanEmail("JOBS@ACME.COM")).toBe("jobs@acme.com");
  });

  it("lowercases mixed-case input", () => {
    expect(cleanEmail("Jobs@Acme.Com")).toBe("jobs@acme.com");
  });
});

describe("cleanEmail — leading/trailing punctuation stripping", () => {
  it("strips trailing period", () => {
    expect(cleanEmail("hello@acme.io.")).toBe("hello@acme.io");
  });

  it("strips trailing comma", () => {
    expect(cleanEmail("hello@acme.io,")).toBe("hello@acme.io");
  });

  it("strips trailing semicolon", () => {
    expect(cleanEmail("hello@acme.io;")).toBe("hello@acme.io");
  });

  it("strips trailing closing angle bracket", () => {
    expect(cleanEmail("hello@acme.io>")).toBe("hello@acme.io");
  });

  it("strips trailing closing square bracket", () => {
    expect(cleanEmail("hello@acme.io]")).toBe("hello@acme.io");
  });

  it("strips trailing single quote", () => {
    expect(cleanEmail("hello@acme.io'")).toBe("hello@acme.io");
  });

  it("strips trailing double quote", () => {
    expect(cleanEmail('hello@acme.io"')).toBe("hello@acme.io");
  });

  it("strips leading angle bracket", () => {
    expect(cleanEmail("<hello@acme.io")).toBe("hello@acme.io");
  });

  it("strips leading parenthesis", () => {
    expect(cleanEmail("(hello@acme.io")).toBe("hello@acme.io");
  });

  it("strips leading single quote", () => {
    expect(cleanEmail("'hello@acme.io")).toBe("hello@acme.io");
  });

  it("strips leading double quote", () => {
    expect(cleanEmail('"hello@acme.io')).toBe("hello@acme.io");
  });

  it("strips both leading and trailing punctuation", () => {
    expect(cleanEmail("<hello@acme.io>")).toBe("hello@acme.io");
  });
});

describe("cleanEmail — length validation", () => {
  it("length 5 is valid (legacy rejects only < 5)", () => {
    // Legacy: if (email.length < 5) return null — so length 5 is valid
    expect(cleanEmail("a@b.c")).toBe("a@b.c");
    // No dot in domain — rejected by structural check
    expect(cleanEmail("a@bc")).toBeNull();
  });

  it("accepts minimum valid length", () => {
    expect(cleanEmail("a@b.co")).toBe("a@b.co"); // length 6
  });

  it("rejects strings longer than 70 characters", () => {
    const long = "a".repeat(60) + "@acme.com"; // 69 chars = ok
    expect(cleanEmail(long)).toBe(long.toLowerCase());

    const tooLong = "a".repeat(62) + "@acme.com"; // 71 chars
    expect(cleanEmail(tooLong)).toBeNull();
  });
});

describe("cleanEmail — structural validation", () => {
  it("rejects strings with no @", () => {
    expect(cleanEmail("notanemail")).toBeNull();
  });

  it("rejects strings with multiple @", () => {
    expect(cleanEmail("a@b@c.com")).toBeNull();
  });

  it("rejects missing local-part", () => {
    expect(cleanEmail("@acme.com")).toBeNull();
  });

  it("rejects missing domain", () => {
    expect(cleanEmail("user@")).toBeNull();
  });

  it("rejects domain without dot", () => {
    expect(cleanEmail("user@localhost")).toBeNull();
  });
});

describe("cleanEmail — invalid TLD filtering", () => {
  it("rejects .png TLD", () => {
    expect(cleanEmail("image@acme.png")).toBeNull();
  });

  it("rejects .js TLD", () => {
    expect(cleanEmail("user@lib.js")).toBeNull();
  });

  it("rejects .css TLD", () => {
    expect(cleanEmail("user@styles.css")).toBeNull();
  });

  it("rejects .html TLD", () => {
    expect(cleanEmail("user@page.html")).toBeNull();
  });

  it("accepts legitimate .io TLD", () => {
    expect(cleanEmail("user@app.io")).toBe("user@app.io");
  });

  it("accepts legitimate .dev TLD", () => {
    expect(cleanEmail("user@app.dev")).toBe("user@app.dev");
  });
});

describe("cleanEmail — ignored domain filtering", () => {
  it("rejects sentry.io email", () => {
    expect(cleanEmail("errors@sentry.io")).toBeNull();
  });

  it("rejects example.com email", () => {
    expect(cleanEmail("test@example.com")).toBeNull();
  });

  it("rejects yourdomain.com email", () => {
    expect(cleanEmail("you@yourdomain.com")).toBeNull();
  });

  it("rejects subdomain of ignored domain", () => {
    expect(cleanEmail("user@mail.sentry.io")).toBeNull();
  });

  it("accepts a domain that contains but is not an ignored domain", () => {
    // "notsentry.io" is NOT ignored — must be exact or sub of sentry.io
    expect(cleanEmail("user@notsentry.io")).toBe("user@notsentry.io");
  });

  it("rejects gravatar.com email", () => {
    expect(cleanEmail("avatar@gravatar.com")).toBeNull();
  });

  it("rejects schema.org email", () => {
    expect(cleanEmail("contact@schema.org")).toBeNull();
  });
});

describe("cleanEmail — null/empty input", () => {
  it("returns null for null-like empty string", () => {
    expect(cleanEmail("")).toBeNull();
  });

  it("returns null for whitespace-only string", () => {
    expect(cleanEmail("   ")).toBeNull();
  });
});

describe("cleanEmail — whitespace trimming", () => {
  it("trims surrounding whitespace before processing", () => {
    expect(cleanEmail("  hello@acme.io  ")).toBe("hello@acme.io");
  });
});

describe("cleanEmail — valid addresses", () => {
  it("accepts standard email", () => {
    expect(cleanEmail("hello@acme.com")).toBe("hello@acme.com");
  });

  it("accepts plus-tagged email", () => {
    expect(cleanEmail("user+tag@acme.com")).toBe("user+tag@acme.com");
  });

  it("accepts email with subdomain", () => {
    expect(cleanEmail("hr@mail.acme.com")).toBe("hr@mail.acme.com");
  });

  it("accepts careers-style email", () => {
    expect(cleanEmail("careers@startup.io")).toBe("careers@startup.io");
  });
});

describe("cleanMailtoHref", () => {
  it("strips mailto: prefix", () => {
    expect(cleanMailtoHref("mailto:hello@acme.io")).toBe("hello@acme.io");
  });

  it("strips mailto: prefix (case-insensitive)", () => {
    expect(cleanMailtoHref("MAILTO:hello@acme.io")).toBe("hello@acme.io");
  });

  it("strips query string after ?", () => {
    expect(cleanMailtoHref("mailto:hello@acme.io?subject=Hi")).toBe("hello@acme.io");
  });

  it("returns null for ignored domain in mailto", () => {
    expect(cleanMailtoHref("mailto:test@example.com")).toBeNull();
  });

  it("returns null for invalid email in mailto", () => {
    expect(cleanMailtoHref("mailto:notanemail")).toBeNull();
  });

  it("returns cleaned email for valid address", () => {
    expect(cleanMailtoHref("mailto:JOBS@Acme.IO")).toBe("jobs@acme.io");
  });
});

describe("getBaseDomain", () => {
  it("returns last two labels for a subdomain", () => {
    expect(getBaseDomain("careers.acme.com")).toBe("acme.com");
  });

  it("returns self for a two-label domain", () => {
    expect(getBaseDomain("acme.com")).toBe("acme.com");
  });

  it("returns self for a single-label hostname", () => {
    expect(getBaseDomain("localhost")).toBe("localhost");
  });

  it("lowercases the result", () => {
    expect(getBaseDomain("CAREERS.ACME.COM")).toBe("acme.com");
  });

  it("handles deep subdomains", () => {
    expect(getBaseDomain("deep.sub.domain.acme.com")).toBe("acme.com");
  });
});

describe("IGNORED_EMAIL_DOMAINS constant", () => {
  it("contains example.com", () => {
    expect(IGNORED_EMAIL_DOMAINS).toContain("example.com");
  });

  it("contains sentry.io", () => {
    expect(IGNORED_EMAIL_DOMAINS).toContain("sentry.io");
  });

  it("is a non-empty array", () => {
    expect(IGNORED_EMAIL_DOMAINS.length).toBeGreaterThan(0);
  });
});

describe("INVALID_TLD_EXTENSIONS constant", () => {
  it("contains png", () => {
    expect(INVALID_TLD_EXTENSIONS.has("png")).toBe(true);
  });

  it("contains js", () => {
    expect(INVALID_TLD_EXTENSIONS.has("js")).toBe(true);
  });

  it("is a non-empty Set", () => {
    expect(INVALID_TLD_EXTENSIONS.size).toBeGreaterThan(0);
  });
});
