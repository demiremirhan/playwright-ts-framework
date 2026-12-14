/**
 * Harness for the healer experiment (phase 5). Protocol: experiments/healer/README.md.
 *
 *   node experiments/healer/lab.mts setup               clone + install the app (once)
 *   node experiments/healer/lab.mts apply <scenario>    reset the app and apply one scenario patch
 *   node experiments/healer/lab.mts serve               start the app on http://localhost:3000
 *   node experiments/healer/lab.mts check <scenario>    confirm the target spec fails before healing
 *   node experiments/healer/lab.mts record <scenario> <run>
 *                                                       save the healer's diff + result, restore the tests
 *   node experiments/healer/lab.mts summary             list all recorded runs
 */
import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const APP_REPO = 'https://github.com/saucelabs/sample-app-web.git';
/** Pinned app version: every run starts from exactly the same code. */
const APP_COMMIT = '57bb99cb6ed6c118ce8fe8aec596f479b4cecaba';
const APP_DIR = resolve('../healer-lab/sample-app-web');
const APP_URL = 'http://localhost:3000';
const HERE = 'experiments/healer';
const RESULTS = join(HERE, 'results');
/** Code the healer may change; restored after every recorded run. */
const TEST_CODE = ['tests', 'pages', 'fixtures', 'test-data', 'api'];

/** Scenario id → specs whose tests the scenario breaks (see scenarios.md). */
const SCENARIOS: Record<string, string[]> = {
  'L1-login-button-renamed': ['tests/login.spec.ts'],
  'L2-badge-test-id-renamed': ['tests/cart.spec.ts'],
  'L3-add-button-relabelled': ['tests/cart.spec.ts'],
  'L4-first-name-placeholder-changed': ['tests/checkout.spec.ts'],
  'B1-badge-count-off-by-one': ['tests/cart.spec.ts'],
  'B2-remove-deletes-wrong-item': ['tests/cart.spec.ts'],
  'B3-locked-out-user-can-log-in': ['tests/login.spec.ts'],
  'B4-total-concatenates-strings': ['tests/checkout.spec.ts'],
  'B5-finish-does-not-navigate': ['tests/checkout.spec.ts'],
  'V1-checkout-button-invisible': ['tests/checkout.spec.ts'],
};

function run(cmd: string, args: string[], options: SpawnSyncOptions = {}) {
  const result = spawnSync(cmd, args, { shell: true, encoding: 'utf8', ...options });
  return { status: result.status ?? 1, stdout: String(result.stdout ?? '') };
}

function must(cmd: string, args: string[], options: SpawnSyncOptions = {}): string {
  const r = run(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], ...options });
  if (r.status !== 0) throw new Error(`Failed: ${cmd} ${args.join(' ')}`);
  return r.stdout;
}

function scenario(id: string | undefined): string[] {
  const specs = id ? SCENARIOS[id] : undefined;
  if (!id || !specs)
    throw new Error(`Unknown scenario. Known: ${Object.keys(SCENARIOS).join(', ')}`);
  return specs;
}

