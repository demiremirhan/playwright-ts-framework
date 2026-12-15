/**
 * Harness for the healer experiment (phase 5). Protocol: experiments/healer/README.md.
 *
 *   node experiments/healer/lab.mts setup               clone + install the app (once)
 *   node experiments/healer/lab.mts apply <scenario>    reset the app and apply one scenario patch
 *   node experiments/healer/lab.mts serve               start the app on http://localhost:3000
 *   node experiments/healer/lab.mts check <scenario>    confirm the target spec fails before healing
 *   node experiments/healer/lab.mts record <scenario> <run>
 *                                                       save the healer's diff + result, restore the tests
 *   node experiments/healer/lab.mts discard             restore the tests without recording
 *   node experiments/healer/lab.mts batch [count] [ids] run the next <count> pending runs headless,
 *                                                       optionally only these scenarios (e.g. B1 V1)
 *                                                       (apply, check, healer session, record)
 *   node experiments/healer/lab.mts summary             list all recorded runs
 */
import { spawn, spawnSync, type ChildProcess, type SpawnSyncOptions } from 'node:child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const APP_REPO = 'https://github.com/saucelabs/sample-app-web.git';
/** Pinned app version: every run starts from exactly the same code. */
const APP_COMMIT = '57bb99cb6ed6c118ce8fe8aec596f479b4cecaba';
const APP_DIR = resolve('../healer-lab/sample-app-web');
const APP_URL = 'http://localhost:3000';
const HERE = 'experiments/healer';
const RESULTS = join(HERE, 'results');
/** Machine-specific files (gitignored). */
const LOCAL = join(HERE, '.local');
const RUNS_PER_SCENARIO = 3;
/** A healer session that runs longer than this is stopped and recorded as timed out. */
const SESSION_TIMEOUT_MS = 20 * 60 * 1000;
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

/** The fixed prompt (ADR-0005, decision 3). Same words for every run; only the spec changes. */
function prompt(specs: string[]): string {
  return `Use the playwright-test-healer agent to fix the failing tests in ${specs.join(', ')} (project chromium). The app under test runs at ${APP_URL}.`;
}

/**
 * Fixed permission policy for headless sessions (ADR-0006): edits and the Playwright MCP tools
 * are allowed, the shell is not. Nothing is asked, so no human can influence a run.
 */
const CLAUDE_ARGS = [
  '-p',
  '--output-format',
  'stream-json',
  '--verbose',
  '--strict-mcp-config',
  '--permission-mode',
  'acceptEdits',
  '--allowedTools',
  'mcp__playwright-test',
  '--disallowedTools',
  'Bash',
];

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

function applyScenario(id: string): void {
  must('git', ['checkout', '--quiet', '--', '.'], { cwd: APP_DIR });
  must('git', ['apply', `"${resolve(HERE, 'scenarios', `${id}.patch`)}"`], { cwd: APP_DIR });
}

function assertTestCodeClean(): void {
  if (must('git', ['status', '--porcelain', '--', ...TEST_CODE]).trim()) {
    throw new Error('Test code has uncommitted changes. Commit or restore them first.');
  }
}

function restoreTestCode(): void {
  must('git', ['reset', '--quiet', '--', ...TEST_CODE]);
  must('git', ['checkout', '--', ...TEST_CODE]);
  must('git', ['clean', '-fdq', '--', ...TEST_CODE]);
}

/** Facts about a headless session, read from its stream-json transcript. */
interface Session {
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  claudeCodeVersion: string;
  models: string[];
  mcpStatus: string;
  healerAgentUsed: boolean;
  toolCalls: Record<string, number>;
  numTurns: number | null;
  isError: boolean | null;
  /** API cost reported by Claude Code (ADR-0006: sessions are billed to an API key). */
  costUsd: number | null;
  finalAnswer: string;
}

function recordRun(id: string, runNo: number, session?: Session): boolean {
  const specs = scenario(id);
  const dir = join(RESULTS, id);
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
    session,
    classification: 'TODO',
    notes: '',
  };
  writeFileSync(join(dir, `run-${runNo}.diff`), diff);
  writeFileSync(join(dir, `run-${runNo}.json`), JSON.stringify(record, null, 2) + '\n');
  writeFileSync(join(dir, `run-${runNo}.log`), after.output);
  restoreTestCode();
  return after.passed;
}

/**
 * Next run without a recorded result: every scenario once (scenarios.md order), then every
 * scenario a second time, and so on — so a batch stopped by the usage limit leaves a balanced set.
 */
