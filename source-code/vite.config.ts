import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  optimizeDeps: {
    exclude: ["@fm/i18n/jsx-runtime", "@fm/i18n/jsx-dev-runtime"],
  },
  resolve: {
    alias: { "@fm/i18n": new URL("./src/i18n", import.meta.url).pathname },
  },
  plugins: [
    react({ jsxImportSource: "@fm/i18n" }),
    {
      name: "keep-local-jsx-runtime-external",
      configResolved(config) {
        config.optimizeDeps.include = config.optimizeDeps.include?.filter(
          (id) => !id.startsWith("@fm/i18n/"),
        );
      },
    },
    tailwindcss(),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "charts",
              test: /node_modules[\\/](recharts|victory-vendor|d3-[\w-]+)[\\/]/,
            },
          ],
        },
      },
    },
  },
});