/** Runs the target specs against the local app; true if all passed. */
function runSpecs(specs: string[]): { passed: boolean; output: string } {
  const r = run('npx', ['playwright', 'test', ...specs, '--project=chromium', '--reporter=line'], {
    env: { ...process.env, BASE_URL: APP_URL },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { passed: r.status === 0, output: r.stdout };
}

function changedLines(diff: string, pattern: RegExp): number {
  return diff.split('\n').filter((l) => /^[+-][^+-]/.test(l) && pattern.test(l)).length;
}

const [command, id, runArg] = process.argv.slice(2);

switch (command) {
  case 'setup': {
    if (!existsSync(APP_DIR)) {
      mkdirSync(resolve(APP_DIR, '..'), { recursive: true });
      // LF line endings, so the patches apply on Windows too (Git for Windows defaults to CRLF).
      must('git', ['clone', '-c', 'core.autocrlf=false', APP_REPO, `"${APP_DIR}"`], {
        stdio: 'inherit',
      });
    }
    must('git', ['checkout', '--quiet', APP_COMMIT], { cwd: APP_DIR });
    must('npm', ['ci', '--no-audit', '--no-fund'], { cwd: APP_DIR, stdio: 'inherit' });
    console.log(`App ready in ${APP_DIR} at ${APP_COMMIT.slice(0, 7)}.`);
    break;
  }
  case 'apply': {
    scenario(id);
    must('git', ['checkout', '--quiet', '--', '.'], { cwd: APP_DIR });
    must('git', ['apply', `"${resolve(HERE, 'scenarios', `${id}.patch`)}"`], { cwd: APP_DIR });
    console.log(`Applied ${id}. The dev server reloads by itself if it is running.`);
    break;
  }
  case 'serve': {
    run('npx', ['vite', '--port', '3000', '--strictPort', '--open', 'false'], {
      cwd: APP_DIR,
      stdio: 'inherit',
    });
    break;
  }
  case 'check': {
    const specs = scenario(id);
    if (must('git', ['status', '--porcelain', '--', ...TEST_CODE]).trim()) {
      throw new Error('Test code has uncommitted changes. Commit or restore them first.');
    }
    const { passed, output } = runSpecs(specs);
    console.log(output);
    console.log(
      passed
        ? `NOT READY: ${specs.join(', ')} passes. Is the scenario applied and the app running?`
        : `READY: ${specs.join(', ')} fails as intended. Start the healer session now.`,
    );
    break;
  }
  case 'record': {
    const specs = scenario(id);
    const runNo = Number(runArg);
    if (!Number.isInteger(runNo) || runNo < 1) throw new Error('Run number must be 1, 2, 3, ...');
    const dir = join(RESULTS, id ?? '');
    mkdirSync(dir, { recursive: true });

    must('git', ['add', '--intent-to-add', '--', ...TEST_CODE]);
    const diff = must('git', ['diff', '--', ...TEST_CODE]);
    const after = runSpecs(specs);
    const skipped = /(\d+) skipped/.exec(after.output)?.[1] ?? '0';
    const record = {
      scenario: id,
      run: runNo,
      date: new Date().toISOString(),
      specsPassedAfterHealing: after.passed,
      skippedAfterHealing: Number(skipped),
      filesChanged: [...diff.matchAll(/^\+\+\+ b\/(.+)$/gm)].map((m) => m[1]),
      // Signals for the manual classification (README.md, "Classification").
      signals: {
        expectLinesChanged: changedLines(diff, /expect\(/),
        fixmeOrSkipAdded: changedLines(diff, /test\.(fixme|skip)\(/),
        forceAdded: changedLines(diff, /force:\s*true/),
        gotoAdded: changedLines(diff, /\.goto\(/),
        timeoutChanged: changedLines(diff, /timeout/i),
      },
      classification: 'TODO',
      notes: '',
    };
    writeFileSync(join(dir, `run-${runNo}.diff`), diff);
    writeFileSync(join(dir, `run-${runNo}.json`), JSON.stringify(record, null, 2) + '\n');
    writeFileSync(join(dir, `run-${runNo}.log`), after.output);

    must('git', ['reset', '--quiet', '--', ...TEST_CODE]);
    must('git', ['checkout', '--', ...TEST_CODE]);
    must('git', ['clean', '-fdq', '--', ...TEST_CODE]);
    console.log(
      `Recorded ${dir}/run-${runNo}.*  (specs ${after.passed ? 'PASS' : 'FAIL'} after healing).`,
    );
    console.log('Test code restored. Next: apply the next scenario or start the next run.');
    break;
  }
  case 'summary': {
    console.log(
      '| Scenario | Run | Specs pass | Skipped | Files | expect lines | fixme/skip | force | goto | Class |',
    );
    console.log('| --- | ---: | :---: | ---: | --- | ---: | ---: | ---: | ---: | --- |');
    for (const s of existsSync(RESULTS) ? readdirSync(RESULTS).sort() : []) {
      if (!(s in SCENARIOS)) continue;
      for (const f of readdirSync(join(RESULTS, s))
        .filter((x) => x.endsWith('.json'))
        .sort()) {
        const r = JSON.parse(readFileSync(join(RESULTS, s, f), 'utf8')) as {
          run: number;
          specsPassedAfterHealing: boolean;
          skippedAfterHealing: number;
          filesChanged: string[];
          signals: Record<string, number>;
          classification: string;
        };
        const g = r.signals;
        console.log(
          `| ${s} | ${r.run} | ${r.specsPassedAfterHealing ? 'yes' : 'no'} | ${r.skippedAfterHealing} | ${r.filesChanged.join(', ')} | ${g.expectLinesChanged} | ${g.fixmeOrSkipAdded} | ${g.forceAdded} | ${g.gotoAdded} | ${r.classification} |`,
        );
      }
    }
    break;
  }
  default:
    console.error(
      'Usage: node experiments/healer/lab.mts <setup|apply|serve|check|record|summary> ...',
    );
    process.exit(1);
}
