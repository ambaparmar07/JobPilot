export interface EmailTemplateData {
  emailSubject?: string;
  emailBody?: string;
  coverLetter?: string;
  defaultCoverLetter?: string;
}

export interface PreparedEmailContent {
  subject: string;
  bodyText: string;
  bodyHtml: string;
}

export const DEFAULT_GMAIL_SUBJECT =
  "Application for Software Developer | MERN & React Native | UI/UX | AI/ML";

/**
 * Converts multi-line plain text to clean Gmail HTML divs, preserving legacy formatting:
 * - Double newlines (\r?\n\r?\n) become separate divs.
 * - Single newlines within a paragraph become <br>.
 * - Paragraphs are joined with '<div><br></div>'.
 */
export function formatEmailBodyToHtml(text: string): string {
  if (!text) return "";
  const paragraphs = text.split(/\r?\n\r?\n/);
  return paragraphs
    .map((p) => "<div>" + p.replace(/\r?\n/g, "<br>") + "</div>")
    .join("<div><br></div>");
}

/**
 * Pure preparation of Gmail subject and HTML body replicating lines 404 & 418-425 in scripts/content.js.
 */
export function prepareEmailTemplate(data: EmailTemplateData): PreparedEmailContent {
  const subject = data.emailSubject || DEFAULT_GMAIL_SUBJECT;
  const bodyText = data.emailBody || data.coverLetter || data.defaultCoverLetter || "";
  const bodyHtml = formatEmailBodyToHtml(bodyText);

  return {
    subject,
    bodyText,
    bodyHtml,
  };
}
