import { resolve } from "path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: false,
    sourcemap: false,
    rollupOptions: {
      input: resolve(__dirname, "src/extension/content/index.ts"),
      output: {
        entryFileNames: "content-next.js",
        format: "iife",
        name: "JobPilotContent",
      },
    },
  },
});
