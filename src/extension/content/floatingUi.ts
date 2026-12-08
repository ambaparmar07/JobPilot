import { NormalizedContentProfile } from "../../core/content/profileNormalization";
import { autofillPage } from "./autofill";
import { scanAndCrawlWebsite } from "../emailFinder";

export interface EmailFinderCandidateResult {
  emails?: Array<{ email: string; category?: string; label?: string; sources?: string[] }>;
}

export function renderEmailFinderResults(
  result: EmailFinderCandidateResult,
  profileSubject?: string
): void {
  const bodyEl = document.getElementById("sef-body");
  if (!bodyEl) return;

  if (!result || !result.emails || result.emails.length === 0) {
    bodyEl.innerHTML =
      '<div style="text-align: center; padding: 28px 16px; color: #94a3b8; font-size: 13px;">' +
      '<div style="font-weight: 600; color: #e2e8f0; margin-bottom: 4px;">No emails detected</div>' +
      "<div>No public emails found on current page, /careers, or /contact.</div>" +
      "</div>";
    return;
  }

  bodyEl.innerHTML = "";

  result.emails.forEach((item) => {
    const card = document.createElement("div");
    card.className = "sef-card";
    const badgeCategory = item.category ? item.category : "general";
    const badgeLabel = item.label ? item.label : "Contact";
    const sourceText = item.sources ? item.sources[0] : "";
    const subject = encodeURIComponent(
      profileSubject ? profileSubject : "Application for Software Developer"
    );

    card.innerHTML =
      '<div class="sef-card-header">' +
      '<span class="sef-badge ' +
      badgeCategory +
      '">' +
      badgeLabel +
      "</span>" +
      '<span class="sef-source">' +
      sourceText +
      "</span>" +
      "</div>" +
      '<div class="sef-email-text">' +
      item.email +
      "</div>" +
      '<div class="sef-actions">' +
      '<button type="button" class="sef-btn sef-btn-copy" data-email="' +
      item.email +
      '">' +
      "<span>Copy</span>" +
      "</button>" +
      '<a class="sef-btn sef-btn-gmail" href="https://mail.google.com/mail/?view=cm&fs=1&to=' +
      encodeURIComponent(item.email) +
      "&su=" +
      subject +
      '" target="_blank">' +
      "<span>Compose</span>" +
      "</a>" +
      "</div>";

    const copyBtn = card.querySelector(".sef-btn-copy") as HTMLButtonElement | null;
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(item.email).then(() => {
            copyBtn.classList.add("copied");
            const span = copyBtn.querySelector("span");
            if (span) span.textContent = "Copied!";
            setTimeout(() => {
              copyBtn.classList.remove("copied");
              if (span) span.textContent = "Copy";
            }, 2000);
          });
        }
      });
    }

    bodyEl.appendChild(card);
  });
}

export function toggleEmailFinderPanel(profileSubject?: string): void {
  let panel = document.getElementById("smart-email-finder-panel");
  if (panel) {
    panel.remove();
    return;
  }

  panel = document.createElement("div");
  panel.id = "smart-email-finder-panel";
  const hostname = typeof window !== "undefined" && window.location ? window.location.hostname : "";

  panel.innerHTML =
    '<div class="sef-header">' +
    '<div class="sef-title">' +
    "<span>Email Finder (" +
    hostname +
    ")</span>" +
    "</div>" +
    '<button type="button" class="sef-close-btn" id="sef-btn-close" title="Close">Ҕ</button>' +
    "</div>" +
    '<div class="sef-body" id="sef-body">' +
    '<div style="text-align: center; padding: 24px; color: #94a3b�{ font-size: 13px;">' +
    '<div id="sef-status">Scanning page & crawling /careers, /contact...</div>' +
    "</div>" +
    "</div>";

  document.body.appendChild(panel);

  panel.querySelector("#sef-btn-close")?.addEventListener("click", () => {
    panel?.remove();
  });

  if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
    chrome.runtime.sendMessage(
      { action: "SMART_SCAN_WEBSITE", tabUrl: window.location.href },
      (result) => {
        if (!chrome.runtime.lastError && result) {
          renderEmailFinderResults(result, profileSubject);
        } else {
          scanAndCrawlWebsite((statusText) => {
            const statusEl = document.getElementById("sef-status");
            if (statusEl) statusEl.textContent = statusText;
          })
            .then((res) => renderEmailFinderResults(res, profileSubject))
            .catch(() => {
              const bodyEl = document.getElementById("sef-status");
              if (bodyEl) {
                bodyEl.innerHTML =
                  '<div style="color: #ef4444; padding: 16px; font-size: 13px;">Failed to scan website for emails.</div>';
              }
            });
        }
      }
    );
  }
}

export function createFloatingButton(getProfile: () => NormalizedContentProfile): void {
  if (typeof document === "undefined" || document.getElementById("smart-autofill-fab-container")) {
    return;
  }

  const container = document.createElement("div");
  container.id = "smart-autofill-fab-container";
  container.className = "smart-autofill-fab-container";

  const fillBtn = document.createElement("button");
  fillBtn.id = "smart-autofill-float-btn";
  fillBtn.title = "Smart Autofill Application Form (Alt+Shift+F)";
  fillBtn.innerHTML =
    '<div class="smart-autofill-fab-inner"><span class="smart-autofill-fab-text">Auto Fill</span></div>';
  fillBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    autofillPage(getProfile());
  });

  const finderBtn = document.createElement("button");
  finderBtn.id = "smart-autofill-finder-btn";
  finderBtn.className = "smart-autofill-fab-secondary";
  finderBtn.title = "Sman website for Careers, Contact & Support emails";
  finderBtn.innerHTML = "<span>Find Email</span>";
  finderBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleEmailFinderPanel(getProfile().emailSubject);
  });

  container.appendChild(fillBtn);
  container.appendChild(finderBtn);
  document.body.appendChild(container);
}
