/**
 * Local PDF Text Extractor
 * Extracts text page-by-page from PDF files using bundled pdfjs-dist.
 * Fully local and offline — does not call any external CDN or remote APIs.
 */

import * as pdfjsLib from "pdfjs-dist/build/pdf.js";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.js";
import type { PdfExtractionResult, PdfPageText } from "./types";

// In browser / Chrome extension environments, configure local fake worker so
// PDF.js runs synchronously on the main thread without creating external Workers
// or attempting dynamic script injection (which triggers CSP errors).
const resolvedWorker = (pdfjsWorker as { WorkerMessageHandler?: unknown })?.WorkerMessageHandler
  ? pdfjsWorker
  : (pdfjsWorker as { default?: { WorkerMessageHandler?: unknown } })?.default?.WorkerMessageHandler
    ? (pdfjsWorker as { default: unknown }).default
    : pdfjsWorker;

if (typeof globalThis !== "undefined") {
  const g = globalThis as unknown as { pdfjsWorker?: unknown };
  if (!g.pdfjsWorker) {
    g.pdfjsWorker = resolvedWorker;
  }
}
if (typeof window !== "undefined") {
  const w = window as unknown as { pdfjsWorker?: unknown };
  if (!w.pdfjsWorker) {
    w.pdfjsWorker = resolvedWorker;
  }
}

export interface PdfExtractorOptions {
  getDocumentFn?: typeof pdfjsLib.getDocument;
}

/**
 * Extract plain text from a PDF ArrayBuffer or Uint8Array.
 */
export async function extractTextFromPdf(
  data: ArrayBuffer | Uint8Array,
  options?: PdfExtractorOptions
): Promise<PdfExtractionResult> {
  if (
    !data ||
    (data instanceof ArrayBuffer && data.byteLength === 0) ||
    (data instanceof Uint8Array && data.length === 0)
  ) {
    return {
      success: false,
      text: "",
      pages: [],
      pageCount: 0,
      isScannedOrEmpty: true,
      error: "The uploaded file is empty.",
    };
  }

  try {
    const uint8Data = data instanceof Uint8Array ? data : new Uint8Array(data);
    const getDoc = options?.getDocumentFn || pdfjsLib.getDocument;
    const loadingTask = getDoc({
      data: uint8Data,
      useSystemFonts: true,
      isEvalSupported: false,
    });

    const doc = await loadingTask.promise;
    const pageCount = doc.numPages;

    if (pageCount === 0) {
      return {
        success: false,
        text: "",
        pages: [],
        pageCount: 0,
        isScannedOrEmpty: true,
        error: "This PDF contains no readable pages.",
      };
    }

    const pages: PdfPageText[] = [];
    const allTextParts: string[] = [];

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await doc.getPage(pageNum);
      const content = await page.getTextContent();

      // Extract valid text items
      const rawItems = (content.items || []).filter(
        (it) => "str" in it && typeof it.str === "string" && it.str.trim().length > 0
      ) as Array<{ str: string; hasEOL?: boolean; transform?: number[]; width?: number }>;

      // Check if page has wide items spanning across the middle (single-column layout)
      let hasWideBodyItems = false;
      for (const it of rawItems) {
        if (!it.transform) continue;
        const y = it.transform[5];
        const x = it.transform[4];
        const w = it.width || it.str.length * 5;
        if (y < 680 && y > 150) {
          if (x < 220 && x + w > 350) {
            hasWideBodyItems = true;
            break;
          }
        }
      }

      // If single-column layout with out-of-order text frames,
      // sort items top-to-bottom (Y descending), left-to-right (X ascending)
      if (hasWideBodyItems) {
        rawItems.sort((a, b) => {
          const yA = a.transform ? a.transform[5] : 0;
          const yB = b.transform ? b.transform[5] : 0;
          const diffY = yB - yA;
          if (Math.abs(diffY) > 5) return diffY;
          const xA = a.transform ? a.transform[4] : 0;
          const xB = b.transform ? b.transform[4] : 0;
          return xA - xB;
        });
      }

      let pageText = "";
      let lastY: number | null = null;
      let lastX: number | null = null;
      let lastW: number | null = null;

      for (const textItem of rawItems) {
        const currentY = textItem.transform ? textItem.transform[5] : null;
        const currentX = textItem.transform ? textItem.transform[4] : null;
        const currentW = textItem.width || textItem.str.length * 5;

        if (lastY !== null && currentY !== null && Math.abs(currentY - lastY) > 5) {
          if (!pageText.endsWith("\n")) {
            pageText += "\n";
          }
        } else if (pageText.length > 0 && !pageText.endsWith("\n")) {
          const gap =
            lastX !== null && lastW !== null && currentX !== null ? currentX - (lastX + lastW) : 0;
          if (gap > 12) {
            pageText += "  ";
          } else if (!pageText.endsWith(" ")) {
            pageText += " ";
          }
        }

        pageText += textItem.str;
        if (textItem.hasEOL && !pageText.endsWith("\n")) {
          pageText += "\n";
        }
        lastY = currentY;
        lastX = currentX;
        lastW = currentW;
      }

      const trimmedPageText = pageText.trim();
      pages.push({
        pageNumber: pageNum,
        text: trimmedPageText,
      });

      if (trimmedPageText.length > 0) {
        allTextParts.push(trimmedPageText);
      }
    }

    const fullText = allTextParts.join("\n\n").trim();

    // If all pages were blank or yielded zero characters, it is likely a scanned image PDF
    if (fullText.length === 0) {
      return {
        success: false,
        text: "",
        pages,
        pageCount,
        isScannedOrEmpty: true,
        error:
          "This PDF contains no readable text. It appears to be a scanned image or document (OCR is not supported yet).",
      };
    }

    return {
      success: true,
      text: fullText,
      pages,
      pageCount,
      isScannedOrEmpty: false,
    };
  } catch (err: unknown) {
    const error = err as { name?: string; message?: string };
    if (error?.name === "PasswordException" || error?.message?.toLowerCase().includes("password")) {
      return {
        success: false,
        text: "",
        pages: [],
        pageCount: 0,
        isScannedOrEmpty: false,
        error: "This PDF is password-protected or encrypted. Please upload an unprotected PDF.",
      };
    }

    return {
      success: false,
      text: "",
      pages: [],
      pageCount: 0,
      isScannedOrEmpty: false,
      error: `Failed to extract text from PDF: ${error?.message || "Invalid or corrupt file"}`,
    };
  }
}
