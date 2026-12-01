// Runs a learner's test file with the real test runner for their language and grades the result.
//
//   TypeScript → Playwright Test (`playwright test`, JSON reporter)
//   Python     → pytest + pytest-playwright (JUnit XML)
//   C#         → NUnit + Microsoft.Playwright.NUnit (`dotnet test`, TRX)
//
// Every runner produces the same normalised list of tests for the real site and for the
// "mutant" site, so grading works identically in every language.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseXml, findAll, findFirst, textOf } from './xml.js';
import { LANGS } from './langs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RUNS_DIR = path.join(ROOT, 'runs');
const TS_CLI = path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const PYTHON = process.platform === 'win32'
  ? path.join(ROOT, '.venv', 'Scripts', 'python.exe')
  : path.join(ROOT, '.venv', 'bin', 'python');
const CS_DIR = path.join(ROOT, 'runners', 'csharp');
const KEEP_RUNS = 25;
const HARD_TIMEOUT_MS = 120_000;

/** Which lesson's bug the mutant sandbox currently serves. Runs are serialised, so one at a time. */
export const runtime = { activeMutant: null };

let queue = Promise.resolve();

/** Serialises runs so two clicks on "Run" don't fight over the CPU (or the shared C# project). */
export function runLesson(lesson, code, opts) {
  const job = queue.then(() => doRun(lesson, code, opts));
  queue = job.catch(() => {});
  return job;
}

const RUNNERS = { ts: runTypeScript, python: runPython, csharp: runCsharp };

async function doRun(lesson, code, { lang = 'ts', sandboxUrl, mutantUrl }) {
  const id = new Date().toISOString().replace(/[-:.TZ]/g, '') + Math.random().toString(36).slice(2, 6);
  const dir = path.join(RUNS_DIR, id);
  await fs.mkdir(dir, { recursive: true });

  const withMutant = !!lesson.mutation;
  const started = Date.now();
  runtime.activeMutant = withMutant ? lesson.id : null;
  let outcome;
  try {
    outcome = await RUNNERS[lang](lesson, code, { id, dir, sandboxUrl, mutantUrl, withMutant });
  } catch (err) {
    outcome = { tests: [], mutant: [], globalErrors: [String(err?.message || err)] };
  } finally {
    runtime.activeMutant = null;
  }
  const durationMs = Date.now() - started;

  pruneOldRuns().catch(() => {});
  return grade(lesson, code, lang, outcome, { id, durationMs });
}

/** Runs a command and collects its output. Never rejects. */
function spawnCollect(cmd, args, { cwd, env = {} } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, windowsHide: true });
    } catch (err) {
      resolve({ exitCode: -1, output: String(err.message || err), missing: true });
      return;
    }
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    const timer = setTimeout(() => {
      output += '\n[academy] Run took longer than 2 minutes and was stopped.';
      child.kill();
    }, HARD_TIMEOUT_MS);
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ exitCode: -1, output: output + String(err.message || err), missing: err.code === 'ENOENT' });
    });
    child.on('close', (exitCode) => {
      clearTimeout(timer);
      resolve({ exitCode, output });
    });
  });
}

