/**
 * Selenium vs Playwright measurement (phase 4). Run with Node 24 (type stripping, no build step):
 *
 *   node scripts/compare.mts loc <selenium-repo>
 *   node scripts/compare.mts playwright [runs=20]
 *   node scripts/compare.mts selenium <selenium-repo> [runs=20]
 *   node scripts/compare.mts report
 *
 * Raw data goes to docs/measurements/data/; `report` prints the tables for
 * docs/selenium-vs-playwright.md. Method and caveats are described there.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const DATA_DIR = 'docs/measurements/data';
const PW_RUNS = join(DATA_DIR, 'playwright-runs.json');
const SE_RUNS = join(DATA_DIR, 'selenium-runs.json');
const LOC_FILE = join(DATA_DIR, 'loc.json');

/** The 8 parity scenarios: Selenium `Class.method` → Playwright test title. */
const SCENARIOS: { selenium: string; playwright: string }[] = [
  {
    selenium: 'LoginTests.standardUserCanLogin',
    playwright: 'standard user can log in successfully',
  },
  {
    selenium: 'LoginTests.lockedOutUserSeesError',
    playwright: 'locked-out user sees an error message',
  },
  {
    selenium: 'LoginTests.invalidCredentialsShowError',
    playwright: 'invalid credentials show an error message',
  },
  {
    selenium: 'CartTests.addSingleItemToCart',
    playwright: 'add a single item and see the badge count',
  },
  {
    selenium: 'CartTests.addMultipleItemsAndVerifyCart',
    playwright: 'add multiple items and verify cart contents',
  },
  { selenium: 'CartTests.removeItemFromCart', playwright: 'remove an item from the cart' },
  {
    selenium: 'CheckoutTests.completeSingleItemCheckout',
    playwright: 'complete checkout for a single item',
  },
  {
    selenium: 'CheckoutTests.completeMultiItemCheckout',
    playwright: 'complete checkout with multiple items',
  },
];

const PW_SPECS = ['tests/login.spec.ts', 'tests/cart.spec.ts', 'tests/checkout.spec.ts'];
const SE_TEST_FILTER = 'LoginTests,CartTests,CheckoutTests';

interface Sample {
  scenario: string;
  run: number;
  durationMs: number;
  passed: boolean;
  /** Playwright only: attempts beyond the first in `repeatUntil` (`action-retried` annotations). */
  retries?: number;
}

interface RunFile {
  tool: 'playwright' | 'selenium';
  date: string;
  runs: number;
  /** Wall-clock time of each tool invocation, including runner start-up. */
  invocationsMs: number[];
  samples: Sample[];
}

// ---------------------------------------------------------------------------------------------
// Lines of code
// ---------------------------------------------------------------------------------------------

/** Non-blank lines that are not comments (line comments, block comments, Javadoc/TSDoc). */
function countCodeLines(file: string): number {
  let inBlock = false;
  let count = 0;
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (inBlock) {
      if (line.includes('*/')) inBlock = false;
      continue;
    }
    if (line === '' || line.startsWith('//')) continue;
    if (line.startsWith('/*')) {
      inBlock = !line.includes('*/');
      continue;
    }
    count++;
  }
  return count;
}

