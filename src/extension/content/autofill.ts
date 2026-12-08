import { matchElement, getElementContext } from "../../core/matcher/legacyAdapter";
import { NormalizedContentProfile } from "../../core/content/profileNormalization";
import { setNativeValue } from "./nativeValue";
import { fillSelect, fillChoiceGroup } from "./formControls";
import { attachResumeToWebForm } from "./resume";
import { flashField, showNotificationBanner } from "./ui";

export interface AutofillPageResult {
  filledCount: number;
  skippedCount?: number;
}

export function isResumeFileInput(el: HTMLElement): boolean {
  const nameAttr = (el as HTMLInputElement).name || "";
  const idAttr = (el as HTMLInputElement).id || "";
  const ariaAttr = el.getAttribute("aria-label") || "";
  const context = getElementContext(el);

  return (
    context.includes("resume") ||
    context.includes("cv") ||
    context.includes("upload") ||
    /resume|cv/i.test(nameAttr) ||
    /resume|cv/i.test(idAttr) ||
    /resume|cv/i.test(ariaAttr)
  );
}

export function isElementVisible(el: HTMLElement): boolean {
  if (el.getAttribute && el.getAttribute("type") === "hidden") return false;
  if (typeof window === "undefined" || !window.getComputedStyle) return true;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")
    return false;

  let parent = el.parentElement;
  const docBody = typeof document !== "undefined" ? document.body : null;
  while (parent && parent !== docBody) {
    const pStyle = window.getComputedStyle(parent);
    if (pStyle.display === "none" || pStyle.visibility === "hidden") return false;
    parent = parent.parentElement;
  }
  return true;
}

function extractDateParts(entry: { startDate?: string; endDate?: string; dates?: string }): {
  start: string;
  end: string;
} {
  let start = (entry.startDate || "").trim();
  let end = (entry.endDate || "").trim();

  if ((!start || !end) && entry.dates) {
    const raw = entry.dates.replace(/\s+/g, " ").trim();
    const parts = raw.split(/\s*[-–—]|\s+to\s+/i).map((s) => s.trim());
    if (!start && parts[0]) start = parts[0];
    if (!end && parts[1]) end = parts[1];
  }

  return { start, end };
}

function formatJobDate(dateStr: string, input?: HTMLElement): string {
  if (!dateStr) return "";
  const trimmed = dateStr.trim();
  if (/present|current|now/i.test(trimmed)) {
    const inputType = (
      input?.getAttribute("type") ||
      (input as HTMLInputElement)?.type ||
      "text"
    ).toLowerCase();
    if (inputType === "text") return "Present";
    return "";
  }

  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const monthShort = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  let monthNum: number | null = null;
  let yearNum: string | null = null;

  for (let m = 0; m < 12; m++) {
    const reg = new RegExp(`\\b(?:${monthNames[m]}|${monthShort[m]})\\b`, "i");
    if (reg.test(trimmed)) {
      monthNum = m + 1;
      break;
    }
  }

  const yearMatch = trimmed.match(/\b(19\d\d|20\d\d)\b/);
  if (yearMatch) yearNum = yearMatch[1];

  const slashMatch = trimmed.match(/\b(\d{1,2})[/-](\d{4})\b/);
  if (slashMatch) {
    monthNum = parseInt(slashMatch[1], 10);
    yearNum = slashMatch[2];
  }

  const isoMatch = trimmed.match(/\b(\d{4})[/-](\d{1,2})\b/);
  if (isoMatch) {
    yearNum = isoMatch[1];
    monthNum = parseInt(isoMatch[2], 10);
  }

  const inputType = (
    input?.getAttribute("type") ||
    (input as HTMLInputElement)?.type ||
    "text"
  ).toLowerCase();
  const placeholder = ((input as HTMLInputElement)?.placeholder || "").toLowerCase();

  if (yearNum && monthNum) {
    const mm = String(monthNum).padStart(2, "0");
    const mName = monthNames[monthNum - 1];

    if (inputType === "month") {
      return `${yearNum}-${mm}`;
    }
    if (inputType === "date") {
      return `${yearNum}-${mm}-01`;
    }
    if (/june|\bmonth\b|dd\s+mmm\s+yyyy/i.test(placeholder)) {
      return `01 ${mName} ${yearNum}`;
    }
    if (/dd[/-]mm[/-]yyyy/i.test(placeholder)) {
      return `01/${mm}/${yearNum}`;
    }
    if (/mm[/-]dd[/-]yyyy/i.test(placeholder)) {
      return `${mm}/01/${yearNum}`;
    }
    if (/mm[/-]yyyy/i.test(placeholder)) {
      return `${mm}/${yearNum}`;
    }
  }

  return trimmed;
}

