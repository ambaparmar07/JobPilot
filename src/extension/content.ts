/**
 * Content Script Shell Entrypoint.
 *
 * Infrastructure placeholder for Phase 0.9.
 * Does NOT access the DOM, attach listeners, or invoke autofill/matcher logic.
 */

export interface ContentRuntimeInfo {
  entrypoint: "content";
  version: string;
  isContentScriptReady: boolean;
}

export const CONTENT_ENTRY = "content";

export function getContentRuntimeInfo(): ContentRuntimeInfo {
  return {
    entrypoint: CONTENT_ENTRY,
    version: "1.0.0",
    isContentScriptReady: true,
  };
}