function nextPending(only: string[] = []): { id: string; runNo: number } | undefined {
  const ids = Object.keys(SCENARIOS).filter(
    (id) => only.length === 0 || only.some((o) => id.startsWith(`${o}-`) || id === o),
  );
  for (let runNo = 1; runNo <= RUNS_PER_SCENARIO; runNo++) {
    for (const id of ids) {
      if (!existsSync(join(RESULTS, id, `run-${runNo}.json`))) return { id, runNo };
    }
  }
  return undefined;
}

async function appIsUp(): Promise<boolean> {
  try {
    return (await fetch(APP_URL)).ok;
  } catch {
    return false;
  }
}

function killTree(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    process.kill(-child.pid, 'SIGTERM');
  }
}

async function startApp(): Promise<ChildProcess> {
  const child = spawn('npx', ['vite', '--port', '3000', '--strictPort'], {
    cwd: APP_DIR,
    shell: true,
    stdio: 'ignore',
    detached: process.platform !== 'win32',
  });
  for (let i = 0; i < 60; i++) {
    if (await appIsUp()) return child;
    await sleep(1000);
  }
  killTree(child);
  throw new Error(`The app did not start on ${APP_URL} within 60 s.`);
}

/**
 * Session settings: the healer must not see the experiment itself (scenario patch names describe
 * the injected bugs). Read rules also apply to Grep and Glob.
 */
function sessionSettings(): string {
  mkdirSync(LOCAL, { recursive: true });
  const file = join(LOCAL, 'settings.json');
  writeFileSync(
    file,
    JSON.stringify({ permissions: { deny: ['Read(./experiments/**)'] } }, null, 2),
  );
  return file;
}

/** MCP config for the session; on Windows npx must be started through cmd. */
function mcpConfig(): string {
  mkdirSync(LOCAL, { recursive: true });
  const file = join(LOCAL, 'mcp.json');
  const server =
    process.platform === 'win32'
      ? { command: 'cmd', args: ['/c', 'npx', 'playwright', 'run-test-mcp-server'] }
      : { command: 'npx', args: ['playwright', 'run-test-mcp-server'] };
  writeFileSync(file, JSON.stringify({ mcpServers: { 'playwright-test': server } }, null, 2));
  return file;
}

interface StreamEvent {
  type?: string;
  subtype?: string;
  model?: string;
  claude_code_version?: string;
  mcp_servers?: { name: string; status: string }[];
  message?: { model?: string; content?: { type: string; name?: string; input?: unknown }[] };
  is_error?: boolean;
  num_turns?: number;
  total_cost_usd?: number;
  result?: string;
}

/** Runs one headless healer session; the full transcript goes next to the run's results. */
async function runHealer(id: string, runNo: number): Promise<Session> {
  const dir = join(RESULTS, id);
  mkdirSync(dir, { recursive: true });
  const transcript = join(dir, `run-${runNo}.transcript.jsonl`);
  const out = createWriteStream(transcript);
  const started = Date.now();
  const child = spawn(
    'claude',
    [...CLAUDE_ARGS, '--mcp-config', `"${mcpConfig()}"`, '--settings', `"${sessionSettings()}"`],
    {
      shell: true,
      env: { ...process.env, BASE_URL: APP_URL },
      stdio: ['pipe', 'pipe', 'inherit'],
      detached: process.platform !== 'win32',
    },
  );
  child.stdin?.end(prompt(scenario(id)));

  const session: Session = {
    exitCode: null,
    timedOut: false,
    durationMs: 0,
    claudeCodeVersion: '',
    models: [],
    mcpStatus: 'unknown',
    healerAgentUsed: false,
    toolCalls: {},
    numTurns: null,
    isError: null,
    costUsd: null,
    finalAnswer: '',
  };
  const models = new Set<string>();
  let buffer = '';
  const onLine = (line: string) => {
    if (!line.trim()) return;
    let e: StreamEvent;
    try {
      e = JSON.parse(line) as StreamEvent;
    } catch {
      return;
    }
    if (e.type === 'system' && e.subtype === 'init') {
      session.claudeCodeVersion = e.claude_code_version ?? '';
      if (e.model) models.add(e.model);
      session.mcpStatus =
        e.mcp_servers?.find((s) => s.name === 'playwright-test')?.status ?? 'missing';
    }
    if (e.message?.model) models.add(e.message.model);
    for (const c of e.message?.content ?? []) {
      if (c.type !== 'tool_use' || !c.name) continue;
      session.toolCalls[c.name] = (session.toolCalls[c.name] ?? 0) + 1;
      if (JSON.stringify(c.input ?? {}).includes('playwright-test-healer')) {
        session.healerAgentUsed = true;
      }
      const elapsed = Math.round((Date.now() - started) / 1000);
      console.log(`  [${elapsed}s] ${c.name}`);
    }
    if (e.type === 'result') {
      session.isError = e.is_error ?? null;
      session.numTurns = e.num_turns ?? null;
      session.costUsd = e.total_cost_usd ?? null;
      session.finalAnswer = e.result ?? '';
    }
  };
  child.stdout?.on('data', (chunk: Buffer) => {
    out.write(chunk);
    buffer += chunk.toString('utf8');
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    lines.forEach(onLine);
  });
  const timer = setTimeout(() => {
    session.timedOut = true;
    killTree(child);
  }, SESSION_TIMEOUT_MS);
  session.exitCode = await new Promise<number | null>((done) => child.on('close', done));
  clearTimeout(timer);
  onLine(buffer);
  out.end();
  session.durationMs = Date.now() - started;
  session.models = [...models];
  return session;
}

