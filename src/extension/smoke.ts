/**
 * Smoke test entrypoint for Vite extension build pipeline.
 *
 * Minimal deterministic module:
 * - NO Chrome API calls
 * - NO DOM calls
 * - NO network calls
 * - NO storage calls
 * - NO side effects
 */

export interface SmokeBuildInfo {
  name: string;
  version: string;
  builtAt: string;
  status: "ok";
}

export const SMOKE_BUILD_NAME = "jobpilot-extension-smoke";

export function getSmokeBuildInfo(): SmokeBuildInfo {
  return {
    name: SMOKE_BUILD_NAME,
    version: "1.0.0",
    builtAt: "2026-10-04T00:00:00.000Z",
    status: "ok",
  };
}

export function addNumbers(a: number, b: number): number {
  return a + b;
}
