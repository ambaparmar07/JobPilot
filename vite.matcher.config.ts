import { resolve } from "path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: false,
    sourcemap: false,
    rollupOptions: {
      input: resolve(__dirname, "src/extension/matcher.ts"),
      output: {
        entryFileNames: "matcher.js",
        format: "iife",
        name: "JobPilotMatcher",
      },
    },
  },
});
