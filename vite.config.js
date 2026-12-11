/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Contact endpoint during development: `npm run dev:api` (scripts/dev-api.mjs)
    proxy: {
      "/api/contact": "http://127.0.0.1:8787",
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "web",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.js"],
          include: ["src/**/*.test.{js,jsx,ts,tsx}"],
          globals: true,
          css: false,
        },
      },
      {
        // The Node server (contact endpoint, static hosting): plain Node, no DOM
        test: {
          name: "server",
          environment: "node",
          include: ["server/**/*.test.js", "scripts/**/*.test.js"],
        },
      },
    ],
  },
});