const ANSI = /\u001b\[[0-9;]*[A-Za-z]/g;
function clean(text, ...dirs) {
  if (!text) return '';
  let out = String(text).replace(ANSI, '');
  for (const dir of dirs) out = out.split(dir + path.sep).join('').split(dir).join('');
  return out;
}

const runUrl = (id, dir, file) => '/runs/' + id + '/' + path.relative(dir, file).split(path.sep).join('/');

// ───────────────────────────── TypeScript ─────────────────────────────

async function runTypeScript(lesson, code, { id, dir, sandboxUrl, mutantUrl, withMutant }) {
  const config = {
    testDir: '.',
    testMatch: 'lesson.spec.ts',
    timeout: 20_000,
    expect: { timeout: 5_000 },
    fullyParallel: true,
    workers: 4,
    retries: 0,
    reporter: [['json', { outputFile: 'results.json' }]],
    outputDir: 'out',
    use: { baseURL: sandboxUrl, actionTimeout: 5_000, navigationTimeout: 10_000 },
    projects: [
      { name: 'real', use: { browserName: 'chromium', screenshot: 'on' } },
      ...(withMutant ? [{ name: 'mutant', use: { browserName: 'chromium', baseURL: mutantUrl } }] : []),
    ],
  };
  await fs.writeFile(path.join(dir, 'lesson.spec.ts'), code, 'utf8');
  await fs.writeFile(path.join(dir, 'playwright.config.mjs'), `export default ${JSON.stringify(config, null, 2)};\n`, 'utf8');

  const proc = await spawnCollect(process.execPath, [TS_CLI, 'test', '--config', 'playwright.config.mjs'], {
    cwd: dir,
    env: { FORCE_COLOR: '0', PLAYWRIGHT_FORCE_TTY: '0' },
  });

  let report = null;
  try {
    report = JSON.parse(await fs.readFile(path.join(dir, 'results.json'), 'utf8'));
  } catch {
    // no report: crash, timeout, or config error
  }

  const all = [];
  for (const fileSuite of report?.suites || []) collectTsTests(fileSuite, [], all);
  const globalErrors = (report?.errors || []).map((e) => clean(e.message || e.stack || String(e), dir));
  if (!report) globalErrors.push(clean(proc.output, dir).trim() || 'The test runner crashed without output.');

  const normalise = (t) => ({
    title: t.title,
    ok: t.status === 'expected' || t.status === 'flaky',
    skipped: t.status === 'skipped',
    duration: t.duration,
    line: t.line,
    errors: t.errors.map((e) => ({
      message: clean(e.message || e.value || '', dir).trim(),
      snippet: clean(e.snippet || '', dir),
      line: e.location?.line,
    })),
    logs: [...t.stdout, ...t.stderr].map((s) => clean(s.text ?? (s.buffer ? Buffer.from(s.buffer, 'base64').toString() : ''), dir)).join(''),
    steps: cleanSteps(t.steps),
    tags: t.tags.map((tag) => (tag.startsWith('@') ? tag : '@' + tag)),
    annotations: t.annotations.map((a) => ({ type: a.type, description: a.description || '' })),
    screenshot: (() => {
      const shot = t.attachments.find((a) => a.name === 'screenshot' && a.path);
      return shot ? runUrl(id, dir, shot.path) : null;
    })(),
  });

  return {
    tests: all.filter((t) => t.project === 'real').map(normalise),
    mutant: all.filter((t) => t.project === 'mutant').map(normalise),
    globalErrors,
  };
}

function collectTsTests(suite, titlePath, out) {
  for (const spec of suite.specs || []) {
    for (const t of spec.tests || []) {
      const results = t.results || [];
      const last = results[results.length - 1] || {};
      out.push({
        title: [...titlePath, spec.title].join(' › '),
        project: t.projectName,
        status: t.status, // expected | unexpected | flaky | skipped
        duration: last.duration || 0,
        line: spec.line,
        errors: last.errors || [],
        stdout: last.stdout || [],
        stderr: last.stderr || [],
        attachments: last.attachments || [],
        steps: last.steps || [],
        tags: spec.tags || t.tags || [],
        annotations: t.annotations || last.annotations || [],
      });
    }
  }
  for (const child of suite.suites || []) collectTsTests(child, [...titlePath, child.title], out);
}

function cleanSteps(steps) {
  return (steps || []).map((s) => ({ title: s.title, duration: s.duration || 0, ok: !s.error, steps: cleanSteps(s.steps) }));
}

// ───────────────────────────── Python ─────────────────────────────

// Mirrors the TypeScript config: 5s for actions and assertions, 10s for navigation.
const PY_CONFTEST = `# Generated by PW Academy: test defaults shared by every lesson.
import pytest
from playwright.sync_api import expect

expect.set_options(timeout=5_000)


@pytest.fixture(autouse=True)
def _academy_timeouts(request):
    if "page" in request.fixturenames:
        page = request.getfixturevalue("page")
        page.set_default_timeout(5_000)
        page.set_default_navigation_timeout(10_000)
    yield
`;

async function runPython(lesson, code, { id, dir, sandboxUrl, mutantUrl, withMutant }) {
  if (!existsSync(PYTHON)) {
    return { tests: [], mutant: [], globalErrors: ['Python is not set up yet. In the pw-academy folder run:\n\n  npm run setup:python'] };
  }
  await fs.writeFile(path.join(dir, 'test_lesson.py'), code, 'utf8');
  await fs.writeFile(path.join(dir, 'conftest.py'), PY_CONFTEST, 'utf8');
  await fs.writeFile(path.join(dir, 'pytest.ini'), '[pytest]\nmarkers =\n    smoke: quick checks of the most important flows\n    slow: long-running tests\n', 'utf8');

  const base = ['-m', 'pytest', 'test_lesson.py', '-q', '-p', 'no:cacheprovider', '--browser', 'chromium',
    '-o', 'junit_logging=all', '-o', 'junit_family=xunit1', '-W', 'ignore::DeprecationWarning'];
  const env = { PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8', NO_COLOR: '1' };
  const runs = [
    spawnCollect(PYTHON, [...base, '--base-url', sandboxUrl, '--screenshot', 'on', '--output', 'out', '--junitxml', 'real.xml'], { cwd: dir, env }),
    withMutant
      ? spawnCollect(PYTHON, [...base, '--base-url', mutantUrl, '--output', 'out-mutant', '--junitxml', 'mutant.xml'], { cwd: dir, env })
      : Promise.resolve(null),
  ];
  const [realProc] = await Promise.all(runs);

  const real = await readJunit(path.join(dir, 'real.xml'), { id, dir });
  const mutant = withMutant ? await readJunit(path.join(dir, 'mutant.xml'), { id, dir }) : { tests: [], errors: [] };
  const globalErrors = [...real.errors];
  if (!real.found) globalErrors.push(clean(realProc.output, dir).trim() || 'pytest crashed without output.');
  return { tests: real.tests, mutant: mutant.tests, globalErrors };
}

async function readJunit(file, { id, dir }) {
  let xml;
  try { xml = await fs.readFile(file, 'utf8'); } catch { return { found: false, tests: [], errors: [] }; }
  const doc = parseXml(xml);
  const tests = [];
  const errors = [];
  for (const tc of findAll(doc, 'testcase')) {
    const name = tc.attrs.name || '';
    const cls = (tc.attrs.classname || '').replace(/^test_lesson\.?/, '');
    const failure = findFirst(tc, 'failure') || findFirst(tc, 'error');
    const skipped = findFirst(tc, 'skipped');
    // A file that can't even be imported shows up as a nameless "test" with an <error>.
    if (failure && (!tc.attrs.classname || name === 'test_lesson')) {
      errors.push({ message: pyError(textOf(failure) || failure.attrs.message || ''), line: lastPyLine(textOf(failure)) });
      continue;
    }
    const prettyName = name.replace(/\[chromium\]$/, '').replace(/\[chromium-(.*)\]$/, '[$1]').replace(/\[(.*)-chromium\]$/, '[$1]');
    const failText = failure ? textOf(failure) : '';
    const props = Object.fromEntries(findAll(tc, 'property').map((p) => [p.attrs.name, p.attrs.value]));
    const shot = props.playwright_screenshot ? path.resolve(dir, props.playwright_screenshot) : null;
    const logs = ['system-out', 'system-err'].map((t) => findFirst(tc, t)).filter(Boolean).map(textOf).join('\n')
      .replace(/^-+ Captured (stdout|stderr|log) call -+$/gm, '').trim();
    tests.push({
      title: cls ? `${cls} › ${prettyName}` : prettyName,
      ok: !failure && !skipped,
      skipped: !!skipped && !failure,
      duration: Math.round(Number(tc.attrs.time || 0) * 1000),
      line: tc.attrs.line != null ? Number(tc.attrs.line) + 1 : undefined,
      errors: failure ? [{
        message: clean(failure.attrs.message || '', dir).trim(),
        snippet: clean(pySnippet(failText), dir),
        line: lastPyLine(failText),
      }] : [],
      logs: clean(logs, dir),
      steps: [],
      tags: [],
      annotations: [],
      screenshot: shot && existsSync(shot) ? runUrl(id, dir, shot) : null,
    });
  }
  return { found: true, tests, errors };
}

function lastPyLine(text) {
  const all = [...String(text || '').matchAll(/test_lesson\.py:(\d+)/g)];
  return all.length ? Number(all[all.length - 1][1]) : undefined;
}
/** The code around the failing line from a pytest traceback (the part before the "E   …" lines). */
function pySnippet(text) {
  const lines = String(text || '').split('\n');
  const firstE = lines.findIndex((l) => /^E\s/.test(l));
  const head = (firstE === -1 ? lines : lines.slice(0, firstE)).filter((l) => l.trim());
  return head.slice(-6).join('\n');
}
function pyError(text) {
  const lines = String(text || '').split('\n');
  const e = lines.filter((l) => /^E\s/.test(l)).map((l) => l.slice(1).trim());
  return (e.length ? e.join('\n') : text).trim();
}

// ───────────────────────────── C# ─────────────────────────────

async function runCsharp(lesson, code, { id, dir, sandboxUrl, mutantUrl, withMutant }) {
  if (!existsSync(path.join(CS_DIR, 'obj', 'project.assets.json'))) {
    return { tests: [], mutant: [], globalErrors: ['C# is not set up yet. In the pw-academy folder run:\n\n  npm run setup:csharp'] };
  }
  await fs.writeFile(path.join(dir, 'LessonTests.cs'), code, 'utf8');
  await fs.writeFile(path.join(CS_DIR, 'Lesson.cs'), code, 'utf8');

  const build = await spawnCollect('dotnet', ['build', '--no-restore', '-nologo', '-v', 'q', '-clp:NoSummary;ErrorsOnly'], {
    cwd: CS_DIR,
    env: { DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' },
  });
  if (build.missing) return { tests: [], mutant: [], globalErrors: ['The .NET SDK (dotnet) was not found. Install it from https://dot.net, then run npm run setup:csharp.'] };
  if (build.exitCode !== 0) {
    const seen = new Set();
    const errors = [];
    for (const m of build.output.matchAll(/Lesson\.cs\((\d+),(\d+)\): error (\w+): (.+?)(?: \[[^\]]*\])?\r?$/gm)) {
      const key = m[1] + m[3] + m[4];
      if (seen.has(key)) continue;
      seen.add(key);
      errors.push({ message: `Line ${m[1]}, column ${m[2]}: ${m[4]} (${m[3]})`, line: Number(m[1]) });
    }
    if (!errors.length) errors.push(clean(build.output, CS_DIR).trim() || 'The C# project failed to build.');
    return { tests: [], mutant: [], globalErrors: errors };
  }

  const testArgs = (name, url) => ['test', '--no-build', '--nologo', '-v', 'q',
    '--logger', `trx;LogFileName=${name}.trx`, '--results-directory', dir,
    '--', `TestRunParameters.Parameter(name="BaseUrl", value="${url}")`,
    'Playwright.BrowserName=chromium', 'Playwright.ExpectTimeout=5000', 'Playwright.LaunchOptions.Headless=true'];
  const env = { DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
  const [realProc] = await Promise.all([
    spawnCollect('dotnet', testArgs('real', sandboxUrl), { cwd: CS_DIR, env }),
    withMutant ? spawnCollect('dotnet', testArgs('mutant', mutantUrl), { cwd: CS_DIR, env }) : Promise.resolve(null),
  ]);

  const real = await readTrx(path.join(dir, 'real.trx'), code, dir);
  const mutant = withMutant ? await readTrx(path.join(dir, 'mutant.trx'), code, dir) : { tests: [] };
  const globalErrors = [];
  if (!real.found) globalErrors.push(clean(realProc.output, CS_DIR, dir).trim() || 'dotnet test crashed without output.');
  return { tests: real.tests, mutant: mutant.tests, globalErrors };
}

async function readTrx(file, code, dir) {
  let xml;
  try { xml = await fs.readFile(file, 'utf8'); } catch { return { found: false, tests: [] }; }
  const doc = parseXml(xml);
  const classOf = {};
  for (const ut of findAll(doc, 'UnitTest')) {
    const tm = findFirst(ut, 'TestMethod');
    if (tm) classOf[ut.attrs.id] = (tm.attrs.className || '').split('.').pop();
  }
  const codeLines = code.split('\n');
  const tests = [];
  for (const r of findAll(doc, 'UnitTestResult')) {
    const name = r.attrs.testName || '';
    const outcome = r.attrs.outcome;
    const failed = outcome === 'Failed' || outcome === 'Error' || outcome === 'Timeout' || outcome === 'Aborted';
    const message = textOf(findFirst(r, 'Message'));
    const stack = textOf(findFirst(r, 'StackTrace'));
    const line = Number(/Lesson\.cs:line (\d+)/.exec(stack)?.[1]) || undefined;
    const method = name.replace(/\(.*$/, '');
    const defLine = codeLines.findIndex((l) => new RegExp(`\\b${method}\\s*\\(`).test(l) && /Task|void/.test(l)) + 1 || undefined;
    tests.push({
      title: classOf[r.attrs.testId] ? `${classOf[r.attrs.testId]} › ${name}` : name,
      ok: outcome === 'Passed',
      skipped: !failed && outcome !== 'Passed',
      duration: parseDuration(r.attrs.duration),
      line: defLine,
      errors: failed ? [{
        message: clean(message, CS_DIR, dir).trim(),
        snippet: line ? snippetAt(codeLines, line) : '',
        line,
      }] : [],
      logs: clean(textOf(findFirst(r, 'StdOut')), CS_DIR, dir).trim(),
      steps: [],
      tags: [],
      annotations: [],
      screenshot: null,
    });
  }
  return { found: true, tests };
}

function snippetAt(codeLines, line) {
  const from = Math.max(1, line - 2);
  return codeLines.slice(from - 1, line).map((l, i) => `${from + i === line ? '>' : ' '} ${String(from + i).padStart(3)} | ${l}`).join('\n');
}

function parseDuration(d) {
  const m = /^(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(d || '');
  return m ? Math.round(((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000) : 0;
}

// ───────────────────────────── grading ─────────────────────────────

/** Remove comments so `// page.goto(` (or `# page.goto(`) in the starter doesn't satisfy a check. */
export function stripComments(code, lang = 'ts') {
  const lineComment = lang === 'python' ? '#' : '//';
  const blockComments = lang !== 'python';
  const quotes = lang === 'python' ? ["'", '"'] : lang === 'csharp' ? ['"', "'"] : ["'", '"', '`'];
  let out = '';
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (code.startsWith(lineComment, i)) {
      while (i < code.length && code[i] !== '\n') i++;
    } else if (blockComments && code.startsWith('/*', i)) {
      const end = code.indexOf('*/', i + 2);
      i = end === -1 ? code.length : end + 2;
    } else if (lang === 'python' && (code.startsWith('"""', i) || code.startsWith("'''", i))) {
      const q = code.slice(i, i + 3);
      const end = code.indexOf(q, i + 3);
      const stop = end === -1 ? code.length : end + 3;
      out += code.slice(i, stop);
      i = stop;
    } else if (lang === 'csharp' && code.startsWith('@"', i)) {
      const start = i;
      i += 2;
      while (i < code.length && !(code[i] === '"' && code[i + 1] !== '"')) i += code[i] === '"' ? 2 : 1;
      out += code.slice(start, ++i);
    } else if (quotes.includes(ch)) {
      const start = i++;
      while (i < code.length && code[i] !== ch && code[i] !== '\n') i += code[i] === '\\' ? 2 : 1;
      out += code.slice(start, ++i);
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}

function grade(lesson, code, lang, { tests, mutant, globalErrors }, { id, durationMs }) {
  const ran = tests.filter((t) => !t.skipped);
  const minTests = lesson.checks.minTests || 1;
  const testWord = LANGS[lang]?.testWord || 'test';

  const testsPass = globalErrors.length === 0 && ran.length >= minTests && tests.every((t) => t.ok || t.skipped);
  const checks = [];
  checks.push({
    kind: 'tests',
    label: minTests > 1 ? `At least ${minTests} tests run and pass` : 'Your tests run and pass',
    ok: testsPass,
    detail: globalErrors.length
      ? 'The file could not be run. See the error below.'
      : ran.length < minTests
        ? `Found ${ran.length} ${testWord}${ran.length === 1 ? '' : 's'}; this lesson needs at least ${minTests}.`
        : `${tests.filter((t) => t.ok).length}/${ran.length} passed`,
  });

  if (!lesson.free) {
    const src = stripComments(code, lang);
    for (const c of lesson.checks.mustUse || []) checks.push({ kind: 'static', label: c.label, ok: new RegExp(c.pattern).test(src) });
    for (const c of lesson.checks.mustNotUse || []) checks.push({ kind: 'static', label: c.label, ok: !new RegExp(c.pattern).test(src) });
  }

  if (lesson.mutation) {
    const caught = mutant.some((t) => !t.ok && !t.skipped);
    checks.push({
      kind: 'mutant',
      label: 'Your tests catch a bug in the page',
      ok: testsPass && caught,
      pending: !testsPass,
      detail: !testsPass
        ? 'Checked once your tests pass.'
        : caught
          ? `We secretly broke the page so that ${lesson.mutation.description}. Your tests failed, just as they should.`
          : `We secretly broke the page so that ${lesson.mutation.description}, but your tests still passed. Add assertions that would notice.`,
    });
  }

  return {
    runId: id,
    durationMs,
    lang,
    passed: checks.every((c) => c.ok),
    free: !!lesson.free,
    checks,
    tests,
    // Strings, or { message, line } when we know where in the file the problem is.
    globalErrors,
  };
}

async function pruneOldRuns() {
  const entries = (await fs.readdir(RUNS_DIR)).sort();
  const old = entries.slice(0, Math.max(0, entries.length - KEEP_RUNS));
  await Promise.all(old.map((e) => fs.rm(path.join(RUNS_DIR, e), { recursive: true, force: true })));
}
