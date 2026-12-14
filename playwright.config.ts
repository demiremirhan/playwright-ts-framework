import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env.CI;

/** Browser projects need the logged-in session from `setup`; API specs run without a browser. */
const browserProject = {
  dependencies: ['setup'],
  testIgnore: '**/api/**',
};

/**
 * See https://playwright.dev/docs/test-configuration.
 * Decisions: docs/adr/0001-tooling-baseline.md, 0002-ui-parity-architecture.md, 0003-api-and-ci.md
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  /* Fail the build on CI if test.only was left in the source code. */
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  /* GitHub-hosted Linux runners have 4 vCPUs; locally Playwright picks half the cores. */
  workers: isCI ? 2 : undefined,
  /* CI: blob reports are merged into one HTML report after sharding. */
  reporter: isCI
    ? [['blob'], ['github']]
    : [
        ['html', { open: 'never' }],
        ['json', { outputFile: 'reports/results.json' }],
      ],
  use: {
    baseURL: 'https://www.saucedemo.com',
    testIdAttribute: 'data-test',
    trace: 'on-first-retry',
  },
  projects: [
    /* Logs in once and saves the session; see tests/auth.setup.ts */
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, ...browserProject },
    /* Cross-browser projects run in a separate CI job (npm run test:cross-browser). */
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, ...browserProject },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, ...browserProject },
    {
      name: 'api',
      testDir: './tests/api',
      /* One worker, in order: keeps the public DummyJSON API below its rate limit. */
      fullyParallel: false,
      use: {
        baseURL: 'https://dummyjson.com',
        extraHTTPHeaders: { Accept: 'application/json' },
      },
    },
  ],
});
