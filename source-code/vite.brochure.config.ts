import { defineConfig } from "vite";
// The page behind the printed QR codes. It is built into public/, so every
// normal `pnpm build` ships it next to the app without touching the app bundle.
export default defineConfig({
  root: "src/brochure",
  base: "./",
  publicDir: false,
  build: {
    outDir: "../../public",
    emptyOutDir: false,
    assetsDir: "spri",
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: "src/brochure/spri.html",
      output: {
        entryFileNames: "spri/[name].js",
        assetFileNames: "spri/[name][extname]",
      },
    },
  },
});
