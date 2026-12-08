import { describe, it, expect, beforeEach, vi } from "vitest";
import type { Mock } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { loadUserProfile } from "../../../src/extension/content/runtime";

describe("Popup Profile Synchronization (Regression: side-panel live editing)", () => {
  let mockStorage: Record<string, unknown> = {};
  let storageSetSpy: Mock;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockStorage = {
      userProfile: {
        firstName: "Amba",
        lastName: "Parmar",
        email: "amba@example.com",
      },
    };

    storageSetSpy = vi.fn((items: Record<string, unknown>, cb?: () => void) => {
      Object.assign(mockStorage, items);
      if (cb) cb();
    });

    (globalThis as unknown as { chrome: unknown }).chrome = {
      storage: {
        local: {
          get: (keys: string[], cb: (res: Record<string, unknown>) => void) => {
            const res: Record<string, unknown> = {};
            for (const k of keys) {
              if (k in mockStorage) res[k] = mockStorage[k];
            }
            cb(res);
          },
          set: storageSetSpy,
        },
      },
      tabs: {
        query: (_query: unknown, cb: (tabs: { id: number }[]) => void) => {
          cb([{ id: 1 }]);
        },
        sendMessage: vi.fn().mockReturnValue(Promise.resolve()),
      },
      runtime: {
        onMessage: { addListener: vi.fn() },
      },
    };
  });

  it("verifies popup.js registers an 'input' event listener on [data-bind] fields", () => {
    const popupJsPath = path.resolve(__dirname, "../../../popup/popup.js");
    const popupJsContent = fs.readFileSync(popupJsPath, "utf-8");

    // Must find attachAutoSave registering 'input'
    expect(popupJsContent).toMatch(/input\.addEventListener\(\s*["']input["']\s*,\s*persistProfileToStorage\s*\)/);
    // Must also retain 'change' for select dropdowns and completed interactions
    expect(popupJsContent).toMatch(/input\.addEventListener\(\s*["']change["']\s*,\s*persistProfileToStorage\s*\)/);
  });

  it("proves that a 'change'-only listener fails to persist on keystrokes, while 'input' listener succeeds", async () => {
    // 1. Setup mock DOM element representing popup's firstName field
    const listeners: Record<string, ((e: Event) => void)[]> = {};
    const mockInput = {
      value: "Amba",
      getAttribute: (attr: string) => (attr === "data-bind" ? "firstName" : null),
      addEventListener: (evt: string, fn: (e: Event) => void) => {
        listeners[evt] = listeners[evt] || [];
        listeners[evt].push(fn);
      },
      dispatchEvent: (event: { type: string }) => {
        const fns = listeners[event.type] || [];
        fns.forEach((f) => f(event as unknown as Event));
      },
    };

    let profileState: Record<string, string> = { firstName: "Amba" };
    const persistFn = vi.fn(() => {
      profileState.firstName = mockInput.value.trim();
      const chromeObj = (globalThis as unknown as { chrome: typeof chrome }).chrome;
      chromeObj.storage.local.set({ userProfile: { ...profileState } });
    });

    // --- Scenario A: If only 'change' is registered (the buggy behavior) ---
    mockInput.addEventListener("change", persistFn);
    mockInput.value = "AmbaTEST";

    // User types in side panel, which dispatches 'input'
    mockInput.dispatchEvent({ type: "input" });
    // Persistence function should NOT have been called with change-only
    expect(persistFn).not.toHaveBeenCalled();
    expect((mockStorage.userProfile as { firstName: string }).firstName).toBe("Amba");

    // --- Scenario B: When 'input' is also registered (the fix) ---
    mockInput.addEventListener("input", persistFn);

    // User types in side panel, dispatching 'input' event
    mockInput.dispatchEvent({ type: "input" });

    // 4. Verify the profile persistence function is triggered
    expect(persistFn).toHaveBeenCalledTimes(1);

    // 5. Verify the profile written to storage contains firstName: "AmbaTEST"
    expect(storageSetSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userProfile: expect.objectContaining({
          firstName: "AmbaTEST",
        }),
      })
    );
    expect((mockStorage.userProfile as { firstName: string }).firstName).toBe("AmbaTEST");

    // 6 & 7. Simulate the webpage Autofill profile load and verify it gets "AmbaTEST"
    let profileReturnedToAutofill: { firstName?: string } | null = null;
    await new Promise<void>((resolve) => {
      loadUserProfile((loaded) => {
        profileReturnedToAutofill = loaded;
        resolve();
      });
    });

    expect(profileReturnedToAutofill).not.toBeNull();
    expect(profileReturnedToAutofill!.firstName).toBe("AmbaTEST");
  });

  it("simulates full end-to-end user workflow: edit in side panel without blur -> autofill reads updated value", async () => {
    // Initial popup DOM inputs
    const domInputs: { key: string; value: string; listeners: Record<string, (() => void)[]> }[] = [
      { key: "firstName", value: "Amba", listeners: {} },
      { key: "lastName", value: "Parmar", listeners: {} },
    ];

    function attachAutoSaveMock() {
      domInputs.forEach((input) => {
        const handler = () => {
          const collected: Record<string, string> = {};
          domInputs.forEach((inp) => {
            collected[inp.key] = inp.value.trim();
          });
          (globalThis as unknown as { chrome: typeof chrome }).chrome.storage.local.set({
            userProfile: collected,
          });
        };
        input.listeners["input"] = [handler];
        input.listeners["change"] = [handler];
      });
    }

    attachAutoSaveMock();

    // 1. Initial value in storage is "Amba"
    expect((mockStorage.userProfile as { firstName: string }).firstName).toBe("Amba");

    // 2. User changes DOM input to "AmbaTEST" without clicking Save or blurring
    const firstNameInput = domInputs.find((i) => i.key === "firstName")!;
    firstNameInput.value = "AmbaTEST";

    // 3. Browser fires 'input' event as user types
    firstNameInput.listeners["input"].forEach((fn) => fn());

    // 4. chrome.storage contains updated value
    expect((mockStorage.userProfile as { firstName: string }).firstName).toBe("AmbaTEST");

    // 5. Webpage floating Autofill runs loadUserProfile()
    let autofillResult: { firstName?: string } | null = null;
    await new Promise<void>((resolve) => {
      loadUserProfile((p) => {
        autofillResult = p;
        resolve();
      });
    });

    // 6. Autofill path gets AmbaTEST
    expect(autofillResult).not.toBeNull();
    expect(autofillResult!.firstName).toBe("AmbaTEST");
  });
});