function resolveSectionContainer(headingEl: HTMLElement): HTMLElement | null {
  let cur: HTMLElement | null = headingEl.parentElement;
  let bestContainer: HTMLElement | null = null;
  while (cur && cur !== document.body && cur.tagName !== "HTML") {
    const inputs = cur.querySelectorAll(
      "input:not([type='hidden']), textarea, select, .repeater-card, .repeater-row, .repeater-item, .experience-entry, .education-entry, [data-repeater-item]"
    );
    if (inputs.length >= 1) {
      bestContainer = cur;
      if (
        cur.tagName === "SECTION" ||
        cur.tagName === "FIELDSET" ||
        /repeater|section|group|container/i.test(cur.className || "")
      ) {
        break;
      }
    }
    if (cur.tagName === "FORM") break;
    cur = cur.parentElement;
  }
  if (!bestContainer && typeof headingEl.closest === "function") {
    const closest = headingEl.closest(
      ".repeater-section, fieldset, section, form, div"
    ) as HTMLElement | null;
    if (closest && closest !== headingEl) {
      return closest;
    }
  }
  return bestContainer;
}

function findExperienceCards(scope: HTMLElement | Document): HTMLElement[] {
  let rows = Array.from(
    scope.querySelectorAll(
      ".repeater-card, .repeater-row, .repeater-item, .experience-entry, [data-repeater-item]"
    )
  ).filter((r) => isElementVisible(r as HTMLElement)) as HTMLElement[];

  if (rows.length === 0) {
    const candidateDivs = Array.from(scope.querySelectorAll("div, fieldset")).filter(
      (d) =>
        isElementVisible(d as HTMLElement) &&
        d.querySelectorAll("input:not([type='hidden']), textarea, select").length >= 2
    ) as HTMLElement[];
    rows = candidateDivs.filter(
      (d) => !candidateDivs.some((other) => other !== d && other.contains(d))
    );
  }

  // Cluster fallback across the document
  if (rows.length < 2 && typeof document !== "undefined") {
    const allInputs = Array.from(
      document.querySelectorAll(
        "input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select"
      )
    ).filter((el) => isElementVisible(el as HTMLElement)) as HTMLInputElement[];

    const companyInputs = allInputs.filter((inp) => {
      const ctx = getElementContext(inp);
      return /company|employer|organization/i.test(ctx) && !/title|role|location|city/i.test(ctx);
    });

    if (companyInputs.length >= 2) {
      const clusterRows: HTMLElement[] = [];
      for (const compInp of companyInputs) {
        let cur: HTMLElement | null = compInp.parentElement;
        let cardContainer = cur;
        while (cur && cur !== document.body && cur.tagName !== "FORM") {
          const containsOtherComp = companyInputs.some(
            (other) => other !== compInp && cur!.contains(other)
          );
          if (containsOtherComp) break;
          const otherInputs = cur.querySelectorAll("input, textarea, select");
          if (otherInputs.length >= 2) {
            cardContainer = cur;
          }
          cur = cur.parentElement;
        }
        if (cardContainer && !clusterRows.includes(cardContainer)) {
          clusterRows.push(cardContainer);
        }
      }
      if (clusterRows.length >= 2) {
        rows = clusterRows;
      }
    }
  }

  return rows;
}

