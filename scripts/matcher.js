/**
 * Smart Form Matching Engine
 * Uses heuristic keyword scoring, attribute analysis, parent labels, and regex matching
 * to map any form input to the user's resume data keys without needing AI.
 */

const FIELD_RULES = [
  // 1. Email (Strict)
  {
    key: "email",
    patterns: [/e[-_ ]?mail/i, /user[-_ ]?email/i, /contact[-_ ]?email/i],
    negativePatterns: [/\bphone\b/i, /\bmobile\b/i, /\bcell\b/i],
    attributes: { type: "email" },
    priority: 100
  },

  // 2. Phone (Strict: Avoid matching committee, experience, or ID questions)
  {
    key: "phone",
    patterns: [/\bphone\b/i, /\bmobile\b/i, /\bcell\b/i, /\btel\b/i, /contact[-_ ]?num/i, /whatsapp/i],
    negativePatterns: [
      /country[-_ ]?code/i,
      /dial[-_ ]?code/i,
      /\bext\b/i,
      /committee/i,
      /club/i,
      /\bleadership\b/i,
      /\bteam[-_ ]?lead\b/i,
      /member/i,
      /intern[-_ ]?id/i,
      /\bstudent[-_ ]?id\b/i,
      /\bemployee[-_ ]?id\b/i,
      /\bnational[-_ ]?id\b/i
    ],
    priority: 96
  },

  {
    key: "phoneCountryCode",
    patterns: [/country[-_ ]?code/i, /dial[-_ ]?code/i, /phone[-_ ]?prefix/i],
    priority: 90
  },

  // 3. Date of Birth
  {
    key: "dob",
    patterns: [/date[-_ ]?of[-_ ]?birth/i, /\bdob\b/i, /birth[-_ ]?date/i],
    priority: 90
  },

  // 4. Names (Supports spaces, dashes, underscores)
  {
    key: "firstName",
    patterns: [/first[-_ ]?name/i, /given[-_ ]?name/i, /forename/i, /\bfname\b/i],
    negativePatterns: [/last/i, /full/i, /middle/i, /skills?/i, /experience/i, /salary/i, /company/i],
    priority: 92
  },
  {
    key: "middleName",
    patterns: [/middle[-_ ]?name/i, /\bmname\b/i, /second[-_ ]?name/i],
    negativePatterns: [/first/i, /last/i, /full/i],
    priority: 94
  },
  {
    key: "lastName",
    patterns: [/last[-_ ]?name/i, /surname/i, /family[-_ ]?name/i, /\blname\b/i],
    negativePatterns: [/full/i, /middle/i, /skills?/i, /experience/i, /salary/i, /company/i],
    priority: 92
  },
  {
    key: "fullName",
    patterns: [/full[-_ ]?name/i, /^name$/i, /\byour[-_ ]?name\b/i, /\bapplicant[-_ ]?name\b/i, /\bcandidate[-_ ]?name\b/i, /\bname\b/i],
    negativePatterns: [
      /first/i,
      /last/i,
      /middle/i,
      /company/i,
      /employer/i,
      /school/i,
      /user/i,
      /organization/i,
      /skills?/i,
      /technolog/i,
      /experience/i,
      /salary/i,
      /phone/i,
      /mobile/i,
      /email/i,
      /location/i,
      /qualification/i,
      /date/i,
      /dob/i,
      /degree/i,
      /college/i,
      /university/i
    ],
    priority: 85
  },

  // 5. Links
  {
    key: "linkedin",
    patterns: [/linkedin/i, /linked[-_ ]?in/i],
    priority: 95
  },
  {
    key: "github",
    patterns: [/github/i, /git[-_ ]?repo/i],
    priority: 95
  },
  {
    key: "portfolio",
    patterns: [/portfolio/i, /personal[-_ ]?website/i, /website.*blog.*portfolio/i, /website/i, /web[-_ ]?page/i, /blog/i],
    negativePatterns: [/linkedin/i, /github/i, /twitter/i, /salary/i],
    priority: 96
  },

  // 6. Qualifications & Education
  {
    key: "highestQualification",
    patterns: [/highest[-_ ]?qualification/i, /highest[-_ ]?degree/i, /highest[-_ ]?education/i],
    priority: 92
  },
  {
    key: "highestDegree",
    patterns: [/highest[-_ ]?qualification/i, /highest[-_ ]?degree/i, /highest[-_ ]?education/i],
    priority: 91
  },
  {
    key: "completionYear",
    patterns: [/year[-_ ]?of[-_ ]?completion/i, /completion[-_ ]?year/i, /expected[-_ ]?year/i, /passing[-_ ]?year/i, /graduation[-_ ]?year/i],
    priority: 92
  },
  {
    key: "degree",
    patterns: [/degree/i, /qualification/i, /education[-_ ]?level/i],
    negativePatterns: [/highest/i, /year/i, /completion/i],
    priority: 80
  },
  {
    key: "university",
    patterns: [/university/i, /college/i, /school/i, /institution/i, /alma[-_ ]?mater/i],
    negativePatterns: [/year/i, /degree/i],
    priority: 80
  },

  // 7. Experience & Organisation
  {
    key: "totalExperience",
    patterns: [
      /total[-_ ]?experience/i,
      /overall[-_ ]?experience/i,
      /total[-_ ]?work[-_ ]?experience/i
    ],
    negativePatterns: [/committee/i, /club/i, /lead/i, /student/i],
    priority: 90
  },
  {
    key: "relevantExperience",
    patterns: [
      /relevant[-_ ]?experience/i,
      /experience.*in.*relevant/i,
      /relevant[-_ ]?work[-_ ]?experience/i
    ],
    priority: 89
  },
  {
    key: "experienceMonths",
    patterns: [/additional[-_ ]?months/i, /experience.*months/i, /remaining[-_ ]?months/i],
    priority: 88
  },
  {
    key: "experienceYears",
    patterns: [
      /select[-_ ]?years[-_ ]?of[-_ ]?experience/i,
      /years[-_ ]?of[-_ ]?experience/i,
      /^experience/i
    ],
    negativePatterns: [/committee/i, /club/i, /lead/i, /student/i, /months/i],
    priority: 87
  },
  {
    key: "organisationType",
    patterns: [/type[-_ ]?of[-_ ]?organi[sz]ation/i, /prior[-_ ]?experience.*organi[sz]ation/i],
    priority: 85
  },

  // 8. Specific Screener & Custom Internship Questions
  {
    key: "internshipType",
    patterns: [/full[-_ ]?time.*part[-_ ]?time.*flexi/i, /full[-_ ]?time.*or.*part[-_ ]?time/i],
    priority: 95
  },
  {
    key: "commitmentMonths",
    patterns: [/commitment[-_ ]?in[-_ ]?number[-_ ]?of[-_ ]?months/i, /commitment.*months/i],
    priority: 95
  },
  {
    key: "unpaidStipendWilling",
    patterns: [/without[-_ ]?stipend/i, /stipend.*initial/i],
    priority: 95
  },
  {
    key: "hasOwnDevice",
    patterns: [/own[-_ ]?device/i, /laptop.*desktop.*stable[-_ ]?internet/i],
    priority: 95
  },
  {
    key: "startDate",
    patterns: [/when[-_ ]?can[-_ ]?you[-_ ]?start/i, /earliest[-_ ]?start[-_ ]?date/i],
    priority: 95
  },
  {
    key: "entrepreneurshipInterest",
    patterns: [/interest[-_ ]?in[-_ ]?entrepreneurship/i, /entrepreneurship.*career/i],
    priority: 95
  },
  {
    key: "globalProfessionalInterest",
    patterns: [/interest[-_ ]?in[-_ ]?becoming[-_ ]?a[-_ ]?global[-_ ]?professional/i, /global[-_ ]?professional/i],
    priority: 95
  },

  // 9. Location & Company Details
  {
    key: "currentCompany",
    patterns: [
      /current[-_ ]?company/i,
      /current[-_ ]?employer/i,
      /previous[-_ ]?company/i,
      /previous[-_ ]?employer/i,
      /past[-_ ]?company/i,
      /last[-_ ]?company/i,
      /recent[-_ ]?company/i,
      /present[-_ ]?company/i,
      /employer[-_ ]?name/i,
      /company[-_ ]?name/i,
      /^company$/i
    ],
    negativePatterns: [/title/i, /role/i, /skills/i, /experience.*detail/i],
    priority: 88
  },
  {
    key: "experienceDetails",
    patterns: [
      /experience[-_ ]?details/i,
      /about[-_ ]?(your[-_ ]?)?work[-_ ]?experience/i,
      /describe[-_ ]?(your[-_ ]?)?work[-_ ]?experience/i,
      /work[-_ ]?experience[-_ ]?details/i,
      /roles?[-_ ]?(and|&)?[-_ ]?responsibilit/i,
      /project[-_ ]?details/i,
      /responsibilities/i
    ],
    negativePatterns: [
      /years/i,
      /total/i,
      /company/i,
      /employer/i,
      /salary/i,
      /type/i,
      /location/i,
      /city/i,
      /title/i,
      /designation/i,
      /date/i,
      /joining/i,
      /relieving/i,
      /start/i,
      /end/i,
      /do[-_ ]?you[-_ ]?have[-_ ]?prior/i,
      /prior[-_ ]?work[-_ ]?experience/i
    ],
    priority: 93
  },
  {
    key: "currentLocation",
    patterns: [/current[-_ ]?location/i, /present[-_ ]?location/i, /candidate[-_ ]?location/i, /\blocation\b/i, /where[-_ ]?are[-_ ]?you[-_ ]?located/i],
    negativePatterns: [/^city$/i, /^country$/i, /^state$/i],
    priority: 89
  },
  {
    key: "city",
    patterns: [/\bcity\b/i, /current[-_ ]?city/i, /location[-_ ]?city/i, /town/i],
    negativePatterns: [/country/i, /state/i, /location/i],
    priority: 80
  },
  {
    key: "currentAddress",
    patterns: [/\baddress\b/i, /street/i, /residence/i],
    negativePatterns: [/email/i, /url/i, /current[-_ ]?location/i],
    priority: 75
  },
  {
    key: "state",
    patterns: [/\bstate\b/i, /province/i, /region/i],
    priority: 80
  },
  {
    key: "country",
    patterns: [/\bcountry\b/i, /\bnation\b/i, /\bnationality\b/i],
    negativePatterns: [/authoriz/i, /eligible/i, /sponsor/i, /visa/i, /right[-_ ]?to/i],
    priority: 80
  },
  {
    key: "currentTitle",
    patterns: [/current[-_ ]?title/i, /job[-_ ]?title/i, /designation/i, /role/i, /position/i],
    negativePatterns: [/company/i, /organisation/i],
    priority: 75
  },
  {
    key: "skills",
    patterns: [/\bskills?\b/i, /technologies/i, /tech[-_ ]?stack/i, /competencies/i, /key[-_ ]?skills/i],
    negativePatterns: [/first[-_ ]?name/i, /last[-_ ]?name/i],
    priority: 95
  },
  {
    key: "authorizedToWork",
    patterns: [
      /authorized/i,
      /legally[-_ ]?eligible/i,
      /work[-_ ]?auth/i,
      /auth[-_ ]?work/i,
      /\bauth.*work\b/i,
      /\bwork.*auth\b/i,
      /legally[-_ ]?authorized/i,
      /authorized[-_ ]?to[-_ ]?work/i,
      /authorization/i,
      /right[-_ ]?to[-_ ]?work/i
    ],
    negativePatterns: [/sponsor/i, /visa/i],
    priority: 85
  },
  {
    key: "requireSponsorship",
    patterns: [/sponsorship/i, /\bvisa\b/i, /require[-_ ]?sponsor/i],
    priority: 85
  },
  {
    key: "noticePeriod",
    patterns: [/notice[-_ ]?period/i],
    negativePatterns: [/months/i],
    priority: 75
  },
  {
    key: "availabilityToStart",
    patterns: [/availability[-_ ]?to[-_ ]?start/i, /when[-_ ]?can[-_ ]?you[-_ ]?start/i, /earliest[-_ ]?start[-_ ]?date/i],
    priority: 88
  },
  {
    key: "currentCtc",
    patterns: [
      /current[-_ ]?ctc/i,
      /current[-_ ]?annual[-_ ]?ctc/i,
      /present[-_ ]?ctc/i,
      /ctc.*current/i,
      /current.*package/i
    ],
    negativePatterns: [/expected/i, /desired/i],
    priority: 91
  },
  {
    key: "expectedCtc",
    patterns: [
      /expected[-_ ]?ctc/i,
      /expected[-_ ]?annual[-_ ]?ctc/i,
      /desired[-_ ]?ctc/i,
      /target[-_ ]?ctc/i,
      /ctc.*expected/i,
      /expected.*package/i
    ],
    negativePatterns: [/current/i, /previous/i, /last[-_ ]?drawn/i],
    priority: 91
  },
  {
    key: "salaryCurrency",
    patterns: [
      /salary[-_ ]?currency/i,
      /ctc[-_ ]?currency/i,
      /preferred[-_ ]?currency/i,
      /\bcurrency\b/i
    ],
    priority: 85
  },
  {
    key: "salaryPeriod",
    patterns: [
      /salary[-_ ]?period/i,
      /pay[-_ ]?frequency/i,
      /salary[-_ ]?frequency/i,
      /payment[-_ ]?period/i,
      /pay[-_ ]?period/i
    ],
    priority: 85
  },
  {
    key: "currentSalary",
    patterns: [
      /current.*salary/i,
      /current.*compensation/i,
      /last[-_ ]?drawn.*salary/i,
      /last[-_ ]?drawn.*monthly/i,
      /monthly.*in[-_ ]?hand.*salary/i,
      /in[-_ ]?hand.*salary/i,
      /previous[-_ ]?salary/i,
      /present[-_ ]?salary/i
    ],
    negativePatterns: [/expected/i, /desired/i, /usd/i],
    priority: 89
  },
  {
    key: "expectedSalary",
    patterns: [
      /expected.*salary/i,
      /expected.*compensation/i,
      /desired.*salary/i,
      /salary[-_ ]?expectation/i
    ],
    negativePatterns: [/current/i, /previous/i, /last[-_ ]?drawn/i, /usd/i],
    priority: 89
  },
  {
    key: "currentSalaryUSD",
    patterns: [/current.*salary.*usd/i, /current.*compensation.*usd/i, /current.*monthly.*usd/i],
    priority: 95
  },
  {
    key: "expectedSalaryUSD",
    patterns: [/expected.*salary.*usd/i, /expected.*compensation.*usd/i, /expected.*monthly.*usd/i],
    priority: 95
  },
  {
    key: "desiredSalary",
    patterns: [/desired[-_ ]?salary/i, /salary.*local[-_ ]?currency/i],
    negativePatterns: [/referred/i, /referr/i, /website/i, /portfolio/i, /blog/i],
    priority: 82
  },

  // 10. Documents / Resume / Cover Letter
  {
    key: "resume",
    patterns: [/\bresume\b/i, /\bcv\b/i, /curriculum[-_ ]?vitae/i, /upload[-_ ]?resume/i, /attach[-_ ]?resume/i],
    priority: 95
  },
  {
    key: "referredBy",
    patterns: [/referred[-_ ]?by/i, /who[-_ ]?referred[-_ ]?you/i, /referral/i],
    priority: 80
  },
  {
    key: "gender",
    patterns: [/gender/i, /sex\b/i],
    priority: 80
  },
  {
    key: "race",
    patterns: [/race/i, /ethnicity/i],
    priority: 80
  },
  {
    key: "veteranStatus",
    patterns: [/veteran/i, /military/i],
    priority: 80
  },
  {
    key: "disabilityStatus",
    patterns: [/disability/i, /handicap/i],
    priority: 80
  },

  // 11. Short Answer Screener Questions
  {
    key: "whyThisCompany",
    patterns: [/why[-_ ]?do[-_ ]?you[-_ ]?want[-_ ]?to[-_ ]?work[-_ ]?(here|for[-_ ]?us|at)/i, /why[-_ ]?join[-_ ]?us/i, /why[-_ ]?this[-_ ]?company/i, /what[-_ ]?interests[-_ ]?you/i],
    priority: 94
  },
  {
    key: "strengths",
    patterns: [/greatest[-_ ]?strength/i, /your[-_ ]?strengths/i, /what[-_ ]?are[-_ ]?your[-_ ]?strengths/i],
    priority: 92
  },
  {
    key: "reasonForLeaving",
    patterns: [
      /reason[-_ ]?for[-_ ]?leaving/i,
      /why[-_ ]?(?:did|do)?[-_ ]?(?:you)?[-_ ]?(?:want[-_ ]?to)?[-_ ]?leave/i,
      /why[-_ ]?(?:are[-_ ]?you|were[-_ ]?you)?[-_ ]?leaving/i,
      /why[-_ ]?looking[-_ ]?(?:to[-_ ]?leave|for[-_ ]?new|to[-_ ]?change)?/i,
      /reason[-_ ]?for[-_ ]?(?:job[-_ ]?)?change/i
    ],
    negativePatterns: [/why[-_ ]?this[-_ ]?company/i, /why[-_ ]?work[-_ ]?here/i, /why[-_ ]?join/i],
    priority: 93
  },
  {
    key: "coverLetter",
    patterns: [/cover[-_ ]?letter/i, /message[-_ ]?to[-_ ]?hiring/i, /why[-_ ]?should[-_ ]?we[-_ ]?hire[-_ ]?you/i, /additional[-_ ]?note/i, /pitch/i],
    priority: 85
  },
  {
    key: "summary",
    patterns: [/summary/i, /about[-_ ]?you/i, /bio/i, /profile[-_ ]?summary/i],
    negativePatterns: [/cover[-_ ]?letter/i, /leaving/i],
    priority: 80
  }
];

