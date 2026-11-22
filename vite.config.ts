import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

export default defineConfig({
  // Relative asset paths, so the build works under any GitHub Pages repo name
  // (https://<user>.github.io/<repo>/) without configuring it here.
  base: "./",
  plugins: [react()],
  // The version shown beside the title (src/app/version.ts).
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  worker: { format: "es" },
  build: { target: "es2022" },
});
