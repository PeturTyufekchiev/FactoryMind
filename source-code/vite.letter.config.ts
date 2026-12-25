import { defineConfig } from "vite";
// The weekly letter for the server function supabase/functions/weekly-letter:
// one plain file, because the function cannot import from src/.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "supabase/functions/weekly-letter",
    emptyOutDir: false,
    minify: false,
    rolldownOptions: { external: ["papaparse"] }, // The server takes it by the address in deno.json.
    lib: { entry: "src/domain/weekly-letter.ts", formats: ["es"], fileName: () => "letter.js" },
  },
});
