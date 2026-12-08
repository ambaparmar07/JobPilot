/**
 * LinkedIn Referral Assistant
 * Detects LinkedIn profiles, search results, and chat threads.
 * Extracts: Recipient Name, Company, Job Title, and visible profile headline.
 * Generates an authentic, personalized referral request referencing Kaval's strengths.
 * Injects the message into LinkedIn's message compose box (contenteditable).
 * User reviews and clicks Send manually.
 */

(function () {
  if (window.__linkedinReferralInjected) return;
  window.__linkedinReferralInjected = true;

  let currentProfile = typeof DEFAULT_PROFILE !== "undefined" ? { ...DEFAULT_PROFILE } : {};

  // Load latest profile from storage
  function loadProfile(cb) {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["userProfile"], (res) => {
        if (res.userProfile) {
          currentProfile = { ...currentProfile, ...res.userProfile };
        }
        if (cb) cb(currentProfile);
      });
    } else if (cb) {
      cb(currentProfile);
    }
  }

  /**
   * Check if a profile indicates freelancing, independent consulting, or contracting
   */
  function isFreelanceProfile(person) {
    const text = `${person.headline || ""} ${person.name || ""} ${person.company || ""}`.toLowerCase();
    return /\b(freelanc(e|er|ing)?|contractor|consultant|self-employed|independent\s+(designer|developer|creator|consultant|contractor))\b/i.test(text);
  }

  /**
   * Clean recipient full name (strip out badge text like '· 1st', '(He/Him)', '✕')
   */
  function cleanName(raw) {
    if (!raw) return "";
    return raw
      .replace(/\s*[·•]\s*(1st|2nd|3rd|\d\+?th|\d\+?).*/i, "")
      .replace(/\s*\((he\/him|she\/her|they\/them)[^)]*\)/i, "")
      .replace(/[✕×\u00d7]/g, "")
      .replace(/\n+/g, " ")
      .trim();
  }

  /**
   * Detect recipient's professional domain from their headline
   */
  function getRecipientDomain(headline) {
    if (!headline) return "";
    const h = headline.toLowerCase();
    if (/ui[\/\s]?ux|product design|visual design|graphic design|web design|figma/i.test(h)) {
      return "UI/UX design";
    }
    if (/frontend|front-end|react\b|web dev/i.test(h)) {
      return "frontend development";
    }
    if (/backend|back-end|node|python|golang|java\b|api/i.test(h)) {
      return "backend engineering";
    }
    if (/mobile|android|ios|flutter|react native/i.test(h)) {
      return "mobile app development";
    }
    if (/full[\s-]?stack|software engineer|software developer|sde/i.test(h)) {
      return "software engineering";
    }
    if (/data scientist|data analyst|machine learning|ai engineer|\bml\b|\bai\b/i.test(h)) {
      return "AI & data";
    }
    if (/product manager|product lead|head of product/i.test(h)) {
      return "product management";
    }
    if (/qa|quality assurance|automation engineer|test engineer/i.test(h)) {
      return "QA & testing";
    }
    if (/devops|cloud|infrastructure|sre/i.test(h)) {
      return "cloud & DevOps";
    }
    return "";
  }

  /**
   * Craft a concise, warm, and polite referral note (under 390 chars, mobile-friendly)
   */
  function buildReferralMessage(person, profile) {
    const firstName = person.firstName || (person.name ? person.name.split(" ")[0] : "there");
    const company = person.company || "";
    const headline = person.headline || "";
    const domain = getRecipientDomain(headline);
    
    // Always full https:// link so LinkedIn renders it as an active clickable link
    let portfolioUrl = profile.portfolio || "https://kaval-rathod.vercel.app";
    if (!portfolioUrl.startsWith("http")) {
      portfolioUrl = "https://" + portfolioUrl;
    }

    let roleOrCompanyPart = "";
    if (company) {
      roleOrCompanyPart = `your work at ${company}`;
    } else if (domain) {
      roleOrCompanyPart = `your work in ${domain}`;
    } else {
      roleOrCompanyPart = "your work and background";
    }

    const teamPart = company ? `your team at ${company}` : "your team";

    return `Hey ${firstName}, hope you're having a great week!

I came across your profile and really admire ${roleOrCompanyPart}.

I'm a React Native & Full-Stack dev (mobile, web & AI). I'm currently exploring new opportunities and noticed the great work ${teamPart} is doing.

If you're open to it, could you let me know if your team is hiring or if you'd be open to referring me? No pressure at all!

Portfolio: ${portfolioUrl}

Thanks so much!`;
  }

  /**
   * Craft a crisp, personalized freelance collaboration note (under 350 chars)
   */
  function buildCollabMessage(person, profile) {
    const firstName = person.firstName || (person.name ? person.name.split(" ")[0] : "there");
    const headline = person.headline || "";

    let portfolioUrl = profile.portfolio || "https://kaval-rathod.vercel.app";
    if (!portfolioUrl.startsWith("http")) {
      portfolioUrl = "https://" + portfolioUrl;
    }

    const isDesign = /ui[\/\s]?ux|product design|visual design|graphic design|web design|figma/i.test(headline);
    const isDev = /frontend|front-end|full[\s-]?stack|backend|back-end|react|developer|engineer|software|mobile|python/i.test(headline);

    if (isDesign) {
      return `Hey ${firstName}, hope you're having a great week!

Loved seeing your freelance UI/UX work! I'm a React Native & Full-Stack developer building mobile and web apps.

If you ever need a developer to bring your designs to life for client projects, I'd love to collaborate. Happy to pass design projects your way too!

Portfolio: ${portfolioUrl}

Would love to stay connected!`;
    }

    if (isDev) {
      return `Hey ${firstName}, hope you're having a great week!

Noticed your freelance engineering work! I'm a React Native & Full-Stack dev building mobile, web & AI apps.

If you ever have overflow client work or want to team up on builds, I'd love to collaborate. Happy to share opportunities your way too!

Portfolio: ${portfolioUrl}

Looking forward to connecting!`;
    }

    // Default freelance collaboration
    return `Hey ${firstName}, hope you're having a great week!

Noticed you're doing freelance work! I'm a React Native & Full-Stack dev (mobile, web & AI apps).

If you ever need dev support for client projects or want to collaborate, I'd love to team up. Happy to pass opportunities your way too!

Portfolio: ${portfolioUrl}

Looking forward to connecting!`;
  }

  /**
   * Set text into LinkedIn's contenteditable message compose box
   */
  function insertMessageIntoLinkedInChat(messageText, toastMsg) {
    // LinkedIn message editor selectors
    const editor = document.querySelector(
      '.msg-form__contenteditable[contenteditable="true"], .msg-form__message-texteditor [contenteditable="true"], div[role="textbox"][aria-label*="message"], [data-artdeco-is-focused="true"]'
    );

    if (!editor) {
      // Fallback: look for textarea in connect note dialog
      const connectTextarea = document.querySelector('textarea[name="message"], textarea#custom-message');
      if (connectTextarea) {
        connectTextarea.value = messageText;
        connectTextarea.dispatchEvent(new Event("input", { bubbles: true }));
        connectTextarea.dispatchEvent(new Event("change", { bubbles: true }));
        showToast(toastMsg || "Referral note inserted! Review and send.");
        return true;
      }
      showToast("Please open a LinkedIn chat window or click Message first!");
      return false;
    }

    editor.focus();
    // Clear placeholder paragraph if present
    editor.innerHTML = "";

    // Convert newlines to paragraphs for LinkedIn rich text
    const paragraphs = messageText.split("\n\n");
    paragraphs.forEach((pText) => {
      const p = document.createElement("p");
      p.innerText = pText;
      editor.appendChild(p);
    });

    // Trigger input events so LinkedIn's send button activates
    editor.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true }));
    editor.dispatchEvent(new Event("change", { bubbles: true }));

    showToast(toastMsg || "Message drafted in chat! Review and click Send.");
    return true;
  }

  /**
   * Extract data from active profile page
   */
  function getProfilePageDetails() {
    const nameEl = document.querySelector("h1.text-heading-xlarge, .pv-top-card--list h1, .pv-text-details__left-panel h1");
    const headlineEl = document.querySelector(".text-body-medium.break-words, .pv-top-card--list-bullet, .pv-text-details__left-panel .text-body-medium");
    const currentCompanyEl = document.querySelector('button[aria-label*="Current company"], .pv-text-details__right-panel li, .experience-item');

    const rawName = nameEl ? nameEl.innerText.trim() : "";
    const name = cleanName(rawName);
    const headline = headlineEl ? headlineEl.innerText.trim() : "";
    let company = "";

    if (currentCompanyEl) {
      company = currentCompanyEl.innerText.trim();
    } else if (headline.includes(" at ")) {
      company = headline.split(" at ")[1].split("|")[0].split("•")[0].trim();
    } else if (headline.includes(" @ ")) {
      company = headline.split(" @ ")[1].split("|")[0].split("•")[0].trim();
    }

    return {
      name,
      firstName: name ? name.split(" ")[0] : "",
      company,
      headline
    };
  }

  /**
   * Extract data from a search result card
   */
  function getSearchCardDetails(card) {
    const nameEl = card.querySelector(".entity-result__title-text a, .app-aware-link span[aria-hidden='true']");
    const headlineEl = card.querySelector(".entity-result__primary-subtitle, .entity-result__summary");

    const rawName = nameEl ? nameEl.innerText.trim() : "";
    const name = cleanName(rawName);
    const headline = headlineEl ? headlineEl.innerText.trim() : "";
    let company = "";

    if (headline.includes(" at ")) {
      company = headline.split(" at ")[1].split("|")[0].split("•")[0].trim();
    } else if (headline.includes(" @ ")) {
      company = headline.split(" @ ")[1].split("|")[0].split("•")[0].trim();
    }

    return {
      name,
      firstName: name ? name.split(" ")[0] : "",
      company,
      headline
    };
  }

  /**
   * Toast notification on LinkedIn
   */
  function showToast(msg) {
    let toast = document.getElementById("linkedin-referral-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "linkedin-referral-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => {
      toast.classList.remove("show");
    }, 3500);
  }

  /**
   * Injects "Collab" and "Referral" buttons into search result cards
   */
  function injectSearchButtons() {
    const cards = document.querySelectorAll(".entity-result__item, .reusable-search__result-container");
    cards.forEach((card) => {
      if (card.querySelector(".linkedin-search-actions-group")) return;

      const actionsContainer = card.querySelector(".entity-result__actions, .reusable-search-filters-buttons");
      if (!actionsContainer) return;

      const person = getSearchCardDetails(card);
      const isFreelancer = isFreelanceProfile(person);

      const group = document.createElement("div");
      group.className = "linkedin-search-actions-group";

      if (isFreelancer) {
        // Collab button for Freelancers
        const collabBtn = document.createElement("button");
        collabBtn.type = "button";
        collabBtn.className = "linkedin-collab-btn is-recommended";
        collabBtn.title = "Draft freelance collaboration message";
        collabBtn.innerHTML = `
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
            <circle cx="9" cy="7" r="4"></circle>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
          </svg>
          <span>Collab</span>
        `;
        collabBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const p = getSearchCardDetails(card);
          const msgBtn = card.querySelector('button[aria-label*="Message"], button[aria-label*="message"], a[href*="/messaging/thread/"]');
          if (msgBtn) msgBtn.click();
          loadProfile((profile) => {
            const draft = buildCollabMessage(p, profile);
            setTimeout(() => {
              insertMessageIntoLinkedInChat(draft, "Freelance collaboration message drafted! Review and click Send.");
            }, 450);
          });
        });
        group.appendChild(collabBtn);
      }

      // Referral button
      const refBtn = document.createElement("button");
      refBtn.type = "button";
      refBtn.className = "linkedin-referral-btn";
      refBtn.title = "Draft polite referral request";
      refBtn.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
          <circle cx="9" cy="7" r="4"></circle>
          <polyline points="16 11 18 13 22 9"></polyline>
        </svg>
        <span>Referral</span>
      `;
      refBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const p = getSearchCardDetails(card);
        const msgBtn = card.querySelector('button[aria-label*="Message"], button[aria-label*="message"], a[href*="/messaging/thread/"]');
        if (msgBtn) msgBtn.click();
        loadProfile((profile) => {
          const draft = buildReferralMessage(p, profile);
          setTimeout(() => {
            insertMessageIntoLinkedInChat(draft, "Warm referral message drafted! Review and click Send.");
          }, 450);
        });
      });
      group.appendChild(refBtn);

      actionsContainer.appendChild(group);
    });
  }

  /**
   * Embed sleek "Draft Referral" and "Draft Collab" buttons inside LinkedIn message footer toolbar
   * beside the send button (zero overlap, 100% duplicate safe)
   */
  function injectChatToolbarButton() {
    const footers = document.querySelectorAll(".msg-form__footer");

    footers.forEach((footer) => {
      const parentForm = footer.closest(".msg-form") || footer;
      if (parentForm.querySelector(".linkedin-chat-actions-group")) return;

      const person = getActiveChatOrProfileDetails(footer);
      const isFreelancer = isFreelanceProfile(person);

      const group = document.createElement("div");
      group.className = "linkedin-chat-actions-group";

      // 1. Draft Referral button
      const referralBtn = document.createElement("button");
      referralBtn.type = "button";
      referralBtn.className = "linkedin-chat-referral-btn";
      referralBtn.title = "Draft a warm, polite referral request";
      referralBtn.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
          <circle cx="9" cy="7" r="4"></circle>
          <polyline points="16 11 18 13 22 9"></polyline>
        </svg>
        <span>Draft Referral</span>
      `;

      referralBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const currentPerson = getActiveChatOrProfileDetails(footer);
        loadProfile((profile) => {
          const draft = buildReferralMessage(currentPerson, profile);
          insertMessageIntoLinkedInChat(draft, "Warm referral message drafted! Review and click Send.");
        });
      });

      // 2. Draft Collab button
      const collabBtn = document.createElement("button");
      collabBtn.type = "button";
      collabBtn.className = "linkedin-chat-collab-btn" + (isFreelancer ? " is-recommended" : "");
      collabBtn.title = isFreelancer 
        ? "Draft freelance collaboration message (Recommended for this profile!)" 
        : "Draft personalized freelance collaboration message";
      collabBtn.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
          <circle cx="9" cy="7" r="4"></circle>
          <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
          <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
        </svg>
        <span>Draft Collab</span>
        ${isFreelancer ? '<span class="collab-badge">Freelancer</span>' : ""}
      `;

      collabBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const currentPerson = getActiveChatOrProfileDetails(footer);
        loadProfile((profile) => {
          const draft = buildCollabMessage(currentPerson, profile);
          insertMessageIntoLinkedInChat(draft, "Freelance collaboration message drafted! Review and click Send.");
        });
      });

      // Dynamically re-verify on hover (e.g. if conversation switched in SPA)
      group.addEventListener("mouseenter", () => {
        const p = getActiveChatOrProfileDetails(footer);
        const free = isFreelanceProfile(p);
        if (free) {
          collabBtn.classList.add("is-recommended");
          if (!collabBtn.querySelector(".collab-badge")) {
            const badge = document.createElement("span");
            badge.className = "collab-badge";
            badge.textContent = "Freelancer";
            collabBtn.appendChild(badge);
          }
        } else {
          collabBtn.classList.remove("is-recommended");
          const b = collabBtn.querySelector(".collab-badge");
          if (b) b.remove();
        }
      });

      // If freelancer, show Collab first so it's most prominent!
      if (isFreelancer) {
        group.appendChild(collabBtn);
        group.appendChild(referralBtn);
      } else {
        group.appendChild(referralBtn);
        group.appendChild(collabBtn);
      }

      // Insert directly before the Send button
      const sendBtn = footer.querySelector(".msg-form__send-button, [data-control-name='send_message'], button[type='submit']");
      if (sendBtn && sendBtn.parentElement) {
        sendBtn.parentElement.insertBefore(group, sendBtn);
      } else {
        footer.appendChild(group);
      }
    });
  }

  /**
   * Extract person details from active chat window or profile
   */
  function getActiveChatOrProfileDetails(contextEl) {
    const threadContainer = contextEl ? (contextEl.closest(".msg-convo-wrapper, .msg-thread, .msg-overlay-conversation-bubble, .msg-form") || document) : document;

    // Recipient Name
    const pill = threadContainer.querySelector(".msg-connections-typeahead__pill .artdeco-pill__text, .artdeco-pill__text, .msg-pill__text") ||
                 document.querySelector(".msg-connections-typeahead__pill .artdeco-pill__text, .artdeco-pill__text, .msg-pill__text");

    const titleEl = threadContainer.querySelector(
      ".msg-entity-lockup__entity-title, .msg-title-bar__title, .msg-thread__topcard-name, .msg-topcard__heading, .msg-overlay-bubble-header__title, a.msg-thread__link-to-profile"
    ) || document.querySelector(
      ".msg-entity-lockup__entity-title, .msg-title-bar__title, .msg-thread__topcard-name, .msg-topcard__heading, .msg-overlay-bubble-header__title, a.msg-thread__link-to-profile"
    );

    let rawName = pill ? pill.innerText.trim() : (titleEl ? titleEl.innerText.trim() : "");
    let name = cleanName(rawName);

    // Headline
    let headline = "";
    const headlineSelectors = [
      ".msg-thread__topcard-headline",
      ".msg-thread__topcard-subheadline",
      ".profile-card-one-to-one__headline",
      ".msg-topcard__subheading",
      ".msg-entity-lockup__entity-info",
      ".msg-title-bar__subtitle",
      ".msg-overlay-bubble-header__details",
      "[data-anonymize='headline']"
    ];

    for (const sel of headlineSelectors) {
      const el = threadContainer.querySelector(sel) || document.querySelector(sel);
      if (el && el.innerText.trim()) {
        headline = el.innerText.trim();
        break;
      }
    }

    // Topcard body search for headline
    if (!headline) {
      const topcard = threadContainer.querySelector(".msg-thread__topcard, .msg-topcard") || document.querySelector(".msg-thread__topcard, .msg-topcard");
      if (topcard) {
        const textElements = topcard.querySelectorAll("p, span, div");
        for (const el of textElements) {
          const txt = el.innerText.trim();
          if (txt && txt !== rawName && txt !== name && (txt.includes("|") || /designer|developer|freelance|engineer|consultant|manager|specialist|at | @ /i.test(txt))) {
            headline = txt;
            break;
          }
        }
      }
    }

    // Fallback: check profile page if open
    if (!name || !headline) {
      const pageDetails = getProfilePageDetails();
      if (!name) name = pageDetails.name;
      if (!headline) headline = pageDetails.headline;
    }

    // Company from headline
    let company = "";
    if (headline.includes(" at ")) {
      company = headline.split(" at ")[1].split("|")[0].split("•")[0].split("||")[0].split("-")[0].trim();
    } else if (headline.includes(" @ ")) {
      company = headline.split(" @ ")[1].split("|")[0].split("•")[0].split("||")[0].split("-")[0].trim();
    }

    return {
      name,
      firstName: name ? name.split(" ")[0] : "",
      company,
      headline
    };
  }

  // Monitor DOM for dynamic LinkedIn routing (Single Page App)
  function initObserver() {
    injectChatToolbarButton();
    injectSearchButtons();

    const observer = new MutationObserver(() => {
      injectChatToolbarButton();
      injectSearchButtons();
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initObserver);
  } else {
    initObserver();
  }
})();