function findEducationCards(scope: HTMLElement | Document): HTMLElement[] {
  let rows = Array.from(
    scope.querySelectorAll(
      ".repeater-card, .repeater-row, .repeater-item, .education-entry, [data-repeater-item]"
    )
  ).filter((r) => isElementVisible(r as HTMLElement)) as HTMLElement[];

  if (rows.length === 0) {
    const candidateDivs = Array.from(scope.querySelectorAll("div, fieldset")).filter(
      (d) =>
        isElementVisible(d as HTMLElement) &&
        d.querySelectorAll("input:not([type='hidden']), textarea, select").length >= 2
    ) as HTMLElement[];
    rows = candidateDivs.filter(
      (d) => !candidateDivs.some((other) => other !== d && other.contains(d))
    );
  }

  // Cluster fallback across the document
  if (rows.length < 2 && typeof document !== "undefined") {
    const allInputs = Array.from(
      document.querySelectorAll(
        "input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select"
      )
    ).filter((el) => isElementVisible(el as HTMLElement)) as HTMLInputElement[];

    const degreeOrSchoolInputs = allInputs.filter((inp) => {
      const ctx = getElementContext(inp);
      return (
        /school|university|institution|college|degree|qualification/i.test(ctx) &&
        !/company|employer/i.test(ctx)
      );
    });

    if (degreeOrSchoolInputs.length >= 2) {
      const clusterRows: HTMLElement[] = [];
      for (const eduInp of degreeOrSchoolInputs) {
        let cur: HTMLElement | null = eduInp.parentElement;
        let cardContainer = cur;
        while (cur && cur !== document.body && cur.tagName !== "FORM") {
          const containsOther = degreeOrSchoolInputs.some(
            (other) => other !== eduInp && cur!.contains(other)
          );
          if (containsOther) break;
          const otherInputs = cur.querySelectorAll("input, textarea, select");
          if (otherInputs.length >= 2) {
            cardContainer = cur;
          }
          cur = cur.parentElement;
        }
        if (cardContainer && !clusterRows.includes(cardContainer)) {
          clusterRows.push(cardContainer);
        }
      }
      if (clusterRows.length >= 2) {
        rows = clusterRows;
      }
    }
  }

  return rows;
}

