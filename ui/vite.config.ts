/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Production build is served by FastAPI under /ui; dev server proxies the API.
export default defineConfig({
  base: "/ui/",
  plugins: [react()],
  build: { outDir: "../src/netpulse/api/static/ui", emptyOutDir: true },
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test/setup.ts"], css: false },
});
