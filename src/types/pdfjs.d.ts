declare module "pdfjs-dist/build/pdf.js" {
  export const GlobalWorkerOptions: {
    workerSrc: string;
  };
  export function getDocument(src: unknown): {
    promise: Promise<{
      numPages: number;
      getPage(pageNum: number): Promise<{
        getTextContent(): Promise<{
          items: Array<{ str: string; hasEOL?: boolean; transform?: number[] }>;
        }>;
      }>;
    }>;
  };
}

declare module "pdfjs-dist/build/pdf.worker.js" {
  const worker: unknown;
  export default worker;
}
