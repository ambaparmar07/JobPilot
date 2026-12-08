document.addEventListener("DOMContentLoaded", () => {
  // Elements
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanes = document.querySelectorAll(".tab-pane");
  const saveBtn = document.getElementById("btn-save");
  const fillNowBtn = document.getElementById("btn-fill-now");
  const headerFindBtn = document.getElementById("btn-find-emails");
  const finderViewOverlay = document.getElementById("finder-view-overlay");
  const btnFinderBack = document.getElementById("btn-finder-back");
  const saveStatus = document.getElementById("save-status");
  const addCustomBtn = document.getElementById("btn-add-custom");
  const customContainer = document.getElementById("custom-fields-container");

  // Dynamic Experience & Education Containers & Controls
  const experienceContainer = document.getElementById("experience-entries-container");
  const educationContainer = document.getElementById("education-entries-container");
  const addExperienceBtn = document.getElementById("btn-add-experience");
  const addEducationBtn = document.getElementById("btn-add-education");

  // Clear Profile Controls
  const clearProfileBtn = document.getElementById("btn-clear-profile");
  const clearProfileModal = document.getElementById("clear-profile-modal");
  const chkRemovePdf = document.getElementById("chk-remove-pdf");
  const btnCancelClear = document.getElementById("btn-cancel-clear");
  const btnConfirmClear = document.getElementById("btn-confirm-clear");

  // Email & Resume Tab Elements
  const emailSubjectEl = document.getElementById("emailSubject");
  const emailBodyEl = document.getElementById("emailBody");
  const emailDraftStatus = document.getElementById("email-draft-status");
  const btnRegenerateEmail = document.getElementById("btn-regenerate-email");

  // Q&A AI Draft Buttons
  const btnAiLeaving = document.getElementById("btn-ai-leaving");
  const btnAiWhy = document.getElementById("btn-ai-why");
  const btnAiStrengths = document.getElementById("btn-ai-strengths");

  // Email Finder Elements
  const finderDomain = document.getElementById("finder-current-domain");
  const popupScanBtn = document.getElementById("btn-popup-scan");
  const finderStatusText = document.getElementById("finder-status-text");
  const finderResultsContainer = document.getElementById("finder-results-container");

  // Resume Elements
  const resumeFileNameEl = document.getElementById("resume-file-name");
  const resumeBadgeEl = document.getElementById("resume-badge");
  const customResumeInput = document.getElementById("custom-resume-input");
  const resetResumeBtn = document.getElementById("btn-reset-resume");

  let profile = { ...DEFAULT_PROFILE };

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function switchTab(tabId) {
    tabBtns.forEach((b) => b.classList.remove("active"));
    tabPanes.forEach((p) => p.classList.remove("active"));
    const activeBtn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
    if (activeBtn) activeBtn.classList.add("active");
    const targetPane = document.getElementById(tabId);
    if (targetPane) targetPane.classList.add("active");
  }

  // Tab switching
  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tabId = btn.getAttribute("data-tab");
      switchTab(tabId);
    });
  });

  // Header "Find Emails" button -> Opens dedicated Finder Overlay
  if (headerFindBtn && finderViewOverlay) {
    headerFindBtn.addEventListener("click", () => {
      finderViewOverlay.classList.add("open");
      updateActiveDomain();
      if (popupScanBtn) popupScanBtn.click();
    });
  }

  // Back button in Finder Overlay -> Return to Profile view
  if (btnFinderBack && finderViewOverlay) {
    btnFinderBack.addEventListener("click", () => {
      finderViewOverlay.classList.remove("open");
    });
  }

  // Detect and track active tab domain
  function updateActiveDomain() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs && tabs[0] && tabs[0].url) {
        try {
          const url = new URL(tabs[0].url);
          if (finderDomain) finderDomain.textContent = url.hostname;
        } catch (e) {}
      }
    });
  }

  updateActiveDomain();

  if (chrome.tabs && chrome.tabs.onActivated) {
    chrome.tabs.onActivated.addListener(() => updateActiveDomain());
  }
  if (chrome.tabs && chrome.tabs.onUpdated) {
    chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
      if (changeInfo.status === "complete" || changeInfo.url) {
        updateActiveDomain();
      }
    });
  }

  // Update email draft badge (distinguishing auto draft from custom edited)
  function updateEmailDraftBadge() {
    if (!emailDraftStatus) return;
    if (profile.emailDraftIsCustomEdited) {
      emailDraftStatus.textContent = "Custom Edited";
      emailDraftStatus.className = "draft-badge edited";
    } else {
      emailDraftStatus.textContent = "Auto-Drafted (Local Heuristic)";
      emailDraftStatus.className = "draft-badge auto";
    }
  }

  function syncDerivedExperienceScalars() {
    const entries = profile.workExperienceEntries || [];
    if (entries.length > 0) {
      const currentEntry = entries.find((e) => e.isCurrent) || entries[0];
      profile.currentTitle = currentEntry.jobTitle || currentEntry.role || "";
      profile.currentCompany = currentEntry.company || "";
    } else {
      profile.currentTitle = "";
      profile.currentCompany = "";
    }
    const tInput = document.querySelector('[data-bind="currentTitle"]');
    if (tInput) tInput.value = profile.currentTitle;
    const cInput = document.querySelector('[data-bind="currentCompany"]');
    if (cInput) cInput.value = profile.currentCompany;
  }

  function syncDerivedEducationScalars() {
    const entries = profile.educationEntries || [];
    if (entries.length > 0) {
      const first = entries[0];
      profile.degree = first.degree || "";
      profile.university = first.institution || first.university || "";
      profile.major = first.fieldOfStudy || first.major || "";
      profile.graduationYear = first.graduationYear || first.endYear || "";
      profile.educationStartYear = first.startYear || "";
      profile.educationGpa = first.gpa || "";
      if (first.degree) {
        if (!profile.highestDegree) profile.highestDegree = first.degree;
        if (!profile.highestQualification) profile.highestQualification = first.degree;
      }
    } else {
      profile.degree = "";
      profile.university = "";
      profile.major = "";
      profile.graduationYear = "";
      profile.educationStartYear = "";
      profile.educationGpa = "";
    }
    const dInput = document.querySelector('[data-bind="degree"]');
    if (dInput) dInput.value = profile.degree;
    const uInput = document.querySelector('[data-bind="university"]');
    if (uInput) uInput.value = profile.university;
    const yInput = document.querySelector('[data-bind="graduationYear"]');
    if (yInput) yInput.value = profile.graduationYear;
  }

  // Render Dynamic Work Experience Entries
  function renderExperienceEntries() {
    if (!experienceContainer) return;
    experienceContainer.innerHTML = "";
    const entries = profile.workExperienceEntries || [];
    if (entries.length === 0) {
      experienceContainer.innerHTML = `<div style="color: #64748b; font-size: 11.5px; font-style: italic;">No work experience entries added yet.</div>`;
      return;
    }

    entries.forEach((item, index) => {
      const card = document.createElement("div");
      card.className = "entry-card" + (item._isEditing ? " entry-card-editing" : "");

      if (item._isEditing) {
        card.innerHTML = `
          <div class="entry-edit-form">
            <div style="font-size: 11px; font-weight: 700; color: #a5b4fc; margin-bottom: 4px;">Edit Experience</div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Job Title / Role</label>
              <input type="text" class="input-card-title" value="${escapeHtml(item.jobTitle || item.role || "")}" placeholder="Job Title">
            </div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Company</label>
              <input type="text" class="input-card-company" value="${escapeHtml(item.company || "")}" placeholder="Company Name">
            </div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Dates (e.g. 2021 - Present)</label>
              <input type="text" class="input-card-dates" value="${escapeHtml(item.dates || "")}" placeholder="Dates">
            </div>
            <div class="form-group" style="margin-bottom: 7px;">
              <label>Description / Achievements</label>
              <textarea class="input-card-desc" rows="2" placeholder="Responsibilities, achievements...">${escapeHtml(item.description || "")}</textarea>
            </div>
            <div style="display: flex; justify-content: flex-end; gap: 6px;">
              <button type="button" class="btn-card-action btn-edit-cancel">Cancel</button>
              <button type="button" class="btn-card-action btn-edit-save" style="background: #4f46e5; color: #fff; border-color: #6366f1; font-weight: 600;">Save</button>
            </div>
          </div>
        `;

        const inputTitle = card.querySelector(".input-card-title");
        const inputComp = card.querySelector(".input-card-company");
        const inputDates = card.querySelector(".input-card-dates");
        const inputDesc = card.querySelector(".input-card-desc");

        card.querySelector(".btn-edit-save").addEventListener("click", () => {
          item.jobTitle = inputTitle.value.trim();
          item.role = inputTitle.value.trim();
          item.company = inputComp.value.trim();
          item.dates = inputDates.value.trim();
          item.isCurrent = /present|current|now/i.test(item.dates);
          item.description = inputDesc.value.trim();
          delete item._isEditing;
          delete item._isNew;
          delete item._original;

          syncDerivedExperienceScalars();
          renderExperienceEntries();
          persistProfileToStorage();
        });

        card.querySelector(".btn-edit-cancel").addEventListener("click", () => {
          if (item._isNew) {
            entries.splice(index, 1);
          } else if (item._original) {
            Object.assign(item, item._original);
            delete item._original;
            delete item._isEditing;
          } else {
            delete item._isEditing;
          }
          renderExperienceEntries();
        });

      } else {
        const title = item.jobTitle || item.role || "Job Title";
        const comp = item.company || "Company";
        const dates = item.dates || (item.startDate ? `${item.startDate} - ${item.endDate || "Present"}` : "");
        const metaParts = [];
        if (dates) metaParts.push(dates);
        if (item.isCurrent) metaParts.push("Current Role");
        if (item.employmentType) metaParts.push(item.employmentType);
        if (item.location) metaParts.push(item.location);

        card.innerHTML = `
          <div class="entry-card-header">
            <div>
              <div class="entry-card-title">${escapeHtml(title)}</div>
              <div class="entry-card-subtitle">${escapeHtml(comp)}</div>
            </div>
            <div class="entry-card-actions">
              <button type="button" class="btn-card-action btn-card-edit" title="Edit entry">✎ Edit</button>
              <button type="button" class="btn-card-action btn-card-delete" title="Remove entry">Delete</button>
            </div>
          </div>
          ${metaParts.length > 0 ? `<div class="entry-card-meta">${metaParts.map(escapeHtml).join(" • ")}</div>` : ""}
          ${item.description ? `<div class="entry-card-desc">${escapeHtml(item.description)}</div>` : ""}
        `;

        card.querySelector(".btn-card-delete").addEventListener("click", () => {
          entries.splice(index, 1);
          profile.workExperienceEntries = entries;
          syncDerivedExperienceScalars();
          renderExperienceEntries();
          persistProfileToStorage();
        });

        card.querySelector(".btn-card-edit").addEventListener("click", () => {
          item._original = { ...item };
          item._isEditing = true;
          renderExperienceEntries();
        });
      }

      experienceContainer.appendChild(card);
    });
  }

  // Render Dynamic Education Entries
  function renderEducationEntries() {
    if (!educationContainer) return;
    educationContainer.innerHTML = "";
    const entries = profile.educationEntries || [];
    if (entries.length === 0) {
      educationContainer.innerHTML = `<div style="color: #64748b; font-size: 11.5px; font-style: italic;">No education entries added yet.</div>`;
      return;
    }

    entries.forEach((item, index) => {
      const card = document.createElement("div");
      card.className = "entry-card" + (item._isEditing ? " entry-card-editing" : "");

      if (item._isEditing) {
        const startParts = (item.startDate || "").trim().split(/\s+/);
        const endParts = (item.endDate || "").trim().split(/\s+/);
        const initStartMonth = item.startMonth || (startParts.length >= 2 ? startParts[0] : "");
        const initStartYear = item.startYear || (startParts.length >= 2 ? startParts[1] : (/^\d{4}$/.test(item.startDate || "") ? item.startDate : ""));
        const initEndMonth = item.endMonth || (!item.isCurrent && endParts.length >= 2 ? endParts[0] : "");
        const initEndYear = item.endYear || (!item.isCurrent && endParts.length >= 2 ? endParts[1] : (/^\d{4}$/.test(item.endDate || "") ? item.endDate : ""));
        const initIsCurrent = Boolean(item.isCurrent || /^present|current$/i.test((item.endDate || "").trim()));

        card.innerHTML = `
          <div class="entry-edit-form">
            <div style="font-size: 11px; font-weight: 700; color: #a5b4fc; margin-bottom: 4px;">Edit Education</div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Institution / University</label>
              <input type="text" class="input-card-inst" value="${escapeHtml(item.institution || item.university || "")}" placeholder="University / College">
            </div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Degree / Qualification</label>
              <input type="text" class="input-card-deg" value="${escapeHtml(item.degree || "")}" placeholder="e.g. B.Tech, M.S.">
            </div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Field of Study / Major / Department</label>
              <input type="text" class="input-card-major" value="${escapeHtml(item.fieldOfStudy || item.major || "")}" placeholder="e.g. Computer Science">
            </div>
            <div class="field-grid" style="margin-bottom: 5px;">
              <div class="form-group" style="margin-bottom: 0;">
                <label>Start Month</label>
                <input type="text" class="input-card-start-month" value="${escapeHtml(initStartMonth)}" placeholder="e.g. Aug">
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>Start Year</label>
                <input type="text" class="input-card-start-year" value="${escapeHtml(initStartYear)}" placeholder="e.g. 2022">
              </div>
            </div>
            <div class="field-grid" style="margin-bottom: 5px;">
              <div class="form-group" style="margin-bottom: 0;">
                <label>End Month</label>
                <input type="text" class="input-card-end-month" value="${escapeHtml(initEndMonth)}" placeholder="e.g. May" ${initIsCurrent ? "disabled" : ""}>
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>End Year</label>
                <input type="text" class="input-card-end-year" value="${escapeHtml(initEndYear)}" placeholder="e.g. 2026" ${initIsCurrent ? "disabled" : ""}>
              </div>
            </div>
            <div class="form-group" style="margin-bottom: 5px; display: flex; align-items: center; gap: 6px;">
              <input type="checkbox" class="input-card-current" ${initIsCurrent ? "checked" : ""} style="width: auto; cursor: pointer;">
              <label style="margin: 0; cursor: pointer;">Currently pursuing</label>
            </div>
            <div class="field-grid" style="margin-bottom: 5px;">
              <div class="form-group" style="margin-bottom: 0;">
                <label>Graduation Year</label>
                <input type="text" class="input-card-year" value="${escapeHtml(item.graduationYear || initEndYear || "")}" placeholder="e.g. 2026">
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>GPA / Percentage (optional)</label>
                <input type="text" class="input-card-gpa" value="${escapeHtml(item.gpa || "")}" placeholder="e.g. 8.52 or 85%">
              </div>
            </div>
            <div class="form-group" style="margin-bottom: 7px;">
              <label>Relevant Coursework (optional)</label>
              <input type="text" class="input-card-coursework" value="${escapeHtml(item.coursework || "")}" placeholder="e.g. Algorithms, Databases, AI">
            </div>
            <div style="display: flex; justify-content: flex-end; gap: 6px;">
              <button type="button" class="btn-card-action btn-edit-cancel">Cancel</button>
              <button type="button" class="btn-card-action btn-edit-save" style="background: #4f46e5; color: #fff; border-color: #6366f1; font-weight: 600;">Save</button>
            </div>
          </div>
        `;

        const inputDeg = card.querySelector(".input-card-deg");
        const inputInst = card.querySelector(".input-card-inst");
        const inputMajor = card.querySelector(".input-card-major");
        const inputStartMonth = card.querySelector(".input-card-start-month");
        const inputStartYear = card.querySelector(".input-card-start-year");
        const inputEndMonth = card.querySelector(".input-card-end-month");
        const inputEndYear = card.querySelector(".input-card-end-year");
        const inputCurrent = card.querySelector(".input-card-current");
        const inputYear = card.querySelector(".input-card-year");
        const inputGpa = card.querySelector(".input-card-gpa");
        const inputCoursework = card.querySelector(".input-card-coursework");

        inputCurrent.addEventListener("change", () => {
          const checked = inputCurrent.checked;
          inputEndMonth.disabled = checked;
          inputEndYear.disabled = checked;
        });

        card.querySelector(".btn-edit-save").addEventListener("click", () => {
          const sMonth = inputStartMonth.value.trim();
          const sYear = inputStartYear.value.trim();
          const eMonth = inputEndMonth.value.trim();
          const eYear = inputEndYear.value.trim();
          const isCurr = Boolean(inputCurrent.checked);

          item.degree = inputDeg.value.trim();
          item.institution = inputInst.value.trim();
          item.university = inputInst.value.trim();
          item.fieldOfStudy = inputMajor.value.trim();
          item.major = inputMajor.value.trim();
          item.startMonth = sMonth;
          item.startYear = sYear;
          item.endMonth = isCurr ? "" : eMonth;
          item.endYear = isCurr ? "" : eYear;
          item.isCurrent = isCurr;
          item.startDate = [sMonth, sYear].filter(Boolean).join(" ");
          item.endDate = isCurr ? "Present" : [eMonth, eYear].filter(Boolean).join(" ");
          item.graduationYear = inputYear.value.trim() || (!isCurr ? eYear : "");
          item.gpa = inputGpa.value.trim();
          item.coursework = inputCoursework.value.trim();
          delete item._isEditing;
          delete item._isNew;
          delete item._original;

          syncDerivedEducationScalars();
          renderEducationEntries();
          persistProfileToStorage();
        });

        card.querySelector(".btn-edit-cancel").addEventListener("click", () => {
          if (item._isNew) {
            entries.splice(index, 1);
          } else if (item._original) {
            Object.assign(item, item._original);
            delete item._original;
            delete item._isEditing;
          } else {
            delete item._isEditing;
          }
          renderEducationEntries();
        });

      } else {
        const deg = item.degree || "Degree";
        const inst = item.institution || item.university || "Institution";
        const startLabel = item.startDate || [item.startMonth, item.startYear].filter(Boolean).join(" ");
        const endLabel = item.isCurrent ? "Present" : (item.endDate || [item.endMonth, item.endYear].filter(Boolean).join(" ") || item.graduationYear || "");
        const dateRange = startLabel && endLabel ? `${startLabel} – ${endLabel}` : (item.graduationYear ? `Graduated ${item.graduationYear}` : (endLabel || ""));
        const metaParts = [];
        if (item.fieldOfStudy || item.major) metaParts.push(item.fieldOfStudy || item.major);
        if (dateRange) metaParts.push(dateRange);
        if (item.isCurrent) metaParts.push("Currently pursuing");
        if (item.gpa) metaParts.push(`GPA: ${item.gpa}`);

        card.innerHTML = `
          <div class="entry-card-header">
            <div>
              <div class="entry-card-title">${escapeHtml(deg)}</div>
              <div class="entry-card-subtitle">${escapeHtml(inst)}</div>
            </div>
            <div class="entry-card-actions">
              <button type="button" class="btn-card-action btn-card-edit" title="Edit degree">✎ Edit</button>
              <button type="button" class="btn-card-action btn-card-delete" title="Remove degree">Delete</button>
            </div>
          </div>
          ${metaParts.length > 0 ? `<div class="entry-card-meta">${metaParts.map(escapeHtml).join(" • ")}</div>` : ""}
          ${item.coursework ? `<div class="entry-card-desc">Coursework: ${escapeHtml(item.coursework)}</div>` : ""}
        `;

        card.querySelector(".btn-card-delete").addEventListener("click", () => {
          entries.splice(index, 1);
          profile.educationEntries = entries;
          syncDerivedEducationScalars();
          renderEducationEntries();
          persistProfileToStorage();
        });

        card.querySelector(".btn-card-edit").addEventListener("click", () => {
          item._original = { ...item };
          item._isEditing = true;
          renderEducationEntries();
        });
      }

      educationContainer.appendChild(card);
    });
  }

  // Add Experience button handler
  if (addExperienceBtn) {
    addExperienceBtn.addEventListener("click", () => {
      if (!profile.workExperienceEntries) profile.workExperienceEntries = [];
      profile.workExperienceEntries.push({
        jobTitle: "",
        role: "",
        company: "",
        dates: "",
        description: "",
        _isEditing: true,
        _isNew: true,
      });
      renderExperienceEntries();
    });
  }

  // Add Education button handler
  if (addEducationBtn) {
    addEducationBtn.addEventListener("click", () => {
      if (!profile.educationEntries) profile.educationEntries = [];
      profile.educationEntries.push({
        degree: "",
        institution: "",
        university: "",
        fieldOfStudy: "",
        major: "",
        startMonth: "",
        startYear: "",
        endMonth: "",
        endYear: "",
        isCurrent: false,
        graduationYear: "",
        gpa: "",
        coursework: "",
        _isEditing: true,
        _isNew: true,
      });
      renderEducationEntries();
    });
  }

  // Clear Profile button & modal handlers
  if (clearProfileBtn && clearProfileModal) {
    clearProfileBtn.addEventListener("click", () => {
      if (chkRemovePdf) chkRemovePdf.checked = false;
      clearProfileModal.classList.add("open");
    });
  }

  if (btnCancelClear && clearProfileModal) {
    btnCancelClear.addEventListener("click", () => {
      clearProfileModal.classList.remove("open");
    });
  }

  if (btnConfirmClear && clearProfileModal) {
    btnConfirmClear.addEventListener("click", () => {
      const removePdf = chkRemovePdf ? chkRemovePdf.checked : false;
      if (window.ResumeParser && window.ResumeParser.clearCandidateProfile) {
        profile = window.ResumeParser.clearCandidateProfile({
          existingProfile: profile,
          removeResumeFile: removePdf,
        });
      } else {
        for (const k of Object.keys(profile)) {
          if (!["authorizedToWork", "requireSponsorship", "willingToRelocate", "customFields"].includes(k)) {
            profile[k] = "";
          }
        }
        delete profile.workExperienceEntries;
        delete profile.educationEntries;
        if (removePdf) {
          delete profile.customResumeBase64;
          delete profile.customResumeName;
          profile.resumeFileName = "Amba Parmar Resume.pdf";
        }
      }

      populateFormFromProfile();
      persistProfileToStorage();

      saveStatus.textContent = "Candidate profile cleared!";
      saveStatus.style.color = "#10b981";
      setTimeout(() => {
        saveStatus.textContent = "All changes saved locally";
        saveStatus.style.color = "#94a3b8";
      }, 2500);

      clearProfileModal.classList.remove("open");
    });
  }

  // Regenerate Candidate Email Draft button
  if (btnRegenerateEmail) {
    btnRegenerateEmail.addEventListener("click", () => {
      if (profile.emailDraftIsCustomEdited) {
        const confirmed = confirm(
          "You have custom edits in your candidate email draft. Regenerating will replace them with a fresh draft derived from your confirmed profile facts. Do you want to proceed?"
        );
        if (!confirmed) return;
      }
      if (window.ResumeParser && window.ResumeParser.generateCandidateEmailDraft) {
        const draft = window.ResumeParser.generateCandidateEmailDraft(profile);
        profile.emailSubject = draft.emailSubject;
        profile.emailBody = draft.emailBody;
        profile.emailDraftIsCustomEdited = false;
        profile.emailDraftIsAiGenerated = false;
        if (emailSubjectEl) emailSubjectEl.value = draft.emailSubject;
        if (emailBodyEl) emailBodyEl.value = draft.emailBody;
        updateEmailDraftBadge();
        persistProfileToStorage();
      }
    });
  }

  // AI Q&A helpers
  if (btnAiLeaving) {
    btnAiLeaving.addEventListener("click", async () => {
      if (window.ResumeParser?.aiAssistant) {
        const res = await window.ResumeParser.aiAssistant.answerQuestion({
          question: "Why do you want to leave current company?",
          profile,
        });
        const el = document.getElementById("reasonForLeaving");
        if (el && res.content) {
          el.value = res.content;
          profile.reasonForLeaving = res.content;
          persistProfileToStorage();
        } else if (!res.content) {
          alert(
            "Reason for leaving must be user-provided or approved. Please enter your reason directly in this field; JobPilot never copies your professional summary here."
          );
        }
      }
    });
  }

  if (btnAiWhy) {
    btnAiWhy.addEventListener("click", async () => {
      if (window.ResumeParser?.aiAssistant) {
        const res = await window.ResumeParser.aiAssistant.answerQuestion({
          question: "Why do you want to work here?",
          profile,
        });
        const el = document.getElementById("whyThisCompany");
        if (el && res.content) {
          el.value = res.content;
          profile.whyThisCompany = res.content;
          persistProfileToStorage();
        }
      }
    });
  }

  if (btnAiStrengths) {
    btnAiStrengths.addEventListener("click", async () => {
      if (window.ResumeParser?.aiAssistant) {
        const res = await window.ResumeParser.aiAssistant.answerQuestion({
          question: "Key strengths & value proposition",
          profile,
        });
        const el = document.getElementById("strengths");
        if (el && res.content) {
          el.value = res.content;
          profile.strengths = res.content;
          persistProfileToStorage();
        }
      }
    });
  }

  // Render Custom Fields
  function renderCustomFields(fields) {
    customContainer.innerHTML = "";
    if (!fields || fields.length === 0) {
      customContainer.innerHTML = `<div style="color: #64748b; font-size: 12px; font-style: italic;">No custom fields added yet.</div>`;
      return;
    }

    fields.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "custom-row";
      row.innerHTML = `
        <input type="text" class="custom-key-input" placeholder="Field/Question keyword" value="${item.key || ""}">
        <input type="text" class="custom-val-input" placeholder="Your Answer" value="${item.value || ""}">
        <button type="button" class="btn-remove-custom" title="Remove field">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      `;

      row.querySelector(".btn-remove-custom").addEventListener("click", () => {
        fields.splice(index, 1);
        renderCustomFields(fields);
        persistProfileToStorage();
      });

      const keyInput = row.querySelector(".custom-key-input");
      const valInput = row.querySelector(".custom-val-input");
      keyInput.addEventListener("input", (e) => {
        item.key = e.target.value;
        persistProfileToStorage();
      });
      valInput.addEventListener("input", (e) => {
        item.value = e.target.value;
        persistProfileToStorage();
      });

      customContainer.appendChild(row);
    });
  }

  // Update Resume UI display
  function updateResumeDisplay() {
    if (profile.customResumeBase64 && profile.customResumeName) {
      if (resumeFileNameEl) resumeFileNameEl.textContent = profile.customResumeName;
      if (resumeBadgeEl) {
        resumeBadgeEl.textContent = "CUSTOM RESUME";
        resumeBadgeEl.style.background = "rgba(99, 102, 241, 0.2)";
        resumeBadgeEl.style.color = "#818cf8";
      }
    } else {
      if (resumeFileNameEl) resumeFileNameEl.textContent = profile.resumeFileName || "Amba Parmar Resume.pdf";
      if (resumeBadgeEl) {
        resumeBadgeEl.textContent = `BUNDLED (${profile.resumeFileName || "Amba Parmar Resume.pdf"})`;
        resumeBadgeEl.style.background = "rgba(16, 185, 129, 0.2)";
        resumeBadgeEl.style.color = "#34d399";
      }
    }
  }

  // Resume Review Elements
  const resumeReviewOverlay = document.getElementById("resume-review-overlay");
  const btnReviewClose = document.getElementById("btn-review-close");
  const btnReviewCancel = document.getElementById("btn-review-cancel");
  const btnReviewApply = document.getElementById("btn-review-apply");
  const rvoLoading = document.getElementById("rvo-loading");
  const rvoError = document.getElementById("rvo-error");
  const rvoForm = document.getElementById("rvo-form");
  const btnRvoErrorClose = document.getElementById("btn-rvo-error-close");
  const rvoDetectionSummary = document.getElementById("rvo-detection-summary");
  const rvoErrorTitle = document.getElementById("rvo-error-title");
  const rvoErrorDesc = document.getElementById("rvo-error-desc");
  const rvoWorkEntriesContainer = document.getElementById("rvo-work-entries-container");
  const rvoEducationEntriesContainer = document.getElementById("rvo-education-entries-container");
  const tagWorkEntries = document.getElementById("tag-workExperienceEntries");
  const tagEduEntries = document.getElementById("tag-educationEntries");
  const btnRvoAddWork = document.getElementById("btn-rvo-add-work");
  const btnRvoAddEdu = document.getElementById("btn-rvo-add-edu");

  let pendingReviewedWorkEntries = [];
  let pendingReviewedEduEntries = [];

  const REVIEW_FIELD_KEYS = [
    "firstName",
    "lastName",
    "email",
    "phone",
    "street",
    "city",
    "state",
    "country",
    "postalCode",
    "currentTitle",
    "currentCompany",
    "experienceYears",
    "experienceMonths",
    "totalExperience",
    "relevantExperience",
    "noticePeriod",
    "currentCtc",
    "expectedCtc",
    "salaryCurrency",
    "salaryPeriod",
    "skills",
    "summary",
    "university",
    "degree",
    "major",
    "highestQualification",
    "graduationYear",
    "linkedin",
    "github",
    "portfolio",
  ];

  function closeReviewOverlay() {
    if (resumeReviewOverlay) {
      resumeReviewOverlay.classList.remove("open");
    }
    if (customResumeInput) {
      customResumeInput.value = "";
    }
  }

  if (btnReviewClose) btnReviewClose.addEventListener("click", closeReviewOverlay);
  if (btnReviewCancel) btnReviewCancel.addEventListener("click", closeReviewOverlay);
  if (btnRvoErrorClose) btnRvoErrorClose.addEventListener("click", closeReviewOverlay);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && resumeReviewOverlay && resumeReviewOverlay.classList.contains("open")) {
      closeReviewOverlay();
    }
    if (e.key === "Escape" && clearProfileModal && clearProfileModal.classList.contains("open")) {
      clearProfileModal.classList.remove("open");
    }
  });

  function renderReviewedWorkEntries() {
    if (!rvoWorkEntriesContainer) return;
    rvoWorkEntriesContainer.innerHTML = "";
    if (pendingReviewedWorkEntries.length === 0) {
      rvoWorkEntriesContainer.innerHTML = `<div style="color: #64748b; font-size: 11px; font-style: italic;">No work roles extracted.</div>`;
      return;
    }
    pendingReviewedWorkEntries.forEach((entry, i) => {
      const card = document.createElement("div");
      card.className = "entry-card" + (entry._isEditing ? " entry-card-editing" : "");

      if (entry._isEditing) {
        card.innerHTML = `
          <div class="entry-edit-form">
            <div style="font-size: 11px; font-weight: 700; color: #a5b4fc; margin-bottom: 4px;">Edit Work Role</div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Job Title / Role</label>
              <input type="text" class="input-review-role" value="${escapeHtml(entry.jobTitle || entry.role || "")}" placeholder="e.g. Senior Software Engineer">
            </div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Company</label>
              <input type="text" class="input-review-company" value="${escapeHtml(entry.company || "")}" placeholder="e.g. Acme Corp">
            </div>
            <div class="form-group" style="margin-bottom: 7px;">
              <label>Dates / Timeline</label>
              <input type="text" class="input-review-dates" value="${escapeHtml(entry.dates || "")}" placeholder="e.g. Feb 2021 - Dec 2022">
            </div>
            <div style="display: flex; justify-content: flex-end; gap: 6px;">
              <button type="button" class="btn-card-action btn-edit-cancel">Cancel</button>
              <button type="button" class="btn-card-action btn-edit-save" style="background: #4f46e5; color: #fff; border-color: #6366f1; font-weight: 600;">Save</button>
            </div>
          </div>
        `;

        const inputRole = card.querySelector(".input-review-role");
        const inputComp = card.querySelector(".input-review-company");
        const inputDates = card.querySelector(".input-review-dates");

        inputRole.addEventListener("input", (e) => {
          entry.jobTitle = e.target.value;
          entry.role = e.target.value;
        });
        inputComp.addEventListener("input", (e) => {
          entry.company = e.target.value;
        });
        inputDates.addEventListener("input", (e) => {
          entry.dates = e.target.value;
          entry.isCurrent = /present|current|now/i.test(e.target.value);
        });

        card.querySelector(".btn-edit-save").addEventListener("click", () => {
          entry.jobTitle = inputRole.value.trim();
          entry.role = inputRole.value.trim();
          entry.company = inputComp.value.trim();
          entry.dates = inputDates.value.trim();
          entry.isCurrent = /present|current|now/i.test(entry.dates);
          delete entry._isEditing;
          delete entry._isNew;
          delete entry._original;

          if (i === 0) {
            const reviewTitle = document.getElementById("review-currentTitle");
            const reviewComp = document.getElementById("review-currentCompany");
            if (reviewTitle && entry.jobTitle) reviewTitle.value = entry.jobTitle;
            if (reviewComp && entry.company) reviewComp.value = entry.company;
          }

          renderReviewedWorkEntries();
          if (tagWorkEntries) {
            tagWorkEntries.textContent = `${pendingReviewedWorkEntries.length} Detected`;
            tagWorkEntries.className = "review-tag detected";
          }
        });

        card.querySelector(".btn-edit-cancel").addEventListener("click", () => {
          if (entry._isNew) {
            pendingReviewedWorkEntries.splice(i, 1);
          } else if (entry._original) {
            Object.assign(entry, entry._original);
            delete entry._original;
            delete entry._isEditing;
          } else {
            delete entry._isEditing;
          }
          renderReviewedWorkEntries();
          if (tagWorkEntries) {
            tagWorkEntries.textContent = pendingReviewedWorkEntries.length > 0 ? `${pendingReviewedWorkEntries.length} Detected` : "Manual Entry";
            tagWorkEntries.className = `review-tag ${pendingReviewedWorkEntries.length > 0 ? "detected" : "empty"}`;
          }
        });

      } else {
        const title = entry.jobTitle || entry.role || "Job Role";
        const comp = entry.company || "";
        const dates = entry.dates || "";
        card.innerHTML = `
          <div class="entry-card-header">
            <div>
              <div class="entry-card-title">${escapeHtml(title)}</div>
              <div class="entry-card-subtitle">${escapeHtml(comp)}</div>
            </div>
            <div class="entry-card-actions">
              <button type="button" class="btn-card-action btn-card-edit" title="Edit role">✎ Edit</button>
              <button type="button" class="btn-card-action btn-card-delete" title="Remove role">✕</button>
            </div>
          </div>
          ${dates ? `<div class="entry-card-meta">${escapeHtml(dates)}</div>` : ""}
        `;

        card.querySelector(".btn-card-edit").addEventListener("click", () => {
          entry._original = { ...entry };
          entry._isEditing = true;
          renderReviewedWorkEntries();
        });

        card.querySelector(".btn-card-delete").addEventListener("click", () => {
          pendingReviewedWorkEntries.splice(i, 1);
          renderReviewedWorkEntries();
          if (tagWorkEntries) {
            tagWorkEntries.textContent = pendingReviewedWorkEntries.length > 0 ? `${pendingReviewedWorkEntries.length} Detected` : "Manual Entry";
            tagWorkEntries.className = `review-tag ${pendingReviewedWorkEntries.length > 0 ? "detected" : "empty"}`;
          }
        });
      }

      rvoWorkEntriesContainer.appendChild(card);
    });
  }

  function renderReviewedEduEntries() {
    if (!rvoEducationEntriesContainer) return;
    rvoEducationEntriesContainer.innerHTML = "";
    if (pendingReviewedEduEntries.length === 0) {
      rvoEducationEntriesContainer.innerHTML = `<div style="color: #64748b; font-size: 11px; font-style: italic;">No education entries extracted.</div>`;
      return;
    }
    pendingReviewedEduEntries.forEach((entry, i) => {
      const card = document.createElement("div");
      card.className = "entry-card" + (entry._isEditing ? " entry-card-editing" : "");

      if (entry._isEditing) {
        card.innerHTML = `
          <div class="entry-edit-form">
            <div style="font-size: 11px; font-weight: 700; color: #a5b4fc; margin-bottom: 4px;">Edit Degree / Qualification</div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>University / Institution</label>
              <input type="text" class="input-review-inst" value="${escapeHtml(entry.institution || entry.university || "")}" placeholder="e.g. Parul University">
            </div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Degree / Qualification</label>
              <input type="text" class="input-review-degree" value="${escapeHtml(entry.degree || "")}" placeholder="e.g. Bachelor of Technology">
            </div>
            <div class="form-group" style="margin-bottom: 5px;">
              <label>Field of Study / Major</label>
              <input type="text" class="input-review-major" value="${escapeHtml(entry.fieldOfStudy || entry.major || "")}" placeholder="e.g. Computer Science">
            </div>
            <div class="field-grid" style="margin-bottom: 5px;">
              <div class="form-group" style="margin-bottom: 0;">
                <label>Start Year</label>
                <input type="text" class="input-review-start-year" value="${escapeHtml(entry.startYear || entry.startDate || "")}" placeholder="e.g. 2022">
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>Graduation Year</label>
                <input type="text" class="input-review-year" value="${escapeHtml(entry.graduationYear || "")}" placeholder="e.g. 2026">
              </div>
            </div>
            <div class="field-grid" style="margin-bottom: 5px;">
              <div class="form-group" style="margin-bottom: 0;">
                <label>GPA / Percentage</label>
                <input type="text" class="input-review-gpa" value="${escapeHtml(entry.gpa || "")}" placeholder="e.g. 8.52">
              </div>
              <div class="form-group" style="margin-bottom: 0; display: flex; align-items: center; gap: 6px; padding-top: 14px;">
                <input type="checkbox" class="input-review-current" ${entry.isCurrent ? "checked" : ""} style="width: auto;">
                <label style="margin: 0;">Currently pursuing</label>
              </div>
            </div>
            <div style="display: flex; justify-content: flex-end; gap: 6px;">
              <button type="button" class="btn-card-action btn-edit-cancel">Cancel</button>
              <button type="button" class="btn-card-action btn-edit-save" style="background: #4f46e5; color: #fff; border-color: #6366f1; font-weight: 600;">Save</button>
            </div>
          </div>
        `;

        const inputDeg = card.querySelector(".input-review-degree");
        const inputInst = card.querySelector(".input-review-inst");
        const inputMajor = card.querySelector(".input-review-major");
        const inputStartYear = card.querySelector(".input-review-start-year");
        const inputYear = card.querySelector(".input-review-year");
        const inputGpa = card.querySelector(".input-review-gpa");
        const inputCurrent = card.querySelector(".input-review-current");

        inputDeg.addEventListener("input", (e) => {
          entry.degree = e.target.value;
        });
        inputInst.addEventListener("input", (e) => {
          entry.institution = e.target.value;
          entry.university = e.target.value;
        });
        inputMajor.addEventListener("input", (e) => {
          entry.fieldOfStudy = e.target.value;
          entry.major = e.target.value;
        });
        inputStartYear.addEventListener("input", (e) => {
          entry.startYear = e.target.value;
          entry.startDate = e.target.value;
        });
        inputYear.addEventListener("input", (e) => {
          entry.graduationYear = e.target.value;
        });
        inputGpa.addEventListener("input", (e) => {
          entry.gpa = e.target.value;
        });
        inputCurrent.addEventListener("change", (e) => {
          entry.isCurrent = e.target.checked;
        });

        card.querySelector(".btn-edit-save").addEventListener("click", () => {
          entry.degree = inputDeg.value.trim();
          entry.institution = inputInst.value.trim();
          entry.university = inputInst.value.trim();
          entry.fieldOfStudy = inputMajor.value.trim();
          entry.major = inputMajor.value.trim();
          entry.startYear = inputStartYear.value.trim();
          entry.startDate = inputStartYear.value.trim();
          entry.graduationYear = inputYear.value.trim();
          entry.gpa = inputGpa.value.trim();
          entry.isCurrent = Boolean(inputCurrent.checked);
          delete entry._isEditing;
          delete entry._isNew;
          delete entry._original;

          if (i === 0) {
            const reviewDeg = document.getElementById("review-degree");
            const reviewUniv = document.getElementById("review-university");
            const reviewMajor = document.getElementById("review-major");
            const reviewYear = document.getElementById("review-graduationYear");
            if (reviewDeg && entry.degree) reviewDeg.value = entry.degree;
            if (reviewUniv && entry.institution) reviewUniv.value = entry.institution;
            if (reviewMajor && entry.major) reviewMajor.value = entry.major;
            if (reviewYear && entry.graduationYear) reviewYear.value = entry.graduationYear;
          }

          renderReviewedEduEntries();
          if (tagEduEntries) {
            tagEduEntries.textContent = `${pendingReviewedEduEntries.length} Detected`;
            tagEduEntries.className = "review-tag detected";
          }
        });

        card.querySelector(".btn-edit-cancel").addEventListener("click", () => {
          if (entry._isNew) {
            pendingReviewedEduEntries.splice(i, 1);
          } else if (entry._original) {
            Object.assign(entry, entry._original);
            delete entry._original;
            delete entry._isEditing;
          } else {
            delete entry._isEditing;
          }
          renderReviewedEduEntries();
          if (tagEduEntries) {
            tagEduEntries.textContent = pendingReviewedEduEntries.length > 0 ? `${pendingReviewedEduEntries.length} Detected` : "Manual Entry";
            tagEduEntries.className = `review-tag ${pendingReviewedEduEntries.length > 0 ? "detected" : "empty"}`;
          }
        });

      } else {
        const deg = entry.degree || "Degree";
        const inst = entry.institution || entry.university || "";
        const yr = entry.graduationYear || "";
        card.innerHTML = `
          <div class="entry-card-header">
            <div>
              <div class="entry-card-title">${escapeHtml(deg)}</div>
              <div class="entry-card-subtitle">${escapeHtml(inst)}</div>
            </div>
            <div class="entry-card-actions">
              <button type="button" class="btn-card-action btn-card-edit" title="Edit degree">✎ Edit</button>
              <button type="button" class="btn-card-action btn-card-delete" title="Remove entry">✕</button>
            </div>
          </div>
          ${yr ? `<div class="entry-card-meta">Graduated ${escapeHtml(yr)}</div>` : ""}
        `;

        card.querySelector(".btn-card-edit").addEventListener("click", () => {
          entry._original = { ...entry };
          entry._isEditing = true;
          renderReviewedEduEntries();
        });

        card.querySelector(".btn-card-delete").addEventListener("click", () => {
          pendingReviewedEduEntries.splice(i, 1);
          renderReviewedEduEntries();
          if (tagEduEntries) {
            tagEduEntries.textContent = pendingReviewedEduEntries.length > 0 ? `${pendingReviewedEduEntries.length} Detected` : "Manual Entry";
            tagEduEntries.className = `review-tag ${pendingReviewedEduEntries.length > 0 ? "detected" : "empty"}`;
          }
        });
      }

      rvoEducationEntriesContainer.appendChild(card);
    });
  }

  if (btnRvoAddWork) {
    btnRvoAddWork.addEventListener("click", () => {
      pendingReviewedWorkEntries.push({
        jobTitle: "",
        role: "",
        company: "",
        dates: "",
        _isEditing: true,
        _isNew: true,
      });
      renderReviewedWorkEntries();
      if (tagWorkEntries) {
        tagWorkEntries.textContent = `${pendingReviewedWorkEntries.length} Detected`;
        tagWorkEntries.className = "review-tag detected";
      }
    });
  }

  if (btnRvoAddEdu) {
    btnRvoAddEdu.addEventListener("click", () => {
      pendingReviewedEduEntries.push({
        degree: "",
        institution: "",
        university: "",
        graduationYear: "",
        _isEditing: true,
        _isNew: true,
      });
      renderReviewedEduEntries();
      if (tagEduEntries) {
        tagEduEntries.textContent = `${pendingReviewedEduEntries.length} Detected`;
        tagEduEntries.className = "review-tag detected";
      }
    });
  }

  // Custom Resume Upload & Extraction handler
  if (customResumeInput) {
    customResumeInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async (evt) => {
        profile.customResumeBase64 = evt.target.result;
        profile.customResumeName = file.name;
        updateResumeDisplay();
        saveProfileData();

        // Open Review Overlay in loading state
        if (resumeReviewOverlay) {
          resumeReviewOverlay.classList.add("open");
          if (rvoLoading) rvoLoading.style.display = "flex";
          if (rvoError) rvoError.style.display = "none";
          if (rvoForm) rvoForm.style.display = "none";
        }

        try {
          if (!window.ResumeParser) {
            throw new Error("Resume Parser engine is loading or unavailable.");
          }

          const arrayBuffer = await file.arrayBuffer();
          const extractResult = await window.ResumeParser.extractTextFromPdf(arrayBuffer);

          if (!extractResult.success || extractResult.isScannedOrEmpty) {
            if (rvoLoading) rvoLoading.style.display = "none";
            if (rvoError) {
              rvoError.style.display = "flex";
              if (rvoErrorTitle) {
                rvoErrorTitle.textContent = extractResult.isScannedOrEmpty
                  ? "No readable text found"
                  : "Extraction Failed";
              }
              if (rvoErrorDesc) {
                rvoErrorDesc.textContent =
                  extractResult.error ||
                  "This PDF may be a scanned image or document (OCR is not supported yet). Your file was saved as an attachment, but profile fields could not be auto-extracted.";
              }
            }
            return;
          }

          // Parse structured candidate fields
          const parseResult = window.ResumeParser.parseResumeText(extractResult.text);

          // Populate review fields and 3-tier detection badges
          REVIEW_FIELD_KEYS.forEach((key) => {
            const input = document.getElementById(`review-${key}`);
            const tag = document.getElementById(`tag-${key}`);
            const val = parseResult.fields[key] || "";
            if (input) input.value = val;
            if (tag) {
              const status = parseResult.detectionStatus[key];
              if (status === "detected") {
                tag.textContent = "Detected";
                tag.className = "review-tag detected";
              } else if (status === "uncertain") {
                tag.textContent = "Uncertain";
                tag.className = "review-tag uncertain";
              } else {
                tag.textContent = "Manual Entry";
                tag.className = "review-tag empty";
              }
            }
          });

          // Repeated entries
          pendingReviewedWorkEntries = (parseResult.fields.workExperienceEntries || []).map((e) => ({ ...e }));
          pendingReviewedEduEntries = (parseResult.fields.educationEntries || []).map((e) => ({ ...e }));

          renderReviewedWorkEntries();
          renderReviewedEduEntries();

          if (tagWorkEntries) {
            const hasWork = pendingReviewedWorkEntries.length > 0;
            tagWorkEntries.textContent = hasWork ? `${pendingReviewedWorkEntries.length} Detected` : "Manual Entry";
            tagWorkEntries.className = `review-tag ${hasWork ? "detected" : "empty"}`;
          }
          if (tagEduEntries) {
            const hasEdu = pendingReviewedEduEntries.length > 0;
            tagEduEntries.textContent = hasEdu ? `${pendingReviewedEduEntries.length} Detected` : "Manual Entry";
            tagEduEntries.className = `review-tag ${hasEdu ? "detected" : "empty"}`;
          }

          if (rvoDetectionSummary) {
            rvoDetectionSummary.textContent = `Found ${parseResult.detectedCount} field${
              parseResult.detectedCount === 1 ? "" : "s"
            } from your resume.`;
          }

          if (rvoLoading) rvoLoading.style.display = "none";
          if (rvoForm) rvoForm.style.display = "flex";
        } catch (err) {
          console.error("Resume parsing error:", err);
          if (rvoLoading) rvoLoading.style.display = "none";
          if (rvoError) {
            rvoError.style.display = "flex";
            if (rvoErrorTitle) rvoErrorTitle.textContent = "Extraction Failed";
            if (rvoErrorDesc) {
              rvoErrorDesc.textContent =
                err?.message ||
                "Failed to parse resume text. Your file remains saved as an attachment.";
            }
          }
        }
      };
      reader.readAsDataURL(file);
    });
  }

  // Apply to Profile button
  if (btnReviewApply) {
    btnReviewApply.addEventListener("click", () => {
      if (!window.ResumeParser) {
        closeReviewOverlay();
        return;
      }

      // Collect reviewed scalar values
      const reviewedValues = {};
      REVIEW_FIELD_KEYS.forEach((key) => {
        const input = document.getElementById(`review-${key}`);
        if (input) {
          reviewedValues[key] = input.value.trim();
        }
      });

      // Attach reviewed repeated entries
      reviewedValues.workExperienceEntries = pendingReviewedWorkEntries
        .filter((e) => (e.jobTitle || e.role || e.company || e.dates))
        .map((e) => {
          const clone = { ...e };
          delete clone._isEditing;
          delete clone._isNew;
          delete clone._original;
          return clone;
        });
      reviewedValues.educationEntries = pendingReviewedEduEntries
        .filter((e) => (e.degree || e.institution || e.university || e.graduationYear))
        .map((e) => {
          const clone = { ...e };
          delete clone._isEditing;
          delete clone._isNew;
          delete clone._original;
          return clone;
        });

      // Merge cleanly, replacing candidate fields & clearing stale previous candidate data
      profile = window.ResumeParser.mergeReviewedProfile({
        existingProfile: profile,
        reviewedFields: reviewedValues,
        newResumeBase64: profile.customResumeBase64,
        newResumeName: profile.customResumeName,
      });

      // Update DOM inputs across all tabs
      populateFormFromProfile();

      // Persist to storage & notify tabs
      saveProfileData(() => {
        saveStatus.textContent = "Profile updated from resume!";
        saveStatus.style.color = "#10b981";
        setTimeout(() => {
          saveStatus.textContent = "All changes saved locally";
          saveStatus.style.color = "#94a3b8";
        }, 2500);
      });

      closeReviewOverlay();
      switchTab("tab-personal");
    });
  }

  // Reset Resume button
  if (resetResumeBtn) {
    resetResumeBtn.addEventListener("click", () => {
      delete profile.customResumeBase64;
      delete profile.customResumeName;
      profile.resumeFileName = DEFAULT_PROFILE.resumeFileName || "Amba Parmar Resume.pdf";
      updateResumeDisplay();
      saveProfileData();
    });
  }

  // Helper to populate all sidebar form inputs from profile
  function populateFormFromProfile() {
    document.querySelectorAll("[data-bind]").forEach((input) => {
      const key = input.getAttribute("data-bind");
      if (profile[key] !== undefined && profile[key] !== null) {
        input.value = profile[key];
      } else {
        input.value = "";
      }
    });

    if (!profile.customFields) profile.customFields = [];
    renderCustomFields(profile.customFields);
    renderExperienceEntries();
    renderEducationEntries();
    updateEmailDraftBadge();
    updateResumeDisplay();
  }

  // Load Profile from chrome.storage
  chrome.storage.local.get(["userProfile"], (res) => {
    if (res.userProfile) {
      const savedCustoms = res.userProfile.customFields || [];
      const defaultCustoms = DEFAULT_PROFILE.customFields || [];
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
      profile = { ...DEFAULT_PROFILE, ...res.userProfile, customFields: mergedCustoms };
      if (!profile.experienceDetails) {
        profile.experienceDetails = DEFAULT_PROFILE.experienceDetails;
      }
      if (!profile.previousCompany) {
        profile.previousCompany = DEFAULT_PROFILE.previousCompany;
      }
    }

    // Synthesize educationEntries / workExperienceEntries if absent but scalar fields exist
    if (
      (!profile.educationEntries || profile.educationEntries.length === 0) &&
      (profile.university || profile.degree || profile.highestDegree)
    ) {
      profile.educationEntries = [
        {
          institution: profile.university || "",
          university: profile.university || "",
          degree: profile.degree || profile.highestDegree || profile.highestQualification || "",
          fieldOfStudy: profile.major || "",
          major: profile.major || "",
          startYear: profile.educationStartYear || "",
          startDate: profile.educationStartYear || "",
          graduationYear: profile.graduationYear || profile.completionYear || "",
          gpa: profile.educationGpa || "",
          isCurrent: false,
        },
      ];
    }

    populateFormFromProfile();
    attachAutoSave();
  });

  // Add Custom Field row
  addCustomBtn.addEventListener("click", () => {
    if (!profile.customFields) profile.customFields = [];
    profile.customFields.push({ key: "", value: "" });
    renderCustomFields(profile.customFields);
    persistProfileToStorage();
  });

  function persistProfileToStorage() {
    const data = collectFormData();
    chrome.storage.local.set({ userProfile: data }, () => {
      if (chrome.runtime.lastError) {
        console.error("JobPilot persistProfileToStorage error:", chrome.runtime.lastError);
      }
    });
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs && tabs[0] && tabs[0].id) {
        chrome.tabs.sendMessage(tabs[0].id, {
          action: "UPDATE_PROFILE",
          profile: data,
        }).catch(() => {});
      }
    });
  }

  function attachAutoSave() {
    document.querySelectorAll("[data-bind]").forEach((input) => {
      input.removeEventListener("input", persistProfileToStorage);
      input.removeEventListener("change", persistProfileToStorage);
      input.addEventListener("input", persistProfileToStorage);
      input.addEventListener("change", persistProfileToStorage);
    });

    if (emailSubjectEl) {
      emailSubjectEl.addEventListener("input", () => {
        profile.emailDraftIsCustomEdited = true;
        updateEmailDraftBadge();
      });
    }
    if (emailBodyEl) {
      emailBodyEl.addEventListener("input", () => {
        profile.emailDraftIsCustomEdited = true;
        updateEmailDraftBadge();
      });
    }
  }

  attachAutoSave();

  // Collect data from DOM into profile object
  function collectFormData() {
    document.querySelectorAll("[data-bind]").forEach((input) => {
      const key = input.getAttribute("data-bind");
      profile[key] = input.value.trim();
    });

    // Clean up empty custom fields
    if (profile.customFields && Array.isArray(profile.customFields)) {
      profile.customFields = profile.customFields.filter(
        (f) => f && f.key && typeof f.key === "string" && f.key.trim() !== ""
      );
    }

    // Keep scalar fields in sync with entry arrays if present
    if (profile.workExperienceEntries && profile.workExperienceEntries.length > 0) {
      const first = profile.workExperienceEntries[0];
      if (!profile.currentTitle && (first.jobTitle || first.role)) {
        profile.currentTitle = first.jobTitle || first.role || "";
      }
      if (!profile.currentCompany && first.company) {
        profile.currentCompany = first.company;
      }
    }
    if (profile.educationEntries && profile.educationEntries.length > 0) {
      const first = profile.educationEntries[0];
      if (!profile.degree && first.degree) profile.degree = first.degree;
      if (!profile.university && (first.institution || first.university)) {
        profile.university = first.institution || first.university || "";
      }
      if (!profile.major && (first.fieldOfStudy || first.major)) {
        profile.major = first.fieldOfStudy || first.major || "";
      }
      if (!profile.graduationYear && first.graduationYear) {
        profile.graduationYear = first.graduationYear;
      }
      if (!profile.educationGpa && first.gpa) {
        profile.educationGpa = first.gpa;
      }
    }

    return profile;
  }

  // Save to Chrome Storage
  function saveProfileData(callback) {
    const data = collectFormData();
    chrome.storage.local.set({ userProfile: data }, () => {
      if (chrome.runtime.lastError) {
        saveStatus.textContent = "Error saving profile!";
        saveStatus.style.color = "#ef4444";
        console.error("JobPilot saveProfileData error:", chrome.runtime.lastError);
        return;
      }

      saveStatus.textContent = "Saved successfully!";
      saveStatus.style.color = "#10b981";
      setTimeout(() => {
        saveStatus.textContent = "All changes saved locally";
        saveStatus.style.color = "#94a3b8";
      }, 2000);

      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs && tabs[0] && tabs[0].id) {
          chrome.tabs.sendMessage(tabs[0].id, {
            action: "UPDATE_PROFILE",
            profile: data,
          }).catch(() => {});
        }
      });

      if (callback) callback();
    });
  }

  saveBtn.addEventListener("click", () => {
    saveProfileData();
  });

  // One-click Fill Active Page or Gmail Compose
  fillNowBtn.addEventListener("click", async () => {
    saveProfileData(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.id) {
        const handleResponse = (response) => {
          if (chrome.runtime.lastError) {
            // Content script may not be injected yet (e.g. tab opened before extension reload)
            if (chrome.scripting && chrome.scripting.executeScript) {
              chrome.scripting.executeScript(
                {
                  target: { tabId: tab.id, allFrames: true },
                  files: [
                    "data/defaultProfile.js",
                    "dist/matcher.js",
                    "dist/emailFinder.js",
                    "scripts/content.js",
                  ],
                },
                () => {
                  if (chrome.runtime.lastError) {
                    saveStatus.textContent = "Please refresh page first!";
                    saveStatus.style.color = "#ef4444";
                    return;
                  }
                  chrome.tabs.sendMessage(tab.id, { action: "AUTOFILL_NOW" }, (retryRes) => {
                    if (chrome.runtime.lastError) {
                      saveStatus.textContent = "Please refresh page first!";
                      saveStatus.style.color = "#ef4444";
                    } else if (retryRes && retryRes.status === "gmail_filled") {
                      saveStatus.textContent = "Gmail draft autofilled & resume attached!";
                      saveStatus.style.color = "#10b981";
                    } else {
                      saveStatus.textContent = "Filled form cleanly!";
                      saveStatus.style.color = "#10b981";
                    }
                  });
                }
              );
            } else {
              saveStatus.textContent = "Please refresh page first!";
              saveStatus.style.color = "#ef4444";
            }
          } else if (response && response.status === "gmail_filled") {
            saveStatus.textContent = "Gmail draft autofilled & resume attached!";
            saveStatus.style.color = "#10b981";
          } else {
            saveStatus.textContent = "Filled form cleanly!";
            saveStatus.style.color = "#10b981";
          }
        };

        chrome.tabs.sendMessage(tab.id, { action: "AUTOFILL_NOW" }, handleResponse);
      }
    });
  });

  // --- EMAIL FINDER SCAN IN POPUP ---
  function renderPopupEmails(result) {
    if (!finderResultsContainer) return;

    if (!result || !result.emails || result.emails.length === 0) {
      finderResultsContainer.innerHTML = `
        <div style="text-align: center; padding: 24px 12px; color: #94a3b8; font-size: 12px;">
          <div style="font-weight: 600; color: #f1f5f9; margin-bottom: 4px;">No public emails detected</div>
          <div>We scanned this page and checked all linked career/hiring boards (Notion, Lever, etc.) and contact subpages, but found no visible email addresses.</div>
        </div>
      `;
      if (finderStatusText) finderStatusText.textContent = "Scan complete. 0 emails detected.";
      return;
    }

    if (finderStatusText) {
      finderStatusText.textContent = `Found ${result.emails.length} email${result.emails.length > 1 ? "s" : ""} on ${result.domain || "site"}!`;
    }

    finderResultsContainer.innerHTML = "";

    result.emails.forEach((item) => {
      const card = document.createElement("div");
      card.className = "finder-email-card";
      card.innerHTML = `
        <div class="fec-top">
          <div style="display: flex; align-items: center; gap: 6px;">
            <span class="fec-badge ${item.category}">${item.label}</span>
            ${item.isDomainMatch ? '<span style="font-size: 9.5px; background: rgba(16, 185, 129, 0.2); color: #34d399; padding: 1px 5px; border-radius: 4px; font-weight: 700;">✓ OFFICIAL DOMAIN</span>' : ''}
          </div>
          <span class="fec-source" title="${item.sources ? item.sources.join(', ') : ''}">${item.sources ? item.sources[0] : ""}</span>
        </div>
        <div class="fec-email">${item.email}</div>
        <div class="fec-actions">
          <button type="button" class="fec-btn fec-btn-copy" data-email="${item.email}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
            <span>Copy</span>
          </button>
          <a class="fec-btn fec-btn-compose" href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(item.email)}&su=${encodeURIComponent(profile.emailSubject || 'Application for Software Developer')}" target="_blank">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
              <polyline points="22,6 12,13 2,6"></polyline>
            </svg>
            <span>Compose</span>
          </a>
        </div>
      `;

      const copyBtn = card.querySelector(".fec-btn-copy");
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

      finderResultsContainer.appendChild(card);
    });
  }

  async function sendFindEmailsMessage(tab) {
    if (!tab || !tab.url) return { error: "No active tab URL", emails: [] };

    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { action: "SMART_SCAN_WEBSITE", tabUrl: tab.url, tabId: tab.id },
        (response) => {
          if (chrome.runtime.lastError || !response) {
            chrome.tabs.sendMessage(tab.id, { action: "FIND_EMAILS" }, (res2) => {
              if (chrome.runtime.lastError || !res2) {
                resolve({ error: "Could not scan page", emails: [] });
              } else {
                resolve(res2);
              }
            });
          } else {
            resolve(response);
          }
        }
      );
    });
  }

  if (popupScanBtn) {
    popupScanBtn.addEventListener("click", async () => {
      if (finderStatusText) {
        finderStatusText.textContent = "Deep crawling website, apps, hiring boards & subdomains...";
      }
      if (finderResultsContainer) {
        finderResultsContainer.innerHTML = `
          <div style="text-align: center; padding: 24px; color: #94a3b8; font-size: 12px;">
            <div style="display: inline-block; width: 18px; height: 18px; border: 2px solid #6366f1; border-top-color: transparent; border-radius: 50%; animation: spin 0.8s linear infinite; margin-bottom: 8px;"></div>
            <div>Crawling pages, app store listings & subdomains...</div>
          </div>
        `;
      }

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) {
        if (finderStatusText) finderStatusText.textContent = "No active web page found.";
        return;
      }

      if (tab.url && (tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://"))) {
        if (finderStatusText) finderStatusText.textContent = "Cannot scan internal Chrome pages.";
        if (finderResultsContainer) {
          finderResultsContainer.innerHTML = `<div style="text-align: center; padding: 20px; color: #94a3b8; font-size: 12px;">Please open a website (e.g. atlas.kitchen or business.tab.travel) to scan.</div>`;
        }
        return;
      }

      const response = await sendFindEmailsMessage(tab);
      renderPopupEmails(response);
    });
  }
});
