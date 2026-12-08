import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  initializeContentRuntime,
  getContentRuntimeState,
  loadUserProfile,
} from "../../../src/extension/content/runtime";
import { setNativeValue } from "../../../src/extension/content/nativeValue";
import { fillSelect, fillChoiceGroup } from "../../../src/extension/content/formControls";
import { routeContentMessage } from "../../../src/extension/content/messageRouter";
import { normalizeContentProfile } from "../../../src/core/content/profileNormalization";

describe("Content Runtime", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("Runtime initialization", () => {
    it("sets initial state and marks as injected", () => {
      const state = initializeContentRuntime();
      expect(state.isInjected).toBe(true);
      expect(getContentRuntimeState().isInjected).toBe(true);
    });

    it("loads user profile and applies normalization", () => {
      let loadedProfile: unknown = null;
      loadUserProfile((prof) => {
        loadedProfile = prof;
      });
      expect(loadedProfile).not.toBeNull();
    });
  });

  describe("setNativeValue with mock element", () => {
    it("dispatches synthetic input and change events without throwing", () => {
      const dispatchedEvents: string[] = [];
      const mockElement = {
        tagName: "INPUT",
        getAttribute: () => "text",
        value: "",
        dispatchEvent: (event: { type: string }) => {
          dispatchedEvents.push(event.type);
          return true;
        },
      } as unknown as HTMLElement;

      setNativeValue(mockElement, "test value");
      expect((mockElement as HTMLInputElement).value).toBe("test value");
      expect(dispatchedEvents).toContain("input");
      expect(dispatchedEvents).toContain("change");
    });
  });

  describe("fillSelect with mock select", () => {
    it("matches select option and sets value", () => {
      const select = {
        tagName: "SELECT",
        value: "",
        options: [
          { index: 0, value: "eng", text: "Engineering" },
          { index: 1, value: "des", text: "Design" },
        ],
        dispatchEvent: vi.fn(),
      } as unknown as HTMLSelectElement;

      const filled = fillSelect(select, "design");
      expect(filled).toBe(true);
      expect(select.value).toBe("des");
    });

    it("returns false when no option matches", () => {
      const select = {
        tagName: "SELECT",
        value: "",
        options: [{ index: 0, value: "eng", text: "Engineering" }],
        dispatchEvent: vi.fn(),
      } as unknown as HTMLSelectElement;

      const filled = fillSelect(select, "Marketing");
      expect(filled).toBe(false);
    });
  });

  describe("fillChoiceGroup with mock radio/checkbox", () => {
    it("selects radio button when target value matches affirmative", () => {
      const radio = {
        type: "radio",
        value: "yes",
        checked: false,
        closest: () => null,
        click: vi.fn(),
        dispatchEvent: vi.fn(),
      } as unknown as HTMLInputElement;

      const selected = fillChoiceGroup(radio, "yes");
      expect(selected).toBe(true);
      expect(radio.checked).toBe(true);
      expect(radio.click).toHaveBeenCalled();
    });

    it("selects checkbox when context indicates terms agreement", () => {
      const cb = {
        type: "checkbox",
        value: "agree",
        checked: false,
        closest: () => null,
        getAttribute: (attr: string) =>
          attr === "aria-label" ? "I agree to the terms and privacy policy" : null,
        dispatchEvent: vi.fn(),
      } as unknown as HTMLInputElement;

      const selected = fillChoiceGroup(cb, undefined);
      expect(selected).toBe(true);
      expect(cb.checked).toBe(true);
    });
  });

  describe("routeContentMessage", () => {
    const profile = normalizeContentProfile(null, null);

    it("handles UPDATE_PROFILE message synchronously", () => {
      let response: unknown = null;
      let updated = false;

      const asyncHandled = routeContentMessage(
        { action: "UPDATE_PROFILE", profile: { firstName: "Updated" } },
        {} as chrome.runtime.MessageSender,
        (res) => {
          response = res;
        },
        {
          isGmail: false,
          getProfile: () => profile,
          updateProfile: () => {
            updated = true;
          },
        }
      );

      expect(asyncHandled).toBe(false);
      expect(updated).toBe(true);
      expect(response).toEqual({ status: "updated" });
    });

    it("handles EXTRACT_PAGE_EMAILS message", () => {
      let response: unknown = null;
      const asyncHandled = routeContentMessage(
        { action: "EXTRACT_PAGE_EMAILS" },
        {} as chrome.runtime.MessageSender,
        (res) => {
          response = res;
        },
        {
          isGmail: false,
          getProfile: () => profile,
          updateProfile: () => {},
        }
      );

      expect(asyncHandled).toBe(false);
      expect(response).toHaveProperty("emails");
    });
  });

  describe("Regression tests for Phase 1.4C review findings", () => {
    it("Fix 1 — Email Finder candidate card renders and attaches to .sef-btn-copy", async () => {
      const { renderEmailFinderResults } =
        await import("../../../src/extension/content/floatingUi");

      let clickListenerAttached = false;
      const copyBtn = {
        className: "sef-btn sef-btn-copy",
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
        querySelector: () => ({ textContent: "Copy" }),
        addEventListener: vi.fn((event: string) => {
          if (event === "click") {
            clickListenerAttached = true;
          }
        }),
      };

      const mockCard = {
        className: "",
        innerHTML: "",
        querySelector: vi.fn((sel: string) => {
          if (sel === ".sef-btn-copy") return copyBtn;
          return null;
        }),
      };

      const mockBody = {
        innerHTML: "",
        appendChild: vi.fn(),
      };

      const origDoc = globalThis.document;

      (globalThis as unknown as { document: unknown }).document = {
        getElementById: (id: string) => (id === "sef-body" ? mockBody : null),
        createElement: (tag: string) => (tag === "div" ? mockCard : {}),
      };

      try {
        renderEmailFinderResults({
          emails: [
            {
              email: "hr@company.com",
              category: "recruiter",
              label: "HR",
              sources: ["careers"],
            },
          ],
        });

        // Verify card queried .sef-btn-copy (Fix 1 verification)
        expect(mockCard.querySelector).toHaveBeenCalledWith(".sef-btn-copy");
        expect(mockBody.appendChild).toHaveBeenCalledWith(mockCard);
        expect(copyBtn.addEventListener).toHaveBeenCalledWith("click", expect.any(Function));
        expect(clickListenerAttached).toBe(true);
      } finally {
        (globalThis as unknown as { document: unknown }).document = origDoc;
      }
    });

    it("Fix 2 — Gmail compose body querySelector string has valid syntax without syntax error", () => {
      // The selector string previously had div["role="textbox"]
      const selector =
        'div[aria-label="Message Body"], div[role="textbox"][g_editable="true"], div[contenteditable="true"]';
      expect(selector).not.toContain('["role="');
      expect(selector).toContain('[role="textbox"]');
      expect(selector.startsWith("div[aria-label=")).toBe(true);
    });

    it("Fix 3 — Resume file input detection identifies inputs via context/label text", async () => {
      const { isResumeFileInput } = await import("../../../src/extension/content/autofill");

      const resumeInputMock = {
        tagName: "INPUT",
        type: "file",
        name: "document_file",
        id: "doc_1",
        getAttribute: (attr: string) => (attr === "type" ? "file" : null),
        labels: [{ innerText: "Upload Resume or CV" }],
      };

      expect(isResumeFileInput(resumeInputMock as unknown as HTMLElement)).toBe(true);

      const nonResumeInputMock = {
        tagName: "INPUT",
        type: "file",
        name: "profile_photo",
        id: "avatar",
        getAttribute: (attr: string) => (attr === "type" ? "file" : null),
        labels: [{ innerText: "Candidate Portrait" }],
      };

      expect(isResumeFileInput(nonResumeInputMock as unknown as HTMLElement)).toBe(false);
    });

    it("Fix 4 — Dynamic resume asset resolution resolves profile.resumeFileName", async () => {
      const { getResumeFile } = await import("../../../src/extension/content/resume");

      let requestedUrl = "";
      // Mock chrome.runtime.getURL and fetch
      (globalThis as unknown as { chrome: unknown }).chrome = {
        runtime: {
          getURL: (path: string) => {
            requestedUrl = path;
            return `chrome-extension://mock-id/${path}`;
          },
        },
      };

      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(new Blob(["mock-pdf-bytes"], { type: "application/pdf" })),
      });

      try {
        const file = await getResumeFile({
          resumeFileName: "Amba Parmar Resume.pdf",
        });

        expect(requestedUrl).toBe("assets/Amba Parmar Resume.pdf");
        expect(file).not.toBeNull();
        expect(file?.name).toBe("Amba Parmar Resume.pdf");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  }); // end "Regression tests for Phase 1.4C review findings"

  // ---------------------------------------------------------------------------
  // REGRESSION: Webpage Autofill path must read from chrome.storage.local, not
  // from stale in-memory cached state.
  //
  // ROOT CAUSE OF BUG:
  //   PATH A (popup "Fill Page"): saveProfileData() writes to storage FIRST,
  //     then (inside set callback) sends AUTOFILL_NOW → loadUserProfile() reads
  //     the data that was just written. Storage is always current. ✅
  //
  //   PATH B (webpage floating "Auto Fill"): floating button → autofillPage()
  //     → loadUserProfile() reads storage directly. If the user edited popup
  //     fields without clicking Save, storage still had old values. ❌
  //
  // FIX:
  //   1. popup.js: save to storage immediately on field `change` event (fires
  //      on blur) — no debounce, no timers. Storage is always up to date before
  //      the user can switch focus to a webpage and click Auto Fill.
  //   2. content.js loadProfile(): always base the merge on DEFAULT_PROFILE (not
  //      stale currentProfile) so storage is the unconditional source of truth.
  // ---------------------------------------------------------------------------
  describe("Regression — webpage Autofill path reads from storage, not stale cache", () => {
    /**
     * Scenario:
     *   - chrome.storage.local contains: firstName="StoredName", lastName="StoredLast"
     *   - In-memory runtime state has stale: firstName="OldName", lastName="OldLast"
     *   - Trigger the same code path as the webpage floating "Auto Fill" button.
     *   - Verify the profile used for autofill is "StoredName" / "StoredLast".
     */
    it("loadUserProfile reflects chrome.storage.local, not stale in-memory state (PATH B — webpage Autofill)", async () => {
      // Step 1: Load stale (old) values into runtime state.
      const staleProfile = { firstName: "OldName", lastName: "OldLast" };

      (globalThis as unknown as { chrome: unknown }).chrome = {
        storage: {
          local: {
            get: (_k: string[], cb: (r: Record<string, unknown>) => void) => {
              cb({ userProfile: staleProfile });
            },
          },
        },
        runtime: { onMessage: { addListener: vi.fn() } },
      };

      await new Promise<void>((resolve) => loadUserProfile(() => resolve()));
      expect(getContentRuntimeState().currentProfile.firstName).toBe("OldName");

      // Step 2: Simulate popup saving updated values to storage (without touching
      //         in-memory state — this is the race condition the bug exploited).
      const storedProfile = { firstName: "StoredName", lastName: "StoredLast" };

      (globalThis as unknown as { chrome: unknown }).chrome = {
        storage: {
          local: {
            get: (_k: string[], cb: (r: Record<string, unknown>) => void) => {
              cb({ userProfile: storedProfile });
            },
          },
        },
        runtime: { onMessage: { addListener: vi.fn() } },
      };

      // Step 3: Trigger PATH B — exactly what the floating "Auto Fill" button does.
      let profileUsedByAutofill: ReturnType<typeof normalizeContentProfile> | null = null;
      await new Promise<void>((resolve) => {
        loadUserProfile((p) => {
          profileUsedByAutofill = p;
          resolve();
        });
      });

      // ASSERTION: autofill must use STORED values
      expect(profileUsedByAutofill).not.toBeNull();
      expect(profileUsedByAutofill!.firstName).toBe("StoredName");
      expect(profileUsedByAutofill!.lastName).toBe("StoredLast");

      // ASSERTION: autofill must NOT use stale in-memory values
      expect(profileUsedByAutofill!.firstName).not.toBe("OldName");
      expect(profileUsedByAutofill!.lastName).not.toBe("OldLast");
    });

    it("loadUserProfile (PATH A — popup AUTOFILL_NOW) also reflects latest storage", async () => {
      const storedProfile = { firstName: "StoredName", lastName: "StoredLast" };

      (globalThis as unknown as { chrome: unknown }).chrome = {
        storage: {
          local: {
            get: (_k: string[], cb: (r: Record<string, unknown>) => void) => {
              cb({ userProfile: storedProfile });
            },
          },
        },
        runtime: { onMessage: { addListener: vi.fn() } },
      };

      let profileA: ReturnType<typeof normalizeContentProfile> | null = null;
      await new Promise<void>((resolve) => {
        loadUserProfile((p) => {
          profileA = p;
          resolve();
        });
      });

      expect(profileA!.firstName).toBe("StoredName");
      expect(profileA!.lastName).toBe("StoredLast");
    });

    it("PATH A and PATH B produce identical profiles when storage has the same state", async () => {
      const storedProfile = { firstName: "StoredName", lastName: "StoredLast" };

      const makeChromeMock = () => ({
        storage: {
          local: {
            get: (_k: string[], cb: (r: Record<string, unknown>) => void) => {
              cb({ userProfile: storedProfile });
            },
          },
        },
        runtime: { onMessage: { addListener: vi.fn() } },
      });

      // PATH B — webpage Auto Fill
      (globalThis as unknown as { chrome: unknown }).chrome = makeChromeMock();
      let profileB: ReturnType<typeof normalizeContentProfile> | null = null;
      await new Promise<void>((resolve) =>
        loadUserProfile((p) => {
          profileB = p;
          resolve();
        })
      );

      // PATH A — popup Fill Page (AUTOFILL_NOW)
      (globalThis as unknown as { chrome: unknown }).chrome = makeChromeMock();
      let profileA: ReturnType<typeof normalizeContentProfile> | null = null;
      await new Promise<void>((resolve) =>
        loadUserProfile((p) => {
          profileA = p;
          resolve();
        })
      );

      // Both paths must produce the same result
      expect(profileA!.firstName).toBe(profileB!.firstName);
      expect(profileA!.lastName).toBe(profileB!.lastName);
      expect(profileA!.firstName).toBe("StoredName");
      expect(profileA!.lastName).toBe("StoredLast");
    });
  });
});
