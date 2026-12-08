import { resolve } from "path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      preserveEntrySignatures: "strict",
      input: {
        smoke: resolve(__dirname, "src/extension/smoke.ts"),
        content: resolve(__dirname, "src/extension/content.ts"),
        sidepanel: resolve(__dirname, "src/extension/sidepanel.ts"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name].js",
        assetFileNames: "assets/[name].[ext]",
        format: "es",
      },
    },
  },
});