class FormMatcher {
  /**
   * Universal Context Extraction
   * Extracts labels and field context across standard HTML, Gem, Greenhouse, Lever, Ashby, Workable, etc.
   */
  static getElementContext(el) {
    const parts = [];

    // 1. Native HTML labels (input.labels)
    if (el.labels && el.labels.length > 0) {
      for (const l of el.labels) {
        if (l && l.innerText) parts.push(l.innerText.trim());
      }
    }

    // 2. Element Attributes
    if (el.id) parts.push(el.id);
    if (el.name) parts.push(el.name);
    if (el.placeholder) parts.push(el.placeholder);
    if (el.getAttribute("aria-label")) parts.push(el.getAttribute("aria-label"));

    if (el.getAttribute("aria-labelledby")) {
      const ids = el.getAttribute("aria-labelledby").split(/\s+/);
      for (const id of ids) {
        const labeledEl = document.getElementById(id);
        if (labeledEl && labeledEl.innerText) parts.push(labeledEl.innerText.trim());
      }
    }

    if (el.getAttribute("data-automation-id")) parts.push(el.getAttribute("data-automation-id"));
    if (el.getAttribute("data-testid")) parts.push(el.getAttribute("data-testid"));
    if (el.autocomplete) parts.push(el.autocomplete);

    // 3. Associated <label for="id">
    if (el.id) {
      try {
        const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (label && label.innerText) parts.push(label.innerText.trim());
      } catch (e) {}
    }

    // 4. Closest parent <label>
    const parentLabel = el.closest("label");
    if (parentLabel && parentLabel.innerText) {
      parts.push(parentLabel.innerText.trim());
    }

    // 5. Direct preceding sibling elements
    let prev = el.previousElementSibling;
    while (prev) {
      const text = (prev.innerText || prev.textContent || "").trim();
      if (text && text.length < 150) {
        parts.push(text);
        break;
      }
      prev = prev.previousElementSibling;
    }

    // 6. Parent container hierarchy (traverses up to 5 levels for modern React wrappers like Gem/Ashby)
    let current = el.parentElement;
    let depth = 0;

    while (current && current !== document.body && depth < 5) {
      depth++;

      // If current container contains multiple inputs (like a whole <form> or multi-field row),
      // DO NOT search inside it for generic labels, because it will return unrelated labels from other fields!
      const inputsInContainer = current.querySelectorAll("input, select, textarea");
      const isChoice = el.type === "radio" || el.type === "checkbox";
      const otherInputs = Array.from(inputsInContainer).filter((inp) => {
        if (inp === el) return false;
        // Grouped choices (radios/checkboxes) sharing the same name belong to the same question/field
        if (isChoice && inp.type === el.type) {
          if (el.name && inp.name === el.name) return false;
          if (!el.name && !inp.name) return false;
        }
        return true;
      });
      if (otherInputs.length > 0) {
        break;
      }

      // Check preceding siblings of current wrapper (e.g. HrisFormInputLabel above InputGroup)
      let parentPrev = current.previousElementSibling;
      while (parentPrev) {
        if (parentPrev.querySelector && parentPrev.querySelector("input, select, textarea")) {
          break;
        }
        const text = (parentPrev.innerText || parentPrev.textContent || "").trim();
        if (text && text.length < 150) {
          parts.push(text);
          break;
        }
        parentPrev = parentPrev.previousElementSibling;
      }

      // Check for any label, title, or heading inside current dedicated field wrapper
      const headingEl = current.querySelector(
        "label, legend, h1, h2, h3, h4, h5, h6, [class*='label'], [class*='title'], [class*='heading'], [class*='question'], [class*='prompt'], [data-qa]"
      );
      if (headingEl && headingEl !== el && !headingEl.contains(el)) {
        const hText = (headingEl.innerText || headingEl.textContent || "").trim();
        if (hText && hText.length < 150) {
          parts.push(hText);
        }
      }

      // If this container is a dedicated field block (only 1 or 2 inputs inside it),
      // its text content (excluding current value) is almost always the question label!
      const isChoiceLabel = isChoice && (current.tagName === "LABEL" || current.tagName === "label");
      const isChoiceWrapper =
        isChoice &&
        ((current.matches &&
          current.matches(
            "[class*='radio'], [class*='choice'], [class*='option'], [role='radiogroup']"
          )) ||
          (current.classList && current.classList.contains("radio-group")));

      const containerText = (current.innerText || current.textContent || "")
        .replace(el.value || "", "")
        .replace(el.placeholder || "", "")
        .trim();
      if (!isChoiceLabel && containerText && containerText.length > 1 && containerText.length < 120) {
        parts.push(containerText);
        if (!isChoiceWrapper) {
          break; // Stop at first dedicated question wrapper
        }
      }

      current = current.parentElement;
    }

    // Strip asterisk marks (✱, *), extra punctuation, and normalize text
    return parts
      .join(" ")
      .replace(/[✱*•:?]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  /**
   * Match element to profile value
   */
  static matchElement(el, profile) {
    const context = this.getElementContext(el);

    // 1. Check custom fields first (User defined exact questions / keywords)
    if (profile.customFields && Array.isArray(profile.customFields)) {
      for (const custom of profile.customFields) {
        if (!custom.key || !custom.value) continue;
        const normalizedKey = custom.key.trim().toLowerCase();
        if (context.includes(normalizedKey)) {
          return { key: custom.key, value: custom.value, isCustom: true };
        }
      }
    }

    // 2. Check predefined rules sorted by priority
    const sortedRules = [...FIELD_RULES].sort((a, b) => (b.priority || 0) - (a.priority || 0));

    for (const rule of sortedRules) {
      // Negative check
      if (rule.negativePatterns) {
        const hasNegative = rule.negativePatterns.some((neg) => neg.test(context));
        if (hasNegative) continue;
      }

      // Positive check
      const isMatch = rule.patterns.some((pattern) => pattern.test(context));
      if (isMatch) {
        if (rule.key === "middleName") {
          return { key: rule.key, value: profile.middleName || "", rule };
        }
        let value = profile[rule.key];
        if (value === undefined || value === null || value === "") {
          if (rule.key === "currentCtc") value = profile.currentSalary;
          else if (rule.key === "currentSalary") value = profile.currentCtc;
          else if (rule.key === "expectedCtc") value = profile.expectedSalary;
          else if (rule.key === "expectedSalary") value = profile.expectedCtc;
          else if (rule.key === "highestQualification") value = profile.highestDegree;
          else if (rule.key === "highestDegree") value = profile.highestQualification;
          else if (rule.key === "totalExperience") value = profile.experienceYears;
          else if (rule.key === "experienceYears") value = profile.totalExperience;
        }
        if (value !== undefined && value !== null && value !== "") {
          return { key: rule.key, value, rule };
        }
      }
    }

    return null;
  }
}

if (typeof window !== "undefined") {
  window.FormMatcher = FormMatcher;
  window.FIELD_RULES = FIELD_RULES;
}
