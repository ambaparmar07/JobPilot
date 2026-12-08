export interface ParsedResumeBase64 {
  byteArray: Uint8Array;
  byteLength: number;
  mimeType: string;
}

/**
 * Pure base64 parser and validator extracting the binary preparation logic of scripts/content.js (lines 234-240).
 * Strips data URL prefixes if present, decodes via atob-compatible standard, and produces Uint8Array.
 * Does NOT instantiate Blob, File, or DataTransfer.
 */
export function parseResumeBase64(base64Input: string): ParsedResumeBase64 {
  if (!base64Input || typeof base64Input !== "string") {
    throw new Error("Invalid base64 resume input: input must be a non-empty string");
  }

  let cleanBase64 = base64Input.trim();
  let mimeType = "application/pdf";

  // Handle data URL prefix (e.g. data:application/pdf;base64,...)
  if (cleanBase64.startsWith("data:")) {
    const commaIndex = cleanBase64.indexOf(",");
    if (commaIndex !== -1) {
      const header = cleanBase64.substring(5, commaIndex);
      if (header.includes(";")) {
        const mime = header.split(";")[0];
        if (mime) mimeType = mime;
      }
      cleanBase64 = cleanBase64.substring(commaIndex + 1).trim();
    }
  }

  // Cross-environment base64 decode (Buffer in Node/test or global atob in browser)
  let binaryString: string;
  if (typeof atob === "function") {
    binaryString = atob(cleanBase64);
  } else if (typeof Buffer !== "undefined") {
    binaryString = Buffer.from(cleanBase64, "base64").toString("binary");
  } else {
    throw new Error("No base64 decoder available in current environment");
  }

  const len = binaryString.length;
  const byteArray = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    byteArray[i] = binaryString.charCodeAt(i);
  }

  return {
    byteArray,
    byteLength: byteArray.byteLength,
    mimeType,
  };
}