function loc(seleniumRepo: string): void {
  const se = join(seleniumRepo, 'ui-tests/src/test/java/io/github/demiremirhan/ui');
  const seCommon = join(seleniumRepo, 'common/src/main/java/io/github/demiremirhan/common/config');
  const groups: Record<string, { selenium: string[]; playwright: string[] }> = {
    'Page objects': {
      selenium: ['BasePage', 'LoginPage', 'ProductsPage', 'CartPage', 'CheckoutPage'].map((c) =>
        join(se, 'pages', `${c}.java`),
      ),
      playwright: ['LoginPage', 'ProductsPage', 'CartPage', 'CheckoutPage'].map(
        (c) => `pages/${c}.ts`,
      ),
    },
    Tests: {
      selenium: ['LoginTests', 'CartTests', 'CheckoutTests'].map((c) =>
        join(se, 'tests', `${c}.java`),
      ),
      playwright: PW_SPECS,
    },
    'Setup and infrastructure': {
      selenium: [
        join(se, 'tests/BaseTest.java'),
        join(se, 'driver/DriverFactory.java'),
        join(seCommon, 'ConfigProvider.java'),
        join(seCommon, 'FrameworkConfig.java'),
      ],
      playwright: [
        'fixtures/test.ts',
        'fixtures/auth.ts',
        'tests/auth.setup.ts',
        'playwright.config.ts',
      ],
    },
    'Test data': {
      selenium: [],
      playwright: ['test-data/users.ts', 'test-data/products.ts'],
    },
  };

  const result: Record<string, { selenium: number; playwright: number; files: string[] }> = {};
  for (const [group, files] of Object.entries(groups)) {
    const all = [...files.selenium, ...files.playwright];
    for (const f of all) if (!existsSync(f)) throw new Error(`Missing file: ${f}`);
    result[group] = {
      selenium: files.selenium.reduce((n, f) => n + countCodeLines(f), 0),
      playwright: files.playwright.reduce((n, f) => n + countCodeLines(f), 0),
      files: all.map((f) =>
        f.startsWith(seleniumRepo) ? `selenium:${relative(seleniumRepo, f)}` : f,
      ),
    };
  }
  writeFileSync(LOC_FILE, JSON.stringify({ date: today(), groups: result }, null, 2) + '\n');
  console.log('| Part | Selenium | Playwright |\n| --- | ---: | ---: |');
  let se2 = 0;
  let pw2 = 0;
  for (const [group, r] of Object.entries(result)) {
    console.log(`| ${group} | ${r.selenium} | ${r.playwright} |`);
    se2 += r.selenium;
    pw2 += r.playwright;
  }
  console.log(`| **Total** | **${se2}** | **${pw2}** |`);
  console.log(`\nWritten: ${LOC_FILE}`);
}

// ---------------------------------------------------------------------------------------------
// Playwright runs
// ---------------------------------------------------------------------------------------------

interface PwResult {
  status: string;
  duration: number;
  annotations?: { type: string; description?: string }[];
}
interface PwSuite {
  specs?: { title: string; tests: { projectName: string; results: PwResult[] }[] }[];
  suites?: PwSuite[];
}

