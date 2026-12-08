import { parseResumeBase64 } from "../../core/content/resumeData";
import { CandidateProfile } from "../../core/types/profile";

/**
 * Loads a File object from profile custom resume base64 or extension bundled asset.
 */
export async function getResumeFile(
  profile?: Partial<CandidateProfile> | null
): Promise<File | null> {
  if (!profile) return null;

  try {
    // 1. If user uploaded a custom resume
    if (profile.customResumeBase64) {
      const resumeName = profile.customResumeName || profile.resumeFileName || "resume.pdf";
      const parsed = parseResumeBase64(profile.customResumeBase64);
      const blob = new Blob([parsed.byteArray as unknown as BlobPart], { type: parsed.mimeType });
      return new File([blob], resumeName, {
        type: parsed.mimeType,
        lastModified: Date.now(),
      });
    }

    // 2. Default to bundled asset if chrome.runtime is present
    if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
      const bundledFileName = profile.resumeFileName || "Amba Parmar Resume.pdf";
      const url = chrome.runtime.getURL(`assets/${bundledFileName}`);
      const res = await fetch(url);
      if (!res.ok) throw new Error("Resume asset not found");
      const blob = await res.blob();
      return new File([blob], bundledFileName, {
        type: blob.type || "application/pdf",
        lastModified: Date.now(),
      });
    }
  } catch {
    // Graceful fallback matching legacy console.warn
  }

  return null;
}

/**
 * Attaches resume file to a file input element using DataTransfer.
 */
export async function attachResumeToWebForm(
  fileInput: HTMLInputElement | null,
  profile?: Partial<CandidateProfile> | null
): Promise<boolean> {
  if (!fileInput || fileInput.type !== "file") return false;

  try {
    const file = await getResumeFile(profile);
    if (!file) return false;

    if (typeof DataTransfer !== "undefined") {
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
      fileInput.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
  } catch {
    return false;
  }

  return false;
}
