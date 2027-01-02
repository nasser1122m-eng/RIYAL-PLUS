import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

// Sensible defaults so the app builds anywhere; override with PORT / BASE_PATH.
const port = Number(process.env.PORT || 5173);
if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${process.env.PORT}"`);
}
const basePath = process.env.BASE_PATH || "/";

// In development the API runs separately (default port 5000); proxy /api and the
// search-engine files to it so the site works on one origin, as in production.
const apiTarget = process.env.API_URL || "http://localhost:5000";

// Keep the Gmail consent popup able to return its response to the opener.
const browserHeaders = { "Cross-Origin-Opener-Policy": "same-origin-allow-popups" };

export default defineConfig({
  base: basePath,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    headers: browserHeaders,
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
    },
    proxy: {
      "/api": apiTarget,
      "/sitemap.xml": apiTarget,
      "/robots.txt": apiTarget,
    },
  },
  preview: {
    headers: browserHeaders,
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