function playwright(runs: number): void {
  const rawFile = join(DATA_DIR, 'playwright-raw.json');
  const start = performance.now();
  // One command string: on Windows `npx` is a .cmd file and needs a shell, and Node 24
  // deprecates passing an argument array together with `shell: true` (DEP0190).
  const command = [
    'npx playwright test',
    ...PW_SPECS,
    '--project=chromium',
    '--workers=1',
    `--repeat-each=${runs}`,
    '--reporter=json',
  ].join(' ');
  const proc = spawnSync(command, {
    shell: true,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: rawFile },
  });
  const wall = performance.now() - start;
  if (!existsSync(rawFile)) throw new Error(`Playwright produced no report (exit ${proc.status})`);

  const report = JSON.parse(readFileSync(rawFile, 'utf8')) as { suites: PwSuite[] };
  const samples: Sample[] = [];
  // The JSON report carries no repeat index; `run` is the order in which a scenario's
  // results appear in the report.
  const seen = new Map<string, number>();
  const walk = (suite: PwSuite): void => {
    for (const spec of suite.specs ?? []) {
      const scenario = SCENARIOS.find((s) => s.playwright === spec.title);
      if (!scenario) continue;
      for (const t of spec.tests) {
        if (t.projectName !== 'chromium') continue;
        for (const r of t.results) {
          const run = seen.get(scenario.selenium) ?? 0;
          seen.set(scenario.selenium, run + 1);
          const retried = (r.annotations ?? []).filter((a) => a.type === 'action-retried');
          samples.push({
            scenario: scenario.selenium,
            run,
            durationMs: r.duration,
            passed: r.status === 'passed',
            retries: retried.reduce(
              (sum, a) => sum + Number(/(\d+) attempts/.exec(a.description ?? '')?.[1] ?? 1) - 1,
              0,
            ),
          });
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  report.suites.forEach(walk);
  rmSync(rawFile);

  save(PW_RUNS, {
    tool: 'playwright',
    date: today(),
    runs,
    invocationsMs: [Math.round(wall)],
    samples,
  });
}

// ---------------------------------------------------------------------------------------------
// Selenium runs (Maven + Surefire XML)
// ---------------------------------------------------------------------------------------------

async function selenium(repo: string, runs: number): Promise<void> {
  // /status answers 200 as soon as the hub is up, before the Chrome node has registered.
  // Wait for `value.ready`, otherwise the first tests fail on session creation and would be
  // counted as flaky Selenium runs.
  let ready = false;
  for (let attempt = 0; attempt < 30 && !ready; attempt++) {
    const res = await fetch('http://localhost:4444/status').catch(() => undefined);
    const body = res?.ok ? ((await res.json()) as { value?: { ready?: boolean } }) : undefined;
    ready = body?.value?.ready === true;
    if (!ready) await new Promise((r) => setTimeout(r, 1000));
  }
  if (!ready) {
    throw new Error(
      'Selenium Grid on localhost:4444 is not ready (no Chrome node after 30 s). Start it in the ' +
        'Selenium repo with:\n  docker compose --profile ui up -d selenium-hub chrome-node',
    );
  }
  const reports = join(repo, 'ui-tests/target/surefire-reports');
  const samples: Sample[] = [];
  const invocationsMs: number[] = [];

  for (let run = 0; run < runs; run++) {
    rmSync(reports, { recursive: true, force: true });
    const start = performance.now();
    spawnSync(
      `mvn -q -pl ui-tests -am test -Dtest=${SE_TEST_FILTER} -Dsurefire.failIfNoSpecifiedTests=false`,
      { cwd: repo, shell: true, stdio: ['ignore', 'ignore', 'inherit'] },
    );
    invocationsMs.push(Math.round(performance.now() - start));

    if (!existsSync(reports)) throw new Error(`Run ${run + 1}: no Surefire reports in ${reports}`);
    for (const file of readdirSync(reports).filter((f) => /^TEST-.*\.xml$/.test(f))) {
      const xml = readFileSync(join(reports, file), 'utf8');
      // <testcase name="x" classname="a.b.LoginTests" time="1.234"> ... optional <failure>/<error>
      const cases = xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g);
      for (const c of cases) {
        const attrs = c[1] ?? '';
        const name = /\bname="([^"]+)"/.exec(attrs)?.[1];
        const cls = /\bclassname="([^"]+)"/.exec(attrs)?.[1]?.split('.').pop();
        const time = Number(/\btime="([^"]+)"/.exec(attrs)?.[1]?.replace(',', ''));
        const id = `${cls}.${name}`;
        if (!SCENARIOS.some((s) => s.selenium === id)) continue;
        const body = c[3] ?? '';
        samples.push({
          scenario: id,
          run,
          durationMs: Math.round(time * 1000),
          passed: !/<(failure|error|skipped)\b/.test(body),
        });
      }
    }
    console.error(`Selenium run ${run + 1}/${runs} done`);
  }
  save(SE_RUNS, { tool: 'selenium', date: today(), runs, invocationsMs, samples });
}

// ---------------------------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------------------------

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return NaN;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, i)] ?? NaN;
}

