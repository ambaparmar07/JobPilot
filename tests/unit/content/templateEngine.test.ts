import { describe, it, expect } from "vitest";
import {
  formatEmailBodyToHtml,
  prepareEmailTemplate,
  DEFAULT_GMAIL_SUBJECT,
} from "../../../src/core/content/templateEngine";

describe("templateEngine", () => {
  it("formats multi-line plain text to Gmail div structure matching legacy content.js", () => {
    const raw = "Paragraph 1\nLine 2\n\nParagraph 2";
    const html = formatEmailBodyToHtml(raw);
    expect(html).toBe("<div>Paragraph 1<br>Line 2</div><div><br></div><div>Paragraph 2</div>");
  });

  it("prepares email template with fallbacks", () => {
    const prep = prepareEmailTemplate({
      defaultCoverLetter: "Hello, I am interested in this role.",
    });
    expect(prep.subject).toBe(DEFAULT_GMAIL_SUBJECT);
    expect(prep.bodyText).toBe("Hello, I am interested in this role.");
    expect(prep.bodyHtml).toBe("<div>Hello, I am interested in this role.</div>");
  });

  it("prefers custom emailSubject and emailBody when provided", () => {
    const prep = prepareEmailTemplate({
      emailSubject: "Frontend Engineer Application",
      emailBody: "Dear Hiring Team,\n\nPlease find my resume attached.",
    });
    expect(prep.subject).toBe("Frontend Engineer Application");
    expect(prep.bodyText).toBe("Dear Hiring Team,\n\nPlease find my resume attached.");
    expect(prep.bodyHtml).toBe(
      "<div>Dear Hiring Team,</div><div><br></div><div>Please find my resume attached.</div>"
    );
  });
});