export async function autofillRepeaters(
  profile: NormalizedContentProfile
): Promise<{ repeaterFilled: number; filledElements: Set<HTMLElement> }> {
  let repeaterFilled = 0;
  const filledElements = new Set<HTMLElement>();
  if (typeof document === "undefined") return { repeaterFilled, filledElements };

  // 1. Experience Repeaters
  const expEntries = profile.workExperienceEntries || [];
  if (expEntries.length > 0) {
    const headings = Array.from(
      document.querySelectorAll("h1, h2, h3, h4, h5, h6, legend, div, span, label")
    ).filter((el) => {
      if (!isElementVisible(el as HTMLElement)) return false;
      const txt = (el.textContent || "").trim();
      return (
        /^(?:work[-_ ]?)?experience(?:\s*(?:details|history|information))?$/i.test(txt) ||
        /^(?:employment|work|job)[-_ ]?(?:history|experience|details)$/i.test(txt) ||
        /\bwork[-_ ]?experience\b/i.test(txt)
      );
    });

    let container: HTMLElement | null = null;
    for (const heading of headings) {
      container = resolveSectionContainer(heading as HTMLElement);
      if (container) break;
    }

    const scope = container || document;
    const addBtn = Array.from(
      scope.querySelectorAll("button, a, [role='button'], input[type='button']")
    ).find((b) => {
      const bText = (b.textContent || (b as HTMLInputElement).value || "").trim().toLowerCase();
      return (
        /add.*experience|add.*employment|add.*work|add.*job|add.*role|add.*position|\+\s*add/i.test(
          bText
        ) && !/education|skill|language|project|certificate/i.test(bText)
      );
    }) as HTMLElement | undefined;

    let rows = findExperienceCards(scope);

    if (addBtn && rows.length < expEntries.length) {
      const needed = Math.min(expEntries.length - rows.length, 10);
      for (let k = 0; k < needed; k++) {
        addBtn.click();
        await new Promise((r) => setTimeout(r, 120));
      }
      rows = findExperienceCards(scope);
    }

    for (let i = 0; i < Math.min(rows.length, expEntries.length); i++) {
      const entry = expEntries[i];
      const row = rows[i];
      const dateParts = extractDateParts(entry);
      const inputs = Array.from(
        row.querySelectorAll(
          "input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select"
        )
      ) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[];

      for (const inp of inputs) {
        if (inp.disabled || ("readOnly" in inp && inp.readOnly) || filledElements.has(inp))
          continue;
        const context = getElementContext(inp);
        let valToFill = "";
        let isCurrentCheck = false;

        if (
          /company|employer|organization/i.test(context) &&
          !/title|role|location|city/i.test(context)
        ) {
          valToFill = entry.company || "";
        } else if (
          /(?:job[-_ ]?)?title|designation|role|position/i.test(context) &&
          !/company|location|city/i.test(context)
        ) {
          valToFill = entry.jobTitle || entry.role || "";
        } else if (
          /(?:start|join(?:ing)?)[-_ ]?date|date[-_ ]?of[-_ ]?join|\bfrom\b/i.test(context) &&
          !/end|reliev|exit/i.test(context)
        ) {
          valToFill = formatJobDate(dateParts.start, inp);
        } else if (
          /(?:end|reliev(?:ing)?|exit)[-_ ]?date|date[-_ ]?of[-_ ]?reliev|\bto\b/i.test(context)
        ) {
          const inpType = (
            inp.getAttribute("type") ||
            (inp as HTMLInputElement).type ||
            "text"
          ).toLowerCase();
          valToFill = entry.isCurrent
            ? inpType !== "date" && inpType !== "month"
              ? "Present"
              : ""
            : formatJobDate(dateParts.end, inp);
        } else if (/dates?|period|duration/i.test(context)) {
          valToFill =
            entry.dates ||
            (dateParts.start
              ? `${dateParts.start} - ${entry.isCurrent ? "Present" : dateParts.end}`
              : "");
        } else if (
          /current|present|still[-_ ]?work/i.test(context) &&
          (inp.type === "checkbox" || inp.type === "radio")
        ) {
          isCurrentCheck = true;
        } else if (/(?:job[-_ ]?|work[-_ ]?)?location|city/i.test(context)) {
          valToFill = entry.location || profile.city || profile.currentLocation || "";
        } else if (
          /(?:job[-_ ]?|work[-_ ]?|role[-_ ]?|project[-_ ]?)?desc(?:ription)?|responsibilit|achievement|duties|(?:work|role|project)[-_ ]?details/i.test(
            context
          ) &&
          !/location|city|title|company|date|salary/i.test(context)
        ) {
          valToFill = entry.description || "";
        }

        if (isCurrentCheck) {
          (inp as HTMLInputElement).checked = Boolean(entry.isCurrent);
          inp.dispatchEvent(new Event("change", { bubbles: true }));
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          flashField(inp);
          repeaterFilled++;
          filledElements.add(inp);
        } else if (valToFill) {
          if (inp.tagName.toLowerCase() === "select") {
            fillSelect(inp as HTMLSelectElement, valToFill);
          } else {
            setNativeValue(inp, valToFill);
          }
          flashField(inp);
          repeaterFilled++;
          filledElements.add(inp);
        }
      }
    }
  }

  // 2. Education Repeaters
  const eduEntries = profile.educationEntries || [];
  if (eduEntries.length > 0) {
    const headings = Array.from(
      document.querySelectorAll("h1, h2, h3, h4, h5, h6, legend, div, span, label")
    ).filter((el) => {
      if (!isElementVisible(el as HTMLElement)) return false;
      const txt = (el.textContent || "").trim();
      return (
        /^education(?:\s*(?:details|history|qualifications?))?$/i.test(txt) ||
        /^academic[-_ ]?(?:history|details)$/i.test(txt) ||
        /^degrees?(?:\s*(?:and|&)\s*qualifications?)?$/i.test(txt) ||
        /\beducation\b/i.test(txt)
      );
    });

    let container: HTMLElement | null = null;
    for (const heading of headings) {
      container = resolveSectionContainer(heading as HTMLElement);
      if (container) break;
    }

    const scope = container || document;
    const addBtn = Array.from(
      scope.querySelectorAll("button, a, [role='button'], input[type='button']")
    ).find((b) => {
      const bText = (b.textContent || (b as HTMLInputElement).value || "").trim().toLowerCase();
      return (
        /add.*education|add.*degree|add.*qualification|add.*school|add.*college|\+\s*add/i.test(
          bText
        ) && !/experience|work/i.test(bText)
      );
    }) as HTMLElement | undefined;

    let rows = findEducationCards(scope);

    if (addBtn && rows.length < eduEntries.length) {
      const needed = Math.min(eduEntries.length - rows.length, 10);
      for (let k = 0; k < needed; k++) {
        addBtn.click();
        await new Promise((r) => setTimeout(r, 120));
      }
      rows = findEducationCards(scope);
    }

    for (let i = 0; i < Math.min(rows.length, eduEntries.length); i++) {
      const entry = eduEntries[i];
      const row = rows[i];
      const inputs = Array.from(
        row.querySelectorAll(
          "input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select"
        )
      ) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[];

      for (const inp of inputs) {
        if (inp.disabled || ("readOnly" in inp && inp.readOnly) || filledElements.has(inp))
          continue;
        const context = getElementContext(inp);
        let valToFill = "";
        let isCurrentEduCheck = false;

        if (
          /school|university|institution|college|academy/i.test(context) &&
          !/degree|qualification|year|major|coursework/i.test(context)
        ) {
          valToFill = entry.institution || entry.university || "";
        } else if (
          /degree|qualification|program|education[-_ ]?level/i.test(context) &&
          !/school|university|college|year|coursework|major/i.test(context)
        ) {
          valToFill = entry.degree || "";
        } else if (
          /major|field[-_ ]?of[-_ ]?study|department|stream|branch|discipline|speciali[zs]ation/i.test(
            context
          )
        ) {
          valToFill = entry.fieldOfStudy || entry.major || "";
        } else if (
          /current|pursuing|present|ongoing/i.test(context) &&
          (inp.type === "checkbox" || inp.type === "radio")
        ) {
          isCurrentEduCheck = true;
        } else if (/coursework|relevant[-_ ]?courses/i.test(context)) {
          valToFill = entry.coursework || "";
        } else if (/start[-_ ]?month/i.test(context)) {
          valToFill = entry.startMonth || "";
        } else if (/end[-_ ]?month/i.test(context)) {
          valToFill = entry.isCurrent ? "" : entry.endMonth || "";
        } else if (/start[-_ ]?year|start[-_ ]?date|\bfrom\b/i.test(context)) {
          valToFill = entry.startYear || entry.startDate || "";
        } else if (/end[-_ ]?year|end[-_ ]?date|\bto\b/i.test(context)) {
          valToFill = entry.isCurrent ? "" : entry.endYear || entry.endDate || "";
        } else if (
          /(?:graduation|completion|passing|end)[-_ ]?year|year[-_ ]?of[-_ ]?(?:passing|completion|graduation)|\bgraduation\b|\bpassing\b|\bcompletion\b/i.test(
            context
          )
        ) {
          valToFill = entry.graduationYear || entry.endYear || entry.endDate || "";
        } else if (/\bgpa\b|\bcgpa\b|percentage|marks|score|grade/i.test(context)) {
          valToFill = entry.gpa || "";
        }

        if (isCurrentEduCheck) {
          (inp as HTMLInputElement).checked = Boolean(entry.isCurrent);
          inp.dispatchEvent(new Event("change", { bubbles: true }));
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          flashField(inp);
          repeaterFilled++;
          filledElements.add(inp);
        } else if (valToFill) {
          if (inp.tagName.toLowerCase() === "select") {
            fillSelect(inp as HTMLSelectElement, valToFill);
          } else {
            setNativeValue(inp, valToFill);
          }
          flashField(inp);
          repeaterFilled++;
          filledElements.add(inp);
        }
      }
    }
  }

  return { repeaterFilled, filledElements };
}

