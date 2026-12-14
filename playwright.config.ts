import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env.CI;

/**
 * Functional browser projects need the logged-in session from `setup`.
 * API specs run without a browser; visual specs run in their own Linux-only project.
 */
const browserProject = {
  dependencies: ['setup'],
  testIgnore: ['**/api/**', '**/visual.spec.ts'],
};

/**
 * See https://playwright.dev/docs/test-configuration.
 * Decisions: docs/adr/ (0001 tooling, 0002 UI architecture, 0003 API + CI, 0004 mocking/visual/flaky)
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
    /* BASE_URL points the suite at a local copy of the app (phase 5 experiment). */
    baseURL: process.env.BASE_URL ?? 'https://www.saucedemo.com',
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
      /*
       * Screenshot comparison. Baselines exist for Linux only (CI / Docker), because font
       * rendering differs between operating systems; not part of `npm test` on Windows.
       */
      name: 'visual',
      testMatch: 'visual.spec.ts',
      /* In file order: the baseline test runs before the test that compares against it. */
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'] },
    },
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
