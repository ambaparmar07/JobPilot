/**
 * Side Panel / Popup Shell Entrypoint.
 *
 * Infrastructure placeholder for Phase 0.9.
 * Does NOT mount UI, access DOM, or touch storage.
 */

export interface SidePanelRuntimeInfo {
  entrypoint: "sidepanel";
  version: string;
  isSidePanelReady: boolean;
}

export const SIDEPANEL_ENTRY = "sidepanel";

export function getSidePanelRuntimeInfo(): SidePanelRuntimeInfo {
  return {
    entrypoint: SIDEPANEL_ENTRY,
    version: "1.0.0",
    isSidePanelReady: true,
  };
}
