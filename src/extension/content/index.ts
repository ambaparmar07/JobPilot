import { initializeContentRuntime } from "./runtime";

// Self-executing initialization for classic content script bundle
if (typeof window !== "undefined") {
  initializeContentRuntime();
}

export * from "./runtime";
export * from "./types";
export * from "./messageRouter";
export * from "./autofill";
export * from "./formControls";
export * from "./nativeValue";
export * from "./dropdown";
export * from "./resume";
export * from "./gmail";
export * from "./ui";
export * from "./floatingUi";
