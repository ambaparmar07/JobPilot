import { autofillPage } from "./autofill";
import { autofillGmailCompose } from "./gmail";
import { NormalizedContentProfile } from "../../core/content/profileNormalization";
import { extractFromDOM, scanAndCrawlWebsite } from "../emailFinder";

export interface RouteMessageContext {
  isGmail: boolean;
  getProfile: () => NormalizedContentProfile;
  updateProfile: (profile: Partial<NormalizedContentProfile>) => void;
}

/**
 * Routes incoming Chrome runtime messages to content operations.
 * Preserves exact legacy actions, sync/async behavior, and return true requirements.
 */
export function routeContentMessage(
  request: { action?: string; [key: string]: unknown },
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
  context: RouteMessageContext
): boolean {
  const action = request?.action;

  if (action === "AUTOFILL_NOW" || action === "AUTOFILL") {
    if (context.isGmail) {
      if (typeof document !== "undefined") {
        const activeCompose = document.querySelector(
          'div[role="dialog"], .AD, .M9, table.aoI'
        ) as HTMLElement | null;
        autofillGmailCompose(activeCompose, context.getProfile()).then(() => {
          sendResponse({ status: "gmail_filled" });
        });
      } else {
        sendResponse({ status: "gmail_filled" });
      }
    } else {
      autofillPage(context.getProfile()).then((res) => {
        sendResponse({ status: "success", filledCount: res.filledCount });
      });
    }
    return true; // Async handling
  }

  if (action === "UPDATE_PROFILE") {
    if (request.profile && typeof request.profile === "object") {
      context.updateProfile(request.profile as Partial<NormalizedContentProfile>);
    }
    sendResponse({ status: "updated" });
    return false;
  }

  if (action === "EXTRACT_PAGE_EMAILS") {
    try {
      if (typeof document !== "undefined") {
        const domEmails = extractFromDOM(document, "Active Page DOM");
        sendResponse({ emails: domEmails || [] });
      } else {
        sendResponse({ emails: [] });
      }
    } catch {
      sendResponse({ emails: [] });
    }
    return false;
  }

  if (action === "FIND_EMAILS") {
    scanAndCrawlWebsite()
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ error: err?.message || String(err), emails: [] }));
    return true; // Keep message channel open for async response
  }

  return false;
}
