import { defineConfig, devices } from "@playwright/test";

// End-to-end checks against a production build served by the production Node
// server (prerendered pages, real 404s, redirects), or against a
// deployed site with `BASE_URL=https://… npx playwright test`.
// The local run builds its own copy into dist-e2e/ with Cloudflare's Turnstile
// test site key (.env.e2e), so it works without the real key and never
// touches dist/. Uses the locally installed Chrome; WebGL runs through SwiftShader.
const chrome = {
  channel: "chrome",
  launchOptions: {
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  },
};

const live = process.env.BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 2,
  reporter: [["list"]],
  use: {
    baseURL: live ?? "http://localhost:4173",
    trace: "retain-on-failure",
  },
  webServer: live
    ? undefined
    : {
        command: "npm run build:e2e && node --disable-warning=ExperimentalWarning server/index.js dist-e2e",
        env: { PORT: "4173" },
        url: "http://localhost:4173",
        timeout: 180_000,
        reuseExistingServer: true,
      },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...chrome, viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], ...chrome } },
  ],
});
