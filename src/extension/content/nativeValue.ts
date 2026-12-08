/**
 * Safely sets the native input/textarea/select value, bypassing framework setter hijacking (React, Vue, Angular).
 * Preserves the exact sequence of 7 synthetic keyboard/input events from scripts/content.js.
 */
export function setNativeValue(element: HTMLElement | null, value: string): void {
  if (!element) return;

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
  let valueSetter: ((val: unknown) => void) | null = null;
  let prototype: object | null = null;

  if (tag === "input" && typeof window !== "undefined" && window.HTMLInputElement) {
    prototype = window.HTMLInputElement.prototype;
  } else if (tag === "textarea" && typeof window !== "undefined" && window.HTMLTextAreaElement) {
    prototype = window.HTMLTextAreaElement.prototype;
  } else if (tag === "select" && typeof window !== "undefined" && window.HTMLSelectElement) {
    prototype = window.HTMLSelectElement.prototype;
  }

  if (prototype) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    valueSetter = descriptor?.set ? (descriptor.set as (val: unknown) => void) : null;
  }

  if (valueSetter) {
    valueSetter.call(element, formattedValue);
  } else {
    (element as HTMLInputElement).value = formattedValue;
  }

  // Modern framework event dispatching matching scripts/content.js lines 80-86
  element.dispatchEvent(new Event("focus", { bubbles: true }));
  element.dispatchEvent(new Event("keydown", { bubbles: true }));
  element.dispatchEvent(new Event("keypress", { bubbles: true }));
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("keyup", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
  element.dispatchEvent(new Event("blur", { bubbles: true }));
}