export async function autofillPage(profile: NormalizedContentProfile): Promise<AutofillPageResult> {
  if (typeof document === "undefined") return { filledCount: 0 };

  // 1. Process Repeaters
  const { repeaterFilled, filledElements } = await autofillRepeaters(profile);

  // 2. Query visible inputs on the current page/step
  const inputs = document.querySelectorAll(
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select'
  );

  let standardFilled = 0;
  let skippedCount = 0;

  const expOccurrences: Record<string, number> = {};
  const eduOccurrences: Record<string, number> = {};

  for (let i = 0; i < inputs.length; i++) {
    const el = inputs[i] as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (filledElements.has(el)) continue;
    if (el.disabled || ("readOnly" in el && (el as HTMLInputElement).readOnly)) continue;

    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") || "text").toLowerCase();

    // 1. Handle Resume File Uploads
    if (type === "file") {
      if (isResumeFileInput(el)) {
        const attached = await attachResumeToWebForm(el as HTMLInputElement, profile);
        if (attached) {
          standardFilled++;
          flashField(el.parentElement || el);
        }
      }
      continue;
    }

    // 2. Visibility check
    if (!isElementVisible(el)) continue;

    // 3. Match element
    const match = matchElement(el, profile);
    if (!match || !match.value) {
      skippedCount++;
      continue;
    }

    // Occurrence index tracking for repeated fields across visible form
    if (
      match.key === "currentCompany" ||
      match.key === "employer" ||
      match.key === "previousCompany"
    ) {
      const occ = expOccurrences["company"] || 0;
      expOccurrences["company"] = occ + 1;
      if (profile.workExperienceEntries && profile.workExperienceEntries[occ]?.company) {
        match.value = profile.workExperienceEntries[occ].company!;
      }
    } else if (match.key === "currentTitle" || match.key === "primaryRole") {
      const occ = expOccurrences["title"] || 0;
      expOccurrences["title"] = occ + 1;
      const t =
        profile.workExperienceEntries?.[occ]?.jobTitle ||
        profile.workExperienceEntries?.[occ]?.role;
      if (t) {
        match.value = t;
      }
    } else if (match.key === "degree" || match.key === "highestDegree") {
      const occ = eduOccurrences["degree"] || 0;
      eduOccurrences["degree"] = occ + 1;
      if (profile.educationEntries && profile.educationEntries[occ]?.degree) {
        match.value = profile.educationEntries[occ].degree!;
      }
    } else if (match.key === "university") {
      const occ = eduOccurrences["university"] || 0;
      eduOccurrences["university"] = occ + 1;
      const u =
        profile.educationEntries?.[occ]?.institution || profile.educationEntries?.[occ]?.university;
      if (u) {
        match.value = u;
      }
    } else if (match.key === "major") {
      const occ = eduOccurrences["major"] || 0;
      eduOccurrences["major"] = occ + 1;
      const m =
        profile.educationEntries?.[occ]?.fieldOfStudy || profile.educationEntries?.[occ]?.major;
      if (m) {
        match.value = m;
      }
    }

    let filled = false;
    if (tag === "select") {
      filled = fillSelect(el as HTMLSelectElement, match.value);
    } else if (type === "radio" || type === "checkbox") {
      filled = fillChoiceGroup(el as HTMLInputElement, match.value);
    } else {
      setNativeValue(el, match.value);
      filled = true;
    }

    if (filled) {
      flashField(el);
      standardFilled++;
    } else {
      skippedCount++;
    }
  }

  // Check dropzones for resume upload
  const dropzones = document.querySelectorAll(
    '[class*="dropzone"], [class*="upload"], [class*="file-picker"]'
  );
  for (let i = 0; i < dropzones.length; i++) {
    const dz = dropzones[i] as HTMLElement;
    if (!isElementVisible(dz)) continue;
    const text = (dz.innerText || dz.textContent || "").toLowerCase();
    if (text.includes("resume") || text.includes("upload") || text.includes("drag and drop")) {
      const fileInput = (dz.querySelector('input[type="file"]') ||
        dz.parentElement?.querySelector('input[type="file"]')) as HTMLInputElement | null;
      if (fileInput && (!fileInput.files || fileInput.files.length === 0)) {
        const attached = await attachResumeToWebForm(fileInput, profile);
        if (attached) {
          flashField(dz);
        }
      }
    }
  }

  const totalFilled = repeaterFilled + standardFilled;
  showNotificationBanner(totalFilled);
  return { filledCount: totalFilled, skippedCount };
}
