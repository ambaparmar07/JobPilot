import { prepareEmailTemplate } from "../../core/content/templateEngine";
import { CandidateProfile } from "../../core/types/profile";
import { getResumeFile } from "./resume";
import { flashField, showNotificationBanner } from "./ui";

export function isGmailDomain(): boolean {
  if (typeof window === "undefined" || !window.location) return false;
  return window.location.hostname.includes("mail.google.com");
}

export async function autofillGmailCompose(
  composeBox: HTMLElement | null,
  profile?: Partial<CandidateProfile> | null,
  triggerBtn: HTMLElement | null = null
): Promise<void> {
  if (!composeBox) return;

  const filledItems: string[] = [];
  const prep = prepareEmailTemplate({
    emailSubject: profile?.emailSubject,
    emailBody: profile?.emailBody,
    coverLetter: profile?.coverLetter,
  });

  // 1. Auto-set Subject
  const subjectInput = (composeBox.querySelector('input[name="subjectbox"]') ||
    document.querySelector('input[name="subjectbox"]')) as HTMLInputElement | null;

  if (subjectInput) {
    subjectInput.value = prep.subject;
    subjectInput.dispatchEvent(new Event("focus", { bubbles: true }));
    subjectInput.dispatchEvent(new Event("input", { bubbles: true }));
    subjectInput.dispatchEvent(new Event("change", { bubbles: true }));
    subjectInput.dispatchEvent(new Event("blur", { bubbles: true }));
    flashField(subjectInput);
    filledItems.push("Subject");
  }

  // 2. Auto-set Message Body
  const bodyEl = composeBox.querySelector(
    'div[aria-label="Message Body"], div[role="textbox"][g_editable="true"], div[contenteditable="true"]'
  ) as HTMLElement | null;

  if (bodyEl) {
    bodyEl.focus();
    try {
      if (document.execCommand) {
        document.execCommand("selectAll", false, undefined);
        const ok = document.execCommand("insertHTML", false, prep.bodyHtml);
        if (!ok) bodyEl.innerHTML = prep.bodyHtml;
      } else {
        bodyEl.innerHTML = prep.bodyHtml;
      }
    } catch {
      bodyEl.innerHTML = prep.bodyHtml;
    }

    bodyEl.dispatchEvent(new Event("input", { bubbles: true }));
    bodyEl.dispatchEvent(new Event("change", { bubbles: true }));
    flashField(bodyEl);
    filledItems.push("Message Body");
  }

  // 3. Attach Resume PDF
  const resumeFile = await getResumeFile(profile);
  if (resumeFile) {
    let attached = false;
    const fileInput = (composeBox.querySelector('input[type="file"][name="Filedata"]') ||
      composeBox.querySelector('input[type="file"]') ||
      document.querySelector('input[type="file"][name="Filedata"]') ||
      document.querySelector('input[type="file"]')) as HTMLInputElement | null;

    if (typeof DataTransfer !== "undefined") {
      const dt = new DataTransfer();
      dt.items.add(resumeFile);

      if (fileInput) {
        try {
          fileInput.files = dt.files;
          fileInput.dispatchEvent(new Event("change", { bubbles: true }));
          fileInput.dispatchEvent(new Event("input", { bubbles: true }));
          attached = true;
        } catch {
          // File input fallback
        }
      }

      try {
        const dropTarget = bodyEl || composeBox;
        const dropEvent = new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: dt,
        });
        dropTarget.dispatchEvent(dropEvent);
        attached = true;
      } catch {
        // DragEvent fallback
      }
    }

    if (attached) {
      filledItems.push("Resume (" + resumeFile.name + ")");
    }
  }

  // Feedback on trigger button
  if (triggerBtn) {
    const originalText = triggerBtn.innerHTML;
    triggerBtn.classList.add("success");
    triggerBtn.innerHTML =
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">' +
      '<polyline points="20 6 9 17 4 12"></polyline>' +
      "</svg>" +
      "<span>Attached & Filled!</span>";
    setTimeout(() => {
      triggerBtn.classList.remove("success");
      triggerBtn.innerHTML = originalText;
    }, 2500);
  }

  showNotificationBanner(
    filledItems.length > 0 ? "Autofilled " + filledItems.join(", ") + "!" : "Filled email details!"
  );
}

export function injectGmailButton(
  composeBox: HTMLElement,
  onFill: (box: HTMLElement, btn: HTMLElement) => void
): void {
  if (!composeBox || composeBox.querySelector(".smart-autofill-gmail-btn")) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "smart-autofill-gmail-btn";
  btn.title = "Smart Autofill: Subject, Cover Letter & Resume Attachment";
  btn.innerHTML =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3">' +
    '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>' +
    "</svg>" +
    "<span>Auto Fill</span>";

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    onFill(composeBox, btn);
  });

  const sendCell = composeBox.querySelector("td.gU.Up");
  if (sendCell) {
    sendCell.appendChild(btn);
    return;
  }

  const toolbarRow = composeBox.querySelector("tr.btC, div.btC");
  if (toolbarRow) {
    const container = toolbarRow.querySelector("td.gU") || toolbarRow;
    container.appendChild(btn);
    return;
  }

  const toolbar = composeBox.querySelector('div["role="toolbar"]');
  if (toolbar?.parentElement) {
    toolbar.parentElement.appendChild(btn);
    return;
  }

  composeBox.appendChild(btn);
}

export function scanAndInjectGmailButtons(
  onFill: (box: HTMLElement, btn: HTMLElement) => void
): void {
  if (typeof document === "undefined") return;
  const composeBoxes = document.querySelectorAll(
    'div[role="dialog"], .AD, .M9, div[aria-label="New Message"], div[role="textbox"], table.aoI'
  );

  composeBoxes.forEach((box) => {
    const hasComposeContent = box.querySelector(
      'input[name="subjectbox"], div[role="textbox"], tr.btC'
    );
    if (hasComposeContent) {
      injectGmailButton(box as HTMLElement, onFill);
    }
  });
}