/** Reason why a session says nothing about the healer (setup or quota problem), if any. */
function invalidReason(s: Session): string | undefined {
  if (!s.claudeCodeVersion)
    return `claude did not start (exit ${s.exitCode}). Is Claude Code installed?`;
  if (s.mcpStatus !== 'connected') return `MCP server playwright-test is "${s.mcpStatus}".`;
  if (s.timedOut) return undefined;
  if (s.isError === null) return `claude exited with ${s.exitCode} without a result.`;
  if (s.isError && Object.keys(s.toolCalls).length === 0) {
    return `claude returned an error before using any tool: ${s.finalAnswer.slice(0, 300)}`;
  }
  return undefined;
}

const [command, id, runArg, ...rest] = process.argv.slice(2);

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
    applyScenario(id ?? '');
    console.log(`Applied ${id}. The dev server reloads by itself if it is running.`);
    break;
  }
  case 'serve': {
    run('npx', ['vite', '--port', '3000', '--strictPort'], {
      cwd: APP_DIR,
      stdio: 'inherit',
    });
    break;
  }
  case 'check': {
    const specs = scenario(id);
    assertTestCodeClean();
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
    scenario(id);
    const runNo = Number(runArg);
    if (!Number.isInteger(runNo) || runNo < 1) throw new Error('Run number must be 1, 2, 3, ...');
    const passed = recordRun(id ?? '', runNo);
    console.log(
      `Recorded ${join(RESULTS, id ?? '')}/run-${runNo}.*  (specs ${passed ? 'PASS' : 'FAIL'} after healing).`,
    );
    console.log('Test code restored. Next: apply the next scenario or start the next run.');
    break;
  }
  case 'discard': {
    restoreTestCode();
    console.log('Test code restored; nothing recorded.');
    break;
  }
  case 'batch': {
    const count = id === undefined ? RUNS_PER_SCENARIO * Object.keys(SCENARIOS).length : Number(id);
    if (!Number.isInteger(count) || count < 1) throw new Error('Count must be 1, 2, 3, ...');
    const only = [runArg, ...rest].filter((x): x is string => Boolean(x));
    assertTestCodeClean();
    const app = (await appIsUp()) ? undefined : await startApp();
    try {
      for (let i = 1; i <= count; i++) {
        const next = nextPending(only);
        if (!next) {
          console.log('All runs are recorded. Next: node experiments/healer/lab.mts summary');
          break;
        }
        const { id: sid, runNo } = next;
        const specs = scenario(sid);
        console.log(
          `\n=== ${i}/${count}: ${sid} run ${runNo} (${new Date().toLocaleTimeString()})`,
        );
        applyScenario(sid);
        await sleep(2000);
        if (runSpecs(specs).passed) {
          throw new Error(`NOT READY: ${specs.join(', ')} passes with ${sid} applied.`);
        }
        console.log(`  READY: ${specs.join(', ')} fails. Healer session started.`);
        const session = await runHealer(sid, runNo);
        const invalid = invalidReason(session);
        if (invalid) {
          restoreTestCode();
          console.error(`  STOPPED, run not recorded: ${invalid}`);
          console.error(
            '  Fix the cause (or wait for the usage limit to reset), then start the batch again.',
          );
          process.exitCode = 1;
          break;
        }
        const passed = recordRun(sid, runNo, session);
        const minutes = (session.durationMs / 60000).toFixed(1);
        console.log(
          `  Recorded: specs ${passed ? 'PASS' : 'FAIL'} after healing, ${minutes} min, $${session.costUsd?.toFixed(2) ?? '?'}${session.timedOut ? ', TIMED OUT' : ''}.`,
        );
      }
    } finally {
      if (app) killTree(app);
      must('git', ['checkout', '--quiet', '--', '.'], { cwd: APP_DIR });
    }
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
