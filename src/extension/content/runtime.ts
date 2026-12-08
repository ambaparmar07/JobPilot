import {
  normalizeContentProfile,
  NormalizedContentProfile,
} from "../../core/content/profileNormalization";
import { isGmailDomain, scanAndInjectGmailButtons, autofillGmailCompose } from "./gmail";
import { createFloatingButton } from "./floatingUi";
import { routeContentMessage } from "./messageRouter";
import { ContentRuntimeState } from "./types";

const state: ContentRuntimeState = {
  currentProfile: normalizeContentProfile(null, null),
  isGmail: false,
  isInjected: false,
};

export function getContentRuntimeState(): ContentRuntimeState {
  return state;
}

export function loadUserProfile(callback?: (profile: NormalizedContentProfile) => void): void {
  const globalDefault =
    typeof window !== "undefined"
      ? (window as unknown as { DEFAULT_PROFILE?: unknown }).DEFAULT_PROFILE
      : null;

  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    chrome.storage.local.get(["userProfile"], (result) => {
      const saved = result?.userProfile || null;
      state.currentProfile = normalizeContentProfile(
        saved,
        globalDefault as Parameters<typeof normalizeContentProfile>[1]
      );
      if (callback) callback(state.currentProfile);
    });
  } else {
    state.currentProfile = normalizeContentProfile(
      null,
      globalDefault as Parameters<typeof normalizeContentProfile>[1]
    );
    if (callback) callback(state.currentProfile);
  }
}

export function initializeContentRuntime(): ContentRuntimeState {
  if (typeof window !== "undefined") {
    const win = window as unknown as { __smartJobAutofillInjected?: boolean };
    if (win.__smartJobAutofillInjected) {
      return state;
    }
    win.__smartJobAutofillInjected = true;
  }

  state.isInjected = true;
  state.isGmail = isGmailDomain();

  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      return routeContentMessage(request, sender, sendResponse, {
        isGmail: state.isGmail,
        getProfile: () => state.currentProfile,
        updateProfile: (updated) => {
          state.currentProfile = { ...state.currentProfile, ...updated };
        },
      });
    });
  }

  loadUserProfile(() => {
    if (state.isGmail) {
      scanAndInjectGmailButtons((composeBox, btn) => {
        autofillGmailCompose(composeBox, state.currentProfile, btn);
      });

      let scanTimeout: ReturnType<typeof setTimeout> | null = null;
      if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
        const observer = new MutationObserver(() => {
          if (scanTimeout) return;
          scanTimeout = setTimeout(() => {
            scanTimeout = null;
            scanAndInjectGmailButtons((composeBox, btn) => {
              autofillGmailCompose(composeBox, state.currentProfile, btn);
            });
          }, 300);
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    } else {
      createFloatingButton(() => state.currentProfile);
    }
  });

  return state;
}
