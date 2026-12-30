import process from "node:process";
import { defineConfig, devices } from "@playwright/test";
import { ROOT, resolveFoundryEnv } from "./scripts/foundry-env.mjs";

const env = resolveFoundryEnv();

export default defineConfig({
  testDir: "./tests",
  // Stops the run when the server failed to open a system compendium.
  globalSetup: "./support/global-setup.mjs",
  outputDir: "../test-results",
  // All tests share one world and one GM login, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: "../playwright-report", open: "never" }]],
  use: {
    // Without it, a click on a missing element waits for the whole test timeout.
    // It is also the default for page.waitForFunction(): give a slower wait its own timeout.
    actionTimeout: 10_000,
    ...devices["Desktop Chrome"],
    channel: env.browserChannel || undefined,
    baseURL: env.baseURL,
    // Foundry refuses to run below 1024x768.
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node e2e/scripts/start-foundry.mjs",
    cwd: ROOT,
    url: `${env.baseURL}/join`,
    // Reuse a server started with `npm run foundry:test`, so you can watch the world while tests run.
    // A shard of scripts/e2e-parallel.mjs must use the server it starts, never one that took its port.
    reuseExistingServer: !process.env.FOUNDRY_TEST_DATA_PATH,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