function report(): void {
  const pw = JSON.parse(readFileSync(PW_RUNS, 'utf8')) as RunFile;
  const se = JSON.parse(readFileSync(SE_RUNS, 'utf8')) as RunFile;
  const stats = (file: RunFile, scenario: string) => {
    const s = file.samples.filter((x) => x.scenario === scenario);
    return {
      median: percentile(
        s.map((x) => x.durationMs),
        50,
      ),
      p90: percentile(
        s.map((x) => x.durationMs),
        90,
      ),
      failed: s.filter((x) => !x.passed).length,
      max: Math.max(...s.map((x) => x.durationMs)),
      n: s.length,
    };
  };

  console.log(
    '| Scenario | Selenium median | Selenium p90 | Playwright median | Playwright p90 | Failed runs (Se / PW) |',
  );
  console.log('| --- | ---: | ---: | ---: | ---: | :---: |');
  let seSum = 0;
  let pwSum = 0;
  let seFail = 0;
  let pwFail = 0;
  for (const { selenium: id } of SCENARIOS) {
    const a = stats(se, id);
    const b = stats(pw, id);
    seSum += a.median;
    pwSum += b.median;
    seFail += a.failed;
    pwFail += b.failed;
    console.log(
      `| ${id} | ${a.median} ms | ${a.p90} ms | ${b.median} ms | ${b.p90} ms | ${a.failed}/${a.n} · ${b.failed}/${b.n} |`,
    );
  }
  console.log(
    `| **Sum of medians** | **${seSum} ms** | | **${pwSum} ms** | | **${seFail} · ${pwFail}** |`,
  );

  const median = (xs: number[]) => percentile(xs, 50);
  console.log(
    `\nSelenium: ${se.runs} runs on ${se.date}; median Maven invocation ${median(se.invocationsMs)} ms (incl. compile + JVM start).`,
  );
  console.log(
    `Playwright: ${pw.runs} runs on ${pw.date}; one invocation with --repeat-each, ${pw.invocationsMs[0]} ms in total.`,
  );
  const retried = pw.samples.filter((x) => (x.retries ?? 0) > 0);
  if (pw.samples.every((x) => x.retries === undefined)) {
    console.log('Playwright repeatUntil retries: not recorded in this data file (older script).');
  } else
    console.log(
      `Playwright repeatUntil retries: ${retried.length} of ${pw.samples.length} samples` +
        retried
          .map((x) => `\n  ${x.scenario} run ${x.run}: ${x.retries} retry, ${x.durationMs} ms`)
          .join(''),
    );
  for (const [name, file] of [
    ['Selenium', se],
    ['Playwright', pw],
  ] as const) {
    for (const { selenium: id } of SCENARIOS) {
      const st = stats(file, id);
      if (st.max > 3 * st.median) {
        console.log(`Outlier (${name}): ${id} max ${st.max} ms vs median ${st.median} ms`);
      }
    }
  }
  writeFileSync(
    join(DATA_DIR, 'summary.json'),
    JSON.stringify(
      SCENARIOS.map(({ selenium: id }) => ({
        scenario: id,
        selenium: stats(se, id),
        playwright: stats(pw, id),
      })),
      null,
      2,
    ) + '\n',
  );
}

// ---------------------------------------------------------------------------------------------

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function save(file: string, data: RunFile): void {
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  const failed = data.samples.filter((s) => !s.passed).length;
  console.log(`Written: ${file} (${data.samples.length} samples, ${failed} failed)`);
}

const [command, arg1, arg2] = process.argv.slice(2);
switch (command) {
  case 'loc':
    loc(arg1 ?? '../test-automation-framework');
    break;
  case 'playwright':
    playwright(Number(arg1 ?? 20));
    break;
  case 'selenium':
    await selenium(arg1 ?? '../test-automation-framework', Number(arg2 ?? 20));
    break;
  case 'report':
    report();
    break;
  default:
    console.error('Usage: node scripts/compare.mts <loc|playwright|selenium|report> [...]');
    process.exit(1);
}
