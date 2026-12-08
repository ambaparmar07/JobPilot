import { describe, it, expect, vi } from "vitest";
import { extractTextFromPdf } from "../../../src/core/parser/pdfExtractor";

type GetDocFn = NonNullable<Parameters<typeof extractTextFromPdf>[1]>["getDocumentFn"];

describe("PDF Text Extractor", () => {
  it("1. handles empty data gracefully", async () => {
    const emptyBuf = new ArrayBuffer(0);
    const result = await extractTextFromPdf(emptyBuf);
    expect(result.success).toBe(false);
    expect(result.isScannedOrEmpty).toBe(true);
    expect(result.error).toContain("empty");
  });

  it("2. handles corrupt or invalid PDF data gracefully", async () => {
    const corruptData = new Uint8Array([1, 2, 3, 4, 5]);
    const result = await extractTextFromPdf(corruptData);
    expect(result.success).toBe(false);
    expect(result.isScannedOrEmpty).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("3. handles password-protected PDF exception gracefully", async () => {
    const mockGetDoc = vi.fn().mockReturnValue({
      promise: Promise.reject({ name: "PasswordException", message: "Password required" }),
    });

    const data = new Uint8Array([37, 80, 68, 70]);
    const result = await extractTextFromPdf(data, {
      getDocumentFn: mockGetDoc as unknown as GetDocFn,
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain("password-protected or encrypted");
  });

  it("4. handles scanned / empty PDF yielding 0 text characters gracefully", async () => {
    const mockDoc = {
      numPages: 1,
      getPage: vi.fn().mockResolvedValue({
        getTextContent: vi.fn().mockResolvedValue({ items: [] }),
      }),
    };

    const mockGetDoc = vi.fn().mockReturnValue({
      promise: Promise.resolve(mockDoc),
    });

    const data = new Uint8Array([37, 80, 68, 70]);
    const result = await extractTextFromPdf(data, {
      getDocumentFn: mockGetDoc as unknown as GetDocFn,
    });
    expect(result.success).toBe(false);
    expect(result.isScannedOrEmpty).toBe(true);
    expect(result.error).toContain("scanned image");
    expect(result.error).toContain("OCR is not supported yet");
  });

  it("5. extracts multi-page text preserving reading order", async () => {
    const mockDoc = {
      numPages: 2,
      getPage: vi.fn().mockImplementation((pageNum: number) => {
        if (pageNum === 1) {
          return Promise.resolve({
            getTextContent: vi.fn().mockResolvedValue({
              items: [
                { str: "ALICE COOPER", transform: [1, 0, 0, 1, 0, 700], hasEOL: true },
                { str: "Accountant", transform: [1, 0, 0, 1, 0, 680], hasEOL: true },
              ],
            }),
          });
        }
        return Promise.resolve({
          getTextContent: vi.fn().mockResolvedValue({
            items: [
              { str: "EXPERIENCE", transform: [1, 0, 0, 1, 0, 700], hasEOL: true },
              { str: "Senior Accountant at EY", transform: [1, 0, 0, 1, 0, 680], hasEOL: true },
            ],
          }),
        });
      }),
    };

    const mockGetDoc = vi.fn().mockReturnValue({
      promise: Promise.resolve(mockDoc),
    });

    const data = new Uint8Array([37, 80, 68, 70]);
    const result = await extractTextFromPdf(data, {
      getDocumentFn: mockGetDoc as unknown as GetDocFn,
    });
    expect(result.success).toBe(true);
    expect(result.pageCount).toBe(2);
    expect(result.pages).toHaveLength(2);
    expect(result.pages[0].text).toContain("ALICE COOPER");
    expect(result.pages[1].text).toContain("Senior Accountant at EY");
    expect(result.text).toContain(
      "ALICE COOPER\nAccountant\n\nEXPERIENCE\nSenior Accountant at EY"
    );
  });

  it("6. extracts text from a real valid PDF using local worker setup", async () => {
    const minimalPdf = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length 58 >>
stream
BT
/F1 12 Tf
100 700 Td
(Jane Doe Software Engineer) Tj
ET
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000229 00000 n 
0000000337 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
417
%%EOF`;

    const buffer = new TextEncoder().encode(minimalPdf);
    const result = await extractTextFromPdf(buffer);
    expect(result.success).toBe(true);
    expect(result.text).toContain("Jane Doe Software Engineer");
  });
});
