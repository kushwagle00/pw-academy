// PW Academy server.
//   • App server (default :4321)     — the learning UI, lesson data, progress, test runner API
//   • Sandbox server (default :4322) — "Pixel Market", the practice site your tests run against
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chapters, lessons, getLesson, publicLessons } from './lessons.js';
import { runLesson, RUNS_DIR, runtime } from './runner.js';
import { createSandboxHandler } from './sandbox.js';
import { LANGS, isLang, progressKey } from './langs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const MONACO_DIR = path.join(ROOT, 'node_modules', 'monaco-editor', 'min', 'vs');
const PROGRESS_FILE = path.join(ROOT, 'progress.json');

const APP_PORT = Number(process.env.PORT || 4321);
const SANDBOX_PORT = Number(process.env.SANDBOX_PORT || 4322);
export const SANDBOX_URL = `http://localhost:${SANDBOX_PORT}`;
export const MUTANT_URL = `http://localhost:${SANDBOX_PORT + 1}`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

// ───────────────────────────── helpers ─────────────────────────────

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(body);
}
const json = (res, status, data) => send(res, status, JSON.stringify(data), MIME['.json']);

async function serveFile(res, baseDir, relPath) {
  const file = path.resolve(baseDir, '.' + path.posix.normalize('/' + relPath));
  if (!file.startsWith(baseDir)) return send(res, 403, 'Forbidden');
  try {
    const data = await fs.readFile(file);
    send(res, 200, data, MIME[path.extname(file)] || 'application/octet-stream');
  } catch {
    send(res, 404, 'Not found');
  }
}

async function readBody(req, limit = 1_000_000) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw new Error('Body too large');
  }
  return body;
}

async function loadProgress() {
  try { return JSON.parse(await fs.readFile(PROGRESS_FILE, 'utf8')); } catch { return { completed: {} }; }
}
async function saveProgress(p) {
  await fs.writeFile(PROGRESS_FILE, JSON.stringify(p, null, 2));
}

// Playwright type definitions, re-pathed so Monaco can resolve `import … from '@playwright/test'`.
let typesCache = null;
async function playwrightTypes() {
  if (typesCache) return typesCache;
  const nm = path.join(ROOT, 'node_modules');
  const read = (p) => fs.readFile(path.join(nm, p), 'utf8');
  const base = 'file:///node_modules/@playwright/test/';
  typesCache = [
    { path: base + 'index.d.ts', content: (await read('playwright/types/test.d.ts')).replaceAll("from 'playwright-core'", "from './types'") },
    { path: base + 'types.d.ts', content: await read('playwright-core/types/types.d.ts') },
    { path: base + 'structs.d.ts', content: await read('playwright-core/types/structs.d.ts') },
    { path: base + 'protocol.d.ts', content: await read('playwright-core/types/protocol.d.ts') },
    { path: 'file:///node_modules/@types/academy-globals/index.d.ts', content: 'declare var process: any;\ndeclare var Buffer: any;\ndeclare var require: any;\n' },
  ];
  return typesCache;
}

// ───────────────────────────── app server ─────────────────────────────

const app = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  try {
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return serveFile(res, PUBLIC_DIR, 'index.html');
    if (req.method === 'GET' && p.startsWith('/vs/')) return serveFile(res, MONACO_DIR, p.slice(4));
    if (req.method === 'GET' && p.startsWith('/runs/')) return serveFile(res, RUNS_DIR, p.slice(6));

    if (req.method === 'GET' && p === '/api/lessons') {
      const lang = isLang(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'ts';
      return json(res, 200, { chapters, lang, langs: Object.values(LANGS), lessons: publicLessons(lang), sandboxUrl: SANDBOX_URL });
    }
    if (req.method === 'GET' && p === '/api/types') return json(res, 200, await playwrightTypes());
    if (req.method === 'GET' && p === '/api/progress') return json(res, 200, await loadProgress());
    if (req.method === 'POST' && p === '/api/progress/reset') {
      await saveProgress({ completed: {} });
      return json(res, 200, { completed: {} });
    }
    if (req.method === 'POST' && p === '/api/run') {
      const { lessonId, code, lang: rawLang } = JSON.parse(await readBody(req));
      const lang = isLang(rawLang) ? rawLang : 'ts';
      const lesson = getLesson(lessonId, lang);
      if (!lesson) return json(res, 404, { error: 'Unknown lesson' });
      if (typeof code !== 'string' || !code.trim()) return json(res, 400, { error: 'No code to run' });

      const result = await runLesson(lesson, code, { lang, sandboxUrl: SANDBOX_URL, mutantUrl: MUTANT_URL });
      if (result.passed && !lesson.free) {
        const progress = await loadProgress();
        progress.completed[progressKey(lang, lesson.id)] = { completedAt: new Date().toISOString(), code };
        await saveProgress(progress);
        result.progress = progress;
      }
      return json(res, 200, result);
    }
    if (req.method === 'GET') return serveFile(res, PUBLIC_DIR, p);
    send(res, 404, 'Not found');
  } catch (err) {
    console.error(err);
    json(res, 500, { error: String(err?.message || err) });
  }
});

// ───────────────────────────── sandbox servers ─────────────────────────────

const sandbox = http.createServer(createSandboxHandler(() => null, { inspectorAppPort: APP_PORT }));
const mutantSandbox = http.createServer(createSandboxHandler(() => getLesson(runtime.activeMutant)?.mutation));

// ───────────────────────────── start ─────────────────────────────

export async function start({ quiet = false } = {}) {
  await fs.mkdir(RUNS_DIR, { recursive: true });
  await new Promise((r) => sandbox.listen(SANDBOX_PORT, r));
  await new Promise((r) => mutantSandbox.listen(SANDBOX_PORT + 1, r));
  if (!quiet) await new Promise((r) => app.listen(APP_PORT, r));
  if (!quiet) {
    console.log(`\n  PW Academy is running!\n`);
    console.log(`  ➜ Learn:          http://localhost:${APP_PORT}`);
    console.log(`  ➜ Practice site:  ${SANDBOX_URL}\n`);
  }
  return { stop: () => { sandbox.close(); mutantSandbox.close(); app.close(); } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start();
}

export { lessons };
