/**
 * Content Script - Injected into pages to scan, display UI, and accurately autofill form fields.
 */

(function () {
  if (window.__smartJobAutofillInjected) return;
  window.__smartJobAutofillInjected = true;

  let currentProfile = typeof DEFAULT_PROFILE !== "undefined" ? { ...DEFAULT_PROFILE } : {};

  // Load user profile from chrome.storage.
  // Storage is the single source of truth. We start from DEFAULT_PROFILE as the
  // base (never from the stale in-memory currentProfile) so that an old cached
  // value can never pollute a fresh load.
  function isExtensionContextValid() {
    try {
      return typeof chrome !== "undefined" && Boolean(chrome.runtime && chrome.runtime.id);
    } catch (e) {
      return false;
    }
  }

  function loadProfile(callback) {
    if (isExtensionContextValid() && chrome.storage && chrome.storage.local) {
      try {
        chrome.storage.local.get(["userProfile"], (result) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            if (callback) callback(currentProfile);
            return;
          }
          if (result && result.userProfile) {
            const savedCustoms = result.userProfile.customFields || [];
            const defaultCustoms = typeof DEFAULT_PROFILE !== "undefined" && DEFAULT_PROFILE.customFields ? DEFAULT_PROFILE.customFields : [];
            const mergedCustoms = [...savedCustoms];
            for (const defItem of defaultCustoms) {
              if (
                defItem &&
                defItem.key &&
                !mergedCustoms.some(
                  (c) => c && c.key && String(c.key).toLowerCase() === String(defItem.key).toLowerCase()
                )
              ) {
                mergedCustoms.push(defItem);
              }
            }
            // Always base the merge on DEFAULT_PROFILE, then overlay stored values.
            // Using currentProfile as the base would allow stale in-memory values to
            // survive into the merged result — storage must win unconditionally.
            const base = typeof DEFAULT_PROFILE !== "undefined" ? { ...DEFAULT_PROFILE } : {};
            currentProfile = { ...base, ...result.userProfile, customFields: mergedCustoms };
            if (!currentProfile.experienceDetails && typeof DEFAULT_PROFILE !== "undefined") {
              currentProfile.experienceDetails = DEFAULT_PROFILE.experienceDetails;
            }
            if (!currentProfile.previousCompany && typeof DEFAULT_PROFILE !== "undefined") {
              currentProfile.previousCompany = DEFAULT_PROFILE.previousCompany;
            }
            if (currentProfile.middleName === undefined && typeof DEFAULT_PROFILE !== "undefined") {
              currentProfile.middleName = DEFAULT_PROFILE.middleName;
            }
            if (!currentProfile.mobile && typeof DEFAULT_PROFILE !== "undefined") {
              currentProfile.mobile = DEFAULT_PROFILE.mobile;
            }
          }
          if (callback) callback(currentProfile);
        });
      } catch (e) {
        showNotificationBanner("Extension reloaded — please refresh this page once.");
        if (callback) callback(currentProfile);
      }
    } else {
      if (typeof chrome !== "undefined" && !isExtensionContextValid() && window === window.top) {
        showNotificationBanner("Extension reloaded — please refresh this page once.");
      }
      if (callback) callback(currentProfile);
    }
  }

  // Trigger proper HTML5 and React synthetic events so form values persist
  function setNativeValue(element, value) {
    if (!element) return;

    // Handle date inputs (format as YYYY-MM-DD or DD/MM/YYYY depending on input type)
    let formattedValue = value;
    const inputType = (element.getAttribute("type") || "").toLowerCase();
    if (inputType === "date" && value.includes("-")) {
      formattedValue = value;
    } else if (inputType === "number") {
      const numMatch = String(value)
        .replace(/,/g, "")
        .match(/-?\d+(?:\.\d+)?/);
      formattedValue = numMatch ? numMatch[0] : "";
    }

    const tag = element.tagName.toLowerCase();
    let valueSetter;
    let prototype;

    if (tag === "input") {
      prototype = window.HTMLInputElement.prototype;
    } else if (tag === "textarea") {
      prototype = window.HTMLTextAreaElement.prototype;
    } else if (tag === "select") {
      prototype = window.HTMLSelectElement.prototype;
    }

    if (prototype) {
      const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
      valueSetter = descriptor ? descriptor.set : null;
    }

    if (valueSetter) {
      valueSetter.call(element, formattedValue);
    } else {
      element.value = formattedValue;
    }

    // Modern framework event dispatching
    element.dispatchEvent(new Event("focus", { bubbles: true }));
    element.dispatchEvent(new Event("keydown", { bubbles: true }));
    element.dispatchEvent(new Event("keypress", { bubbles: true }));
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("keyup", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  // Handle Select Dropdowns (Exact, fuzzy, and number matching)
  function fillSelect(selectEl, targetValue) {
    if (!selectEl || !targetValue) return false;
    const targetLower = String(targetValue).toLowerCase().trim();
    let matchedOption = null;

    for (const opt of selectEl.options) {
      const optText = (opt.text || "").toLowerCase().trim();
      const optVal = (opt.value || "").toLowerCase().trim();

      if (optText === targetLower || optVal === targetLower) {
        matchedOption = opt;
        break;
      }
      if (optText && (optText.includes(targetLower) || targetLower.includes(optText))) {
        if (!matchedOption) matchedOption = opt;
      }
    }

    // Number matching fallback for experience dropdowns (e.g. "1" matches "1 year" or "0 - 1 year")
    if (!matchedOption && !isNaN(targetValue)) {
      for (const opt of selectEl.options) {
        const optText = (opt.text || "").toLowerCase();
        if (optText.includes(String(targetValue))) {
          matchedOption = opt;
          break;
        }
      }
    }

    if (matchedOption) {
      selectEl.value = matchedOption.value;
      selectEl.dispatchEvent(new Event("change", { bubbles: true }));
      selectEl.dispatchEvent(new Event("input", { bubbles: true }));

      // Also update sibling custom trigger if Lever/Greenhouse uses custom UI for <select>
      const parent = selectEl.parentElement;
      if (parent) {
        const customDisplay = parent.querySelector(".custom-select-trigger, .dropdown-toggle, .select-styled, .text");
        if (customDisplay) customDisplay.textContent = matchedOption.text;
      }
      return true;
    }
    return false;
  }

  // Handle Lever-style custom dropdown button clicks
  function fillCustomDropdown(buttonEl, targetValue) {
    if (!buttonEl || !targetValue) return false;
    const targetLower = String(targetValue).toLowerCase().trim();

    // Open dropdown
    buttonEl.click();

    // Search for option in DOM
    setTimeout(() => {
      const options = document.querySelectorAll(".dropdown-item, .select-option, [role='option'], li");
      for (const opt of options) {
        const text = (opt.innerText || "").toLowerCase().trim();
        if (text === targetLower || text.includes(targetLower) || targetLower.includes(text)) {
          opt.click();
          break;
        }
      }
    }, 100);

    return true;
  }

  // Handle Radio & Checkbox Groups (Lever and custom forms)
  function fillChoiceGroup(element, targetValue) {
    const targetLower = String(targetValue).toLowerCase().trim();
    const isTargetYes =
      targetLower === "yes" ||
      targetLower.startsWith("y") ||
      targetLower === "true" ||
      targetLower === "authorized" ||
      targetLower.includes("authorized to work");
    const isTargetNo =
      targetLower === "no" ||
      targetLower.startsWith("n") ||
      targetLower === "false" ||
      targetLower.includes("not authorized");

    // Immediate label wrapping this specific radio/checkbox
    const parentLabel = element.closest("label");
    const siblingLabel = document.querySelector(`label[for="${CSS.escape(element.id || "")}"]`);
    let nextText = "";
    if (element.nextElementSibling) {
      nextText = (element.nextElementSibling.innerText || element.nextElementSibling.textContent || "").trim();
    }
    const optText = (
      (parentLabel && parentLabel.innerText) ||
      (siblingLabel && siblingLabel.innerText) ||
      nextText ||
      element.value ||
      ""
    )
      .toLowerCase()
      .trim();

    // Check specific checkbox agreements (like "junk/spam", "terms", "agree")
    if (element.type === "checkbox") {
      const context = window.FormMatcher ? window.FormMatcher.getElementContext(element) : "";
      if (context.includes("junk") || context.includes("spam") || context.includes("agree") || context.includes("terms")) {
        element.checked = true;
        element.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
      // If checkbox for an industry or multiple choice (e.g. IT/Tech)
      if (optText.includes(targetLower) || targetLower.includes(optText)) {
        element.checked = true;
        element.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }

    // Radio button matching: Compare target with option label
    if (element.type === "radio") {
      const optVal = (element.value || "").toLowerCase().trim();

      let shouldSelect = false;

      if (isTargetYes) {
        if (optText === "yes" || optVal === "yes" || optVal === "true" || optVal === "1") {
          shouldSelect = true;
        }
      } else if (isTargetNo) {
        if (optText === "no" || optVal === "no" || optVal === "false" || optVal === "0") {
          shouldSelect = true;
        }
      } else {
        // Custom value (e.g., Start-up, Full time, etc.)
        if (optText.includes(targetLower) || targetLower.includes(optText) || optVal === targetLower) {
          shouldSelect = true;
        }
      }

      if (shouldSelect) {
        element.checked = true;
        element.click(); // Trigger native browser click so UI bubble highlights
        element.dispatchEvent(new Event("input", { bubbles: true }));
        element.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }

    return false;
  }

  // Highlight filled field with visual indicator
  function flashField(element) {
    element.classList.add("smart-autofill-highlight");
    setTimeout(() => {
      element.classList.remove("smart-autofill-highlight");
    }, 2500);
  }

  // Attach Resume to web form file inputs (e.g. Gem, Lever, Greenhouse)
  function attachResumeToWebForm(fileInput, profile) {
    if (!fileInput) return false;
    try {
      const resumeBase64 = profile.customResumeBase64;
      const resumeName = profile.customResumeName || profile.resumeFileName || "Amba Parmar Resume.pdf";

      if (resumeBase64) {
        const byteCharacters = atob(resumeBase64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: "application/pdf" });
        const file = new File([blob], resumeName, { type: "application/pdf", lastModified: Date.now() });

        const dt = new DataTransfer();
        dt.items.add(file);
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));
        fileInput.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      } else {
        const bundledFileName = profile.resumeFileName || "Amba Parmar Resume.pdf";
        const assetUrl = chrome.runtime.getURL("assets/" + bundledFileName);
        fetch(assetUrl)
          .then((res) => res.blob())
          .then((blob) => {
            const file = new File([blob], resumeName, { type: "application/pdf", lastModified: Date.now() });
            const dt = new DataTransfer();
            dt.items.add(file);
            fileInput.files = dt.files;
            fileInput.dispatchEvent(new Event("change", { bubbles: true }));
            fileInput.dispatchEvent(new Event("input", { bubbles: true }));
          })
          .catch(() => {});
        return true;
      }
    } catch (e) {
      return false;
    }
  }

  // Check if an element is currently visible on the page
  function isElementVisible(el) {
    if (!el || el.type === "hidden") return false;
    const view = (el.ownerDocument && el.ownerDocument.defaultView) || window;
    const body = (el.ownerDocument && el.ownerDocument.body) || document.body;
    const style = view.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    // Check if within a hidden container (like a hidden step)
    let parent = el.parentElement;
    while (parent && parent !== body) {
      const pStyle = view.getComputedStyle(parent);
      if (pStyle.display === "none" || pStyle.visibility === "hidden") return false;
      parent = parent.parentElement;
    }
    return true;
  }

  // Deep query across Shadow DOMs and accessible same-origin iframes
  function querySelectorAllDeep(selector, root = document, visited = new Set()) {
    const results = [];
    if (!root || visited.has(root)) return results;
    visited.add(root);

    try {
      results.push(...Array.from(root.querySelectorAll(selector)));
    } catch (e) {}

    try {
      const allNodes = root.querySelectorAll("*");
      for (const node of allNodes) {
        if (node.shadowRoot) {
          results.push(...querySelectorAllDeep(selector, node.shadowRoot, visited));
        }
        if (node.tagName === "IFRAME") {
          try {
            if (node.contentDocument) {
              results.push(...querySelectorAllDeep(selector, node.contentDocument, visited));
            }
          } catch (e) {
            // Cross-origin iframe: handled via all_frames content script
          }
        }
      }
    } catch (e) {}

    return results;
  }

  function getElementContext(element) {
    if (window.FormMatcher && typeof window.FormMatcher.getElementContext === "function") {
      return window.FormMatcher.getElementContext(element);
    }
    const name = element.getAttribute("name") || "";
    const id = element.getAttribute("id") || "";
    const placeholder = element.getAttribute("placeholder") || "";
    const ariaLabel = element.getAttribute("aria-label") || "";
    let labelText = "";
    if (element.labels && element.labels.length > 0) {
      labelText = Array.from(element.labels).map((l) => l.innerText || l.textContent || "").join(" ");
    }
    const parentText = element.parentElement ? (element.parentElement.innerText || element.parentElement.textContent || "").slice(0, 100) : "";
    return `${name} ${id} ${placeholder} ${ariaLabel} ${labelText} ${parentText}`.toLowerCase();
  }

  function extractDateParts(entry) {
    const rawStart = entry.startDate || "";
    const rawEnd = entry.endDate || "";
    if (rawStart || rawEnd) {
      return { start: rawStart, end: rawEnd };
    }
    const dates = entry.dates || "";
    if (dates) {
      const parts = dates.split(/\s*[-–—to]+\s*/i).map((s) => s.trim());
      return {
        start: parts[0] || "",
        end: parts[1] || "",
      };
    }
    return { start: "", end: "" };
  }

  function formatJobDate(dateStr, element) {
    if (!dateStr) return "";
    const trimmed = dateStr.trim();
    if (!trimmed) return "";

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];

    const inputType = (element.getAttribute("type") || "").toLowerCase();
    const placeholder = (element.getAttribute("placeholder") || "").toLowerCase();

    // Already formatted e.g. "16 June 2014" or "01 July 2018"
    if (/^\d{1,2}\s+[a-z]+\s+\d{4}$/i.test(trimmed)) {
      if (inputType === "date") {
        const parts = trimmed.split(/\s+/);
        const day = parts[0].padStart(2, "0");
        const mIdx = monthNames.findIndex((m) => m.toLowerCase().startsWith(parts[1].toLowerCase().slice(0, 3)));
        if (mIdx !== -1) {
          const mm = String(mIdx + 1).padStart(2, "0");
          return `${parts[2]}-${mm}-${day}`;
        }
      }
      return trimmed;
    }

    const monthYearMatch = trimmed.match(/^([a-z]+|\d{1,2})[\s\/\-\.]+(\d{4})$/i);
    if (monthYearMatch) {
      const rawMonth = monthYearMatch[1];
      const rawYear = monthYearMatch[2];
      let monthNum = 1;

      if (/^\d+$/.test(rawMonth)) {
        monthNum = Math.min(12, Math.max(1, parseInt(rawMonth, 10)));
      } else {
        const found = monthNames.findIndex((m) => m.toLowerCase().startsWith(rawMonth.toLowerCase().slice(0, 3)));
        if (found !== -1) monthNum = found + 1;
      }

      const mm = String(monthNum).padStart(2, "0");
      const yearNum = rawYear;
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
      if (/dd[\/\-]mm[\/\-]yyyy/i.test(placeholder)) {
        return `01/${mm}/${yearNum}`;
      }
      if (/mm[\/\-]dd[\/\-]yyyy/i.test(placeholder)) {
        return `${mm}/01/${yearNum}`;
      }
      if (/mm[\/\-]yyyy/i.test(placeholder)) {
        return `${mm}/${yearNum}`;
      }
    }

    return trimmed;
  }

  function resolveSectionContainer(headingEl) {
    let cur = headingEl.parentElement;
    let bestContainer = null;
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
      const closest = headingEl.closest(".repeater-section, fieldset, section, form, div");
      if (closest && closest !== headingEl) {
        return closest;
      }
    }
    return bestContainer;
  }

  function findExperienceCards(scope) {
    let rows = Array.from(
      scope.querySelectorAll(".repeater-card, .repeater-row, .repeater-item, .experience-entry, [data-repeater-item]")
    ).filter((r) => isElementVisible(r));

    if (rows.length === 0) {
      const candidateDivs = Array.from(scope.querySelectorAll("div, fieldset")).filter((d) => {
        return isElementVisible(d) && d.querySelectorAll("input:not([type='hidden']), textarea, select").length >= 2;
      });
      rows = candidateDivs.filter((d) => !candidateDivs.some((other) => other !== d && other.contains(d)));
    }

    // Cluster fallback across the document
    if (rows.length < 2 && typeof document !== "undefined") {
      const allInputs = Array.from(
        document.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select")
      ).filter((el) => isElementVisible(el));

      const companyInputs = allInputs.filter((inp) => {
        const ctx = getElementContext(inp);
        return /company|employer|organization/i.test(ctx) && !/title|role|location|city/i.test(ctx);
      });

      if (companyInputs.length >= 2) {
        const clusterRows = [];
        for (const compInp of companyInputs) {
          let cur = compInp.parentElement;
          let cardContainer = cur;
          while (cur && cur !== document.body && cur.tagName !== "FORM") {
            const containsOtherComp = companyInputs.some((other) => other !== compInp && cur.contains(other));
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

  function findEducationCards(scope) {
    let rows = Array.from(
      scope.querySelectorAll(".repeater-card, .repeater-row, .repeater-item, .education-entry, [data-repeater-item]")
    ).filter((r) => isElementVisible(r));

    if (rows.length === 0) {
      const candidateDivs = Array.from(scope.querySelectorAll("div, fieldset")).filter((d) => {
        return isElementVisible(d) && d.querySelectorAll("input:not([type='hidden']), textarea, select").length >= 2;
      });
      rows = candidateDivs.filter((d) => !candidateDivs.some((other) => other !== d && other.contains(d)));
    }

    // Cluster fallback across the document
    if (rows.length < 2 && typeof document !== "undefined") {
      const allInputs = Array.from(
        document.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select")
      ).filter((el) => isElementVisible(el));

      const degreeOrSchoolInputs = allInputs.filter((inp) => {
        const ctx = getElementContext(inp);
        return (
          /school|university|institution|college|degree|qualification/i.test(ctx) &&
          !/company|employer/i.test(ctx)
        );
      });

      if (degreeOrSchoolInputs.length >= 2) {
        const clusterRows = [];
        for (const eduInp of degreeOrSchoolInputs) {
          let cur = eduInp.parentElement;
          let cardContainer = cur;
          while (cur && cur !== document.body && cur.tagName !== "FORM") {
            const containsOther = degreeOrSchoolInputs.some((other) => other !== eduInp && cur.contains(other));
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

  // Generic Dynamic Repeater Autofill (Experience Details & Education)
  async function autofillRepeaters(profile) {
    let repeaterFilled = 0;
    const filledElements = new Set();
    if (typeof document === "undefined") return { repeaterFilled, filledElements };

    // 1. Experience Repeaters
    const expEntries = profile.workExperienceEntries || [];
    if (expEntries.length > 0) {
      const headings = Array.from(
        document.querySelectorAll("h1, h2, h3, h4, h5, h6, legend, div, span, label")
      ).filter((el) => {
        if (!isElementVisible(el)) return false;
        const txt = (el.innerText || el.textContent || "").trim();
        return (
          /^(?:work[-_ ]?)?experience(?:\s*(?:details|history|information))?$/i.test(txt) ||
          /^(?:employment|work|job)[-_ ]?(?:history|experience|details)$/i.test(txt) ||
          /\bwork[-_ ]?experience\b/i.test(txt)
        );
      });

      let container = null;
      for (const heading of headings) {
        container = resolveSectionContainer(heading);
        if (container) break;
      }

      const scope = container || document;
      const addBtn = Array.from(scope.querySelectorAll("button, a, [role='button'], input[type='button']")).find((b) => {
        const bText = (b.innerText || b.textContent || b.value || "").trim().toLowerCase();
        return (
          /add.*experience|add.*employment|add.*work|add.*job|add.*role|add.*position|\+\s*add/i.test(bText) &&
          !/education|skill|language|project|certificate/i.test(bText)
        );
      });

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
          row.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select")
        );

        for (const inp of inputs) {
          if (inp.disabled || inp.readOnly || filledElements.has(inp)) continue;
          const context = getElementContext(inp);
          let valToFill = "";
          let isCurrentCheck = false;

          if (/company|employer|organization/i.test(context) && !/title|role|location|city/i.test(context)) {
            valToFill = entry.company || "";
          } else if (/(?:job[-_ ]?)?title|designation|role|position/i.test(context) && !/company|location|city/i.test(context)) {
            valToFill = entry.jobTitle || entry.role || "";
          } else if (
            /(?:start|join(?:ing)?)[-_ ]?date|date[-_ ]?of[-_ ]?join|\bfrom\b/i.test(context) &&
            !/end|reliev|exit/i.test(context)
          ) {
            valToFill = formatJobDate(dateParts.start, inp);
          } else if (/(?:end|reliev(?:ing)?|exit)[-_ ]?date|date[-_ ]?of[-_ ]?reliev|\bto\b/i.test(context)) {
            const inpType = (inp.getAttribute("type") || inp.type || "text").toLowerCase();
            valToFill = entry.isCurrent ? (inpType !== "date" && inpType !== "month" ? "Present" : "") : formatJobDate(dateParts.end, inp);
          } else if (/dates?|period|duration/i.test(context)) {
            valToFill =
              entry.dates ||
              (dateParts.start ? `${dateParts.start} - ${entry.isCurrent ? "Present" : dateParts.end}` : "");
          } else if (/current|present|still[-_ ]?work/i.test(context) && (inp.type === "checkbox" || inp.type === "radio")) {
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
            inp.checked = Boolean(entry.isCurrent);
            inp.dispatchEvent(new Event("change", { bubbles: true }));
            inp.dispatchEvent(new Event("input", { bubbles: true }));
            flashField(inp);
            repeaterFilled++;
            filledElements.add(inp);
          } else if (valToFill) {
            if (inp.tagName.toLowerCase() === "select") {
              fillSelect(inp, valToFill);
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
        if (!isElementVisible(el)) return false;
        const txt = (el.innerText || el.textContent || "").trim();
        return (
          /^education(?:\s*(?:details|history|qualifications?))?$/i.test(txt) ||
          /^academic[-_ ]?(?:history|details)$/i.test(txt) ||
          /^degrees?(?:\s*(?:and|&)\s*qualifications?)?$/i.test(txt) ||
          /\beducation\b/i.test(txt)
        );
      });

      let container = null;
      for (const heading of headings) {
        container = resolveSectionContainer(heading);
        if (container) break;
      }

      const scope = container || document;
      const addBtn = Array.from(scope.querySelectorAll("button, a, [role='button'], input[type='button']")).find((b) => {
        const bText = (b.innerText || b.textContent || b.value || "").trim().toLowerCase();
        return (
          /add.*education|add.*degree|add.*qualification|add.*school|add.*college|\+\s*add/i.test(bText) &&
          !/experience|work/i.test(bText)
        );
      });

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
          row.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select")
        );

        for (const inp of inputs) {
          if (inp.disabled || inp.readOnly || filledElements.has(inp)) continue;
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
          } else if (/major|field[-_ ]?of[-_ ]?study|department|stream|branch|discipline|speciali[zs]ation/i.test(context)) {
            valToFill = entry.fieldOfStudy || entry.major || "";
          } else if (/current|pursuing|present|ongoing/i.test(context) && (inp.type === "checkbox" || inp.type === "radio")) {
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
            inp.checked = Boolean(entry.isCurrent);
            inp.dispatchEvent(new Event("change", { bubbles: true }));
            inp.dispatchEvent(new Event("input", { bubbles: true }));
            flashField(inp);
            repeaterFilled++;
            filledElements.add(inp);
          } else if (valToFill) {
            if (inp.tagName.toLowerCase() === "select") {
              fillSelect(inp, valToFill);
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

  // Main Autofill Routine (Single-page, repeater-aware, non-destructive)
  function autofillPage() {
    loadProfile(async (profile) => {
      try {
        // 1. Process Repeaters
        const { repeaterFilled, filledElements } = await autofillRepeaters(profile);

        // 2. Standard Form Fields on current visible page (pierces Shadow DOM & same-origin iframes)
        const inputs = querySelectorAllDeep(
          "input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select"
        );

        let standardFilled = 0;
        let skippedCount = 0;

        const expOccurrences = {};
        const eduOccurrences = {};

        for (const el of inputs) {
          if (filledElements.has(el)) continue;
          if (el.disabled || el.readOnly) continue;
          if (!isElementVisible(el)) continue;

          const tag = el.tagName.toLowerCase();
          const type = (el.getAttribute("type") || "text").toLowerCase();

          // Resume File Uploads
          if (type === "file") {
            const context = getElementContext(el);
            const isResume = context.includes("resume") || context.includes("cv") || context.includes("upload") ||
                             (el.name && /resume|cv/i.test(el.name)) || (el.id && /resume|cv/i.test(el.id));
            if (isResume) {
              const attached = attachResumeToWebForm(el, profile);
              if (attached) {
                standardFilled++;
                flashField(el.parentElement || el);
              }
            }
            continue;
          }

          const match = window.FormMatcher ? window.FormMatcher.matchElement(el, profile) : null;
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
            if (profile.workExperienceEntries && profile.workExperienceEntries[occ] && profile.workExperienceEntries[occ].company) {
              match.value = profile.workExperienceEntries[occ].company;
            }
          } else if (match.key === "currentTitle" || match.key === "primaryRole") {
            const occ = expOccurrences["title"] || 0;
            expOccurrences["title"] = occ + 1;
            const t =
              (profile.workExperienceEntries && profile.workExperienceEntries[occ] && (profile.workExperienceEntries[occ].jobTitle || profile.workExperienceEntries[occ].role));
            if (t) {
              match.value = t;
            }
          } else if (match.key === "degree" || match.key === "highestDegree") {
            const occ = eduOccurrences["degree"] || 0;
            eduOccurrences["degree"] = occ + 1;
            if (profile.educationEntries && profile.educationEntries[occ] && profile.educationEntries[occ].degree) {
              match.value = profile.educationEntries[occ].degree;
            }
          } else if (match.key === "university") {
            const occ = eduOccurrences["university"] || 0;
            eduOccurrences["university"] = occ + 1;
            const u =
              (profile.educationEntries && profile.educationEntries[occ] && (profile.educationEntries[occ].institution || profile.educationEntries[occ].university));
            if (u) {
              match.value = u;
            }
          } else if (match.key === "major") {
            const occ = eduOccurrences["major"] || 0;
            eduOccurrences["major"] = occ + 1;
            const m =
              (profile.educationEntries && profile.educationEntries[occ] && (profile.educationEntries[occ].fieldOfStudy || profile.educationEntries[occ].major));
            if (m) {
              match.value = m;
            }
          }

          let filled = false;
          if (tag === "select") {
            filled = fillSelect(el, match.value);
          } else if (type === "radio" || type === "checkbox") {
            filled = fillChoiceGroup(el, match.value);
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
        const dropzones = querySelectorAllDeep("[class*='dropzone'], [class*='upload'], [class*='file-picker']");
        dropzones.forEach((dz) => {
          if (!isElementVisible(dz)) return;
          const text = (dz.innerText || "").toLowerCase();
          if (text.includes("resume") || text.includes("upload") || text.includes("drag and drop")) {
            const fileInput = dz.querySelector("input[type='file']") || dz.parentElement?.querySelector("input[type='file']");
            if (fileInput && (!fileInput.files || fileInput.files.length === 0)) {
              attachResumeToWebForm(fileInput, profile);
              flashField(dz);
            }
          }
        });

        const totalFilled = repeaterFilled + standardFilled;
        if (totalFilled > 0 || window === window.top) {
          showNotificationBanner(totalFilled, skippedCount);
        }
      } catch (err) {
        console.error("[Smart Autofill] autofillPage error:", err);
        if (window === window.top) {
          showNotificationBanner("Autofill error — see console");
        }
      }
    });
  }

  // Notification Banner on Page
  function showNotificationBanner(filledCount, skippedCount = 0) {
    let banner = document.getElementById("smart-autofill-notification");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "smart-autofill-notification";
      document.body.appendChild(banner);
    }

    let text = "";
    if (typeof filledCount === "number") {
      if (filledCount > 0) {
        text = `Autofilled ${filledCount} field${filledCount > 1 ? "s" : ""} on this page!${skippedCount > 0 ? ` (${skippedCount} skipped)` : ""}`;
      } else {
        text = "No matching fields detected on this page.";
      }
    } else {
      text = String(filledCount);
    }

    banner.innerHTML = `
      <div class="smart-autofill-pill">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        <span>${text}</span>
      </div>
    `;

    banner.classList.add("show");
    setTimeout(() => {
      banner.classList.remove("show");
    }, 3800);
  }

  // SPA & Multi-page Transition Watcher
  function onPageOrStepChanged() {
    createFloatingButton();
  }

  window.addEventListener("popstate", onPageOrStepChanged);
  window.addEventListener("hashchange", onPageOrStepChanged);
  window.addEventListener("stepchange", onPageOrStepChanged);

  try {
    const _origPush = history.pushState;
    if (_origPush) {
      history.pushState = function (...args) {
        const ret = _origPush.apply(this, args);
        onPageOrStepChanged();
        return ret;
      };
    }
    const _origReplace = history.replaceState;
    if (_origReplace) {
      history.replaceState = function (...args) {
        const ret = _origReplace.apply(this, args);
        onPageOrStepChanged();
        return ret;
      };
    }
  } catch (e) {}

  // --- RESUME LOADER ---
  async function getResumeFile(profile) {
    try {
      // 1. If user uploaded a custom resume in popup storage
      if (profile && profile.customResumeBase64 && profile.customResumeName) {
        const res = await fetch(profile.customResumeBase64);
        const blob = await res.blob();
        return new File([blob], profile.customResumeName, { type: blob.type || "application/pdf" });
      }
      // 2. Default to bundled resume asset
      const bundledFileName = profile?.resumeFileName || "Amba Parmar Resume.pdf";
      const url = chrome.runtime.getURL("assets/" + bundledFileName);
      const res = await fetch(url);
      if (!res.ok) throw new Error("Resume asset not found");
      const blob = await res.blob();
      return new File([blob], bundledFileName, { type: "application/pdf" });
    } catch (err) {
      console.warn("[Smart Autofill] Could not load resume file:", err);
      return null;
    }
  }

  // --- GMAIL COMPOSE INTEGRATION ---
  const isGmail = window.location.hostname.includes("mail.google.com");

  async function autofillGmailCompose(composeBox, triggerBtn = null) {
    if (!composeBox) return;

    loadProfile(async (profile) => {
      let filledItems = [];

      // 1. Auto-set Subject
      const subjectInput = composeBox.querySelector('input[name="subjectbox"]') ||
                           document.querySelector('input[name="subjectbox"]');
      if (subjectInput) {
        const subject = profile.emailSubject || "Application for Software Developer | MERN & React Native | UI/UX | AI/ML";
        subjectInput.value = subject;
        subjectInput.dispatchEvent(new Event("focus", { bubbles: true }));
        subjectInput.dispatchEvent(new Event("input", { bubbles: true }));
        subjectInput.dispatchEvent(new Event("change", { bubbles: true }));
        subjectInput.dispatchEvent(new Event("blur", { bubbles: true }));
        flashField(subjectInput);
        filledItems.push("Subject");
      }

      // 2. Auto-set Message Body
      const bodyEl = composeBox.querySelector('div[aria-label="Message Body"], div[role="textbox"][g_editable="true"], div[contenteditable="true"]');
      if (bodyEl) {
        bodyEl.focus();
        const emailBody = profile.emailBody || profile.coverLetter || DEFAULT_PROFILE.coverLetter;

        // Convert multi-line text to clean HTML divs
        const paragraphs = emailBody.split(/\r?\n\r?\n/);
        const formattedHtml = paragraphs
          .map((p) => `<div>${p.replace(/\r?\n/g, "<br>")}</div>`)
          .join("<div><br></div>");

        try {
          document.execCommand("selectAll", false, null);
          const ok = document.execCommand("insertHTML", false, formattedHtml);
          if (!ok) bodyEl.innerHTML = formattedHtml;
        } catch (e) {
          bodyEl.innerHTML = formattedHtml;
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

        // Locate Gmail's file upload input
        const fileInput = composeBox.querySelector('input[type="file"][name="Filedata"]') ||
                          composeBox.querySelector('input[type="file"]') ||
                          document.querySelector('input[type="file"][name="Filedata"]') ||
                          document.querySelector('input[type="file"]');

        const dt = new DataTransfer();
        dt.items.add(resumeFile);

        if (fileInput) {
          try {
            fileInput.files = dt.files;
            fileInput.dispatchEvent(new Event("change", { bubbles: true }));
            fileInput.dispatchEvent(new Event("input", { bubbles: true }));
            attached = true;
          } catch (e) {
            console.warn("[Smart Autofill] File input assignment error:", e);
          }
        }

        // Also trigger drop event on message body
        try {
          const dropTarget = bodyEl || composeBox;
          const dropEvent = new DragEvent("drop", {
            bubbles: true,
            cancelable: true,
            dataTransfer: dt
          });
          dropTarget.dispatchEvent(dropEvent);
          attached = true;
        } catch (e) {}

        if (attached) {
          filledItems.push(`Resume (${resumeFile.name})`);
        }
      }

      // Feedback on trigger button
      if (triggerBtn) {
        const originalText = triggerBtn.innerHTML;
        triggerBtn.classList.add("success");
        triggerBtn.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>Attached & Filled!</span>
        `;
        setTimeout(() => {
          triggerBtn.classList.remove("success");
          triggerBtn.innerHTML = originalText;
        }, 2500);
      }

      showNotificationBanner(
        filledItems.length > 0
          ? `Autofilled ${filledItems.join(", ")}!`
          : "Filled email details!"
      );
    });
  }

  function injectGmailButton(composeBox) {
    if (!composeBox || composeBox.querySelector(".smart-autofill-gmail-btn")) return;

    // Create the button
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "smart-autofill-gmail-btn";
    btn.title = "Smart Autofill: Subject, Cover Letter & Resume Attachment";
    btn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
      </svg>
      <span>Auto Fill</span>
    `;

    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      autofillGmailCompose(composeBox, btn);
    });

    // Strategy 1: Place directly next to Send button inside td.gU.Up
    const sendCell = composeBox.querySelector("td.gU.Up");
    if (sendCell) {
      sendCell.appendChild(btn);
      return;
    }

    // Strategy 2: Place in bottom toolbar row tr.btC or .btC
    const toolbarRow = composeBox.querySelector("tr.btC, div.btC");
    if (toolbarRow) {
      const container = toolbarRow.querySelector("td.gU") || toolbarRow;
      container.appendChild(btn);
      return;
    }

    // Strategy 3: Place in toolbar div[role="toolbar"]
    const toolbar = composeBox.querySelector('div[role="toolbar"]');
    if (toolbar && toolbar.parentElement) {
      toolbar.parentElement.appendChild(btn);
      return;
    }

    // Fallback: Place inside composeBox header or footer
    composeBox.appendChild(btn);
  }

  function scanAndInjectGmailButtons() {
    // Look for all compose / reply containers in Gmail
    const composeBoxes = document.querySelectorAll(
      'div[role="dialog"], .AD, .M9, div[aria-label="New Message"], div[aria-label^="Draft"], div[aria-label^="Reply"], table.aoI'
    );

    composeBoxes.forEach((box) => {
      // Must contain subjectbox or message body or Send button
      const hasComposeContent = box.querySelector('input[name="subjectbox"], div[aria-label="Message Body"], div[role="textbox"], tr.btC');
      if (hasComposeContent) {
        injectGmailButton(box);
      }
    });
  }

  function initGmailIntegration() {
    // 1. Ensure any global floating button is completely removed
    const oldFloat = document.getElementById("smart-autofill-float-btn");
    if (oldFloat) oldFloat.remove();
    const oldContainer = document.getElementById("smart-autofill-fab-container");
    if (oldContainer) oldContainer.remove();

    // 2. Initial scan for currently open compose boxes
    scanAndInjectGmailButtons();

    // 3. Observe DOM for new compose popups or inline replies
    let scanTimeout = null;
    const observer = new MutationObserver(() => {
      if (scanTimeout) return;
      scanTimeout = setTimeout(() => {
        scanTimeout = null;
        scanAndInjectGmailButtons();
      }, 300);
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  // --- FLOATING ACTION WIDGET (NON-GMAIL PAGES) ---
  function toggleEmailFinderPanel() {
    let panel = document.getElementById("smart-email-finder-panel");
    if (panel) {
      panel.remove();
      return;
    }

    panel = document.createElement("div");
    panel.id = "smart-email-finder-panel";
    panel.innerHTML = `
      <div class="sef-header">
        <div class="sef-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <span>Email Finder (${window.location.hostname})</span>
        </div>
        <button type="button" class="sef-close-btn" id="sef-btn-close" title="Close">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
      <div class="sef-body" id="sef-body">
        <div style="text-align: center; padding: 24px; color: #94a3b8; font-size: 13px;">
          <div style="display: inline-block; width: 20px; height: 20px; border: 2px solid #6366f1; border-top-color: transparent; border-radius: 50%; animation: spin 0.8s linear infinite; margin-bottom: 10px;"></div>
          <div id="sef-status">Scanning page & crawling /careers, /contact...</div>
        </div>
      </div>
    `;

    document.body.appendChild(panel);

    panel.querySelector("#sef-btn-close").addEventListener("click", () => {
      panel.remove();
    });

    // Run master crawler
    chrome.runtime.sendMessage(
      { action: "SMART_SCAN_WEBSITE", tabUrl: window.location.href },
      (result) => {
        if (!chrome.runtime.lastError && result) {
          renderEmailFinderResults(result);
        } else if (window.EmailFinder && window.EmailFinder.scanAndCrawlWebsite) {
          window.EmailFinder.scanAndCrawlWebsite((statusText) => {
            const statusEl = document.getElementById("sef-status");
            if (statusEl) statusEl.textContent = statusText;
          }).then((res) => renderEmailFinderResults(res)).catch(() => {
            const bodyEl = document.getElementById("sef-body");
            if (bodyEl) bodyEl.innerHTML = `<div style="color: #ef4444; padding: 16px; font-size: 13px;">Failed to scan website for emails.</div>`;
          });
        }
      }
    );
  }

  function renderEmailFinderResults(result) {
    const bodyEl = document.getElementById("sef-body");
    if (!bodyEl) return;

    if (!result || !result.emails || result.emails.length === 0) {
      bodyEl.innerHTML = `
        <div style="text-align: center; padding: 28px 16px; color: #94a3b8; font-size: 13px;">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="1.8" style="margin-bottom: 8px;">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="8" y1="12" x2="16" y2="12"></line>
          </svg>
          <div style="font-weight: 600; color: #e2e8f0; margin-bottom: 4px;">No emails detected</div>
          <div>No public emails found on current page, /careers, or /contact.</div>
        </div>
      `;
      return;
    }

    bodyEl.innerHTML = "";

    result.emails.forEach((item) => {
      const card = document.createElement("div");
      card.className = "sef-card";
      card.innerHTML = `
        <div class="sef-card-header">
          <span class="sef-badge ${item.category}">${item.label}</span>
          <span class="sef-source">${item.sources ? item.sources[0] : ""}</span>
        </div>
        <div class="sef-email-text">${item.email}</div>
        <div class="sef-actions">
          <button type="button" class="sef-btn sef-btn-copy" data-email="${item.email}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
            <span>Copy</span>
          </button>
          <a class="sef-btn sef-btn-gmail" href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(item.email)}&su=${encodeURIComponent(currentProfile.emailSubject || 'Application for Software Developer')}" target="_blank">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
              <polyline points="22,6 12,13 2,6"></polyline>
            </svg>
            <span>Compose</span>
          </a>
        </div>
      `;

      // Copy handler
      const copyBtn = card.querySelector(".sef-btn-copy");
      copyBtn.addEventListener("click", () => {
        navigator.clipboard.writeText(item.email).then(() => {
          copyBtn.classList.add("copied");
          copyBtn.querySelector("span").textContent = "Copied!";
          setTimeout(() => {
            copyBtn.classList.remove("copied");
            copyBtn.querySelector("span").textContent = "Copy";
          }, 2000);
        });
      });

      bodyEl.appendChild(card);
    });
  }

  function createFloatingButton() {
    // Only create on top-level non-Gmail pages
    if (isGmail || window !== window.top) return;
    if (document.getElementById("smart-autofill-fab-container")) return;

    const container = document.createElement("div");
    container.id = "smart-autofill-fab-container";
    container.className = "smart-autofill-fab-container";

    // Primary Fill button
    const fillBtn = document.createElement("button");
    fillBtn.id = "smart-autofill-float-btn";
    fillBtn.title = "Smart Autofill Application Form (Alt+Shift+F)";
    fillBtn.innerHTML = `
      <div class="smart-autofill-fab-inner">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
        </svg>
        <span class="smart-autofill-fab-text">Auto Fill</span>
      </div>
    `;
    fillBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isExtensionContextValid()) {
        showNotificationBanner("Extension reloaded — please refresh this page once.");
        return;
      }
      autofillPage();
      try {
        if (chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ action: "TRIGGER_AUTOFILL_ALL_FRAMES" }).catch(() => {});
        }
      } catch (err) {}
    });

    // Secondary Email Finder button
    const finderBtn = document.createElement("button");
    finderBtn.id = "smart-autofill-finder-btn";
    finderBtn.className = "smart-autofill-fab-secondary";
    finderBtn.title = "Scan website for Careers, Contact & Support emails";
    finderBtn.style.padding = "10px 14px";
    finderBtn.style.borderRadius = "9999px";
    finderBtn.style.cursor = "pointer";
    finderBtn.style.fontSize = "13.5px";
    finderBtn.style.fontWeight = "600";
    finderBtn.style.display = "flex";
    finderBtn.style.alignItems = "center";
    finderBtn.style.gap = "6px";
    finderBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
        <circle cx="11" cy="11" r="8"></circle>
        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
      </svg>
      <span>Find Email</span>
    `;
    finderBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleEmailFinderPanel();
    });

    container.appendChild(fillBtn);
    container.appendChild(finderBtn);
    document.body.appendChild(container);
  }

  // Message Listener from Popup or Keyboard Shortcut
  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === "AUTOFILL_NOW") {
        if (request.fromTopFrame && window === window.top) {
          sendResponse({ status: "skipped_top_frame" });
          return true;
        }
        if (isGmail) {
          const activeCompose = document.querySelector('div[role="dialog"], .AD, .M9, table.aoI');
          autofillGmailCompose(activeCompose);
          sendResponse({ status: "gmail_filled" });
        } else {
          autofillPage();
          sendResponse({ status: "success" });
        }
      } else if (request.action === "UPDATE_PROFILE") {
        currentProfile = { ...currentProfile, ...request.profile };
        sendResponse({ status: "updated" });
      } else if (request.action === "EXTRACT_PAGE_EMAILS") {
        try {
          const domEmails = window.EmailFinder && window.EmailFinder.extractFromDOM
            ? window.EmailFinder.extractFromDOM(document, "Active Page DOM")
            : [];
          sendResponse({ emails: domEmails });
        } catch (e) {
          sendResponse({ emails: [] });
        }
        return true;
      } else if (request.action === "FIND_EMAILS") {
        if (window.EmailFinder && window.EmailFinder.scanAndCrawlWebsite) {
          window.EmailFinder.scanAndCrawlWebsite()
            .then((result) => sendResponse(result))
            .catch((err) => sendResponse({ error: err.message, emails: [] }));
          return true; // Keep message channel open for async response
        } else {
          sendResponse({ error: "EmailFinder module not loaded", emails: [] });
        }
      }
      return true;
    });
  }

  loadProfile(() => {
    if (isGmail) {
      initGmailIntegration();
    } else {
      createFloatingButton();
    }
  });
})();

