// Sanity check for lesson authors: every solution must pass all checks
// (including catching its mutant) and every starter must NOT pass.
//   npm run verify                         → all lessons, TypeScript
//   npm run verify -- capstone             → just one
//   npm run verify -- --lang=python        → all lessons in Python (or csharp, or ts,python, or all)
import { start, SANDBOX_URL, MUTANT_URL } from '../server/index.js';
import { lessons, getLesson } from '../server/lessons.js';
import { runLesson } from '../server/runner.js';
import { LANG_IDS, isLang } from '../server/langs.js';

const args = process.argv.slice(2);
const langArg = args.find((a) => a.startsWith('--lang='))?.slice('--lang='.length) || 'ts';
const langs = langArg === 'all' ? LANG_IDS : langArg.split(',');
const only = args.find((a) => !a.startsWith('--'));
for (const lang of langs) {
  if (!isLang(lang)) {
    console.error(`Unknown language "${lang}". Use one of: ${LANG_IDS.join(', ')}, all`);
    process.exit(2);
  }
}

const server = await start({ quiet: true });
let failures = 0;

for (const lang of langs) {
  if (langs.length > 1) console.log(`\n── ${lang} ──`);
  for (const base of lessons.filter((l) => !only || l.id === only)) {
    const lesson = getLesson(base.id, lang);
    if (!lesson) {
      console.log(`✗ ${base.id.padEnd(20)} missing a ${lang} version`);
      failures++;
      continue;
    }
    const opts = { lang, sandboxUrl: SANDBOX_URL, mutantUrl: MUTANT_URL };
    if (lesson.solution) {
      const r = await runLesson(lesson, lesson.solution, opts);
      report(lesson, 'solution', r.passed, r);
      if (!r.passed) failures++;
    }
    if (lesson.free) {
      // The playground starter is a working example, so it should simply run green.
      const r = await runLesson(lesson, lesson.starter, opts);
      report(lesson, 'example ', r.passed, r);
      if (!r.passed) failures++;
    } else {
      const r = await runLesson(lesson, lesson.starter, opts);
      report(lesson, 'starter ', !r.passed, r);
      if (r.passed) failures++;
    }
  }
}

server.stop();
console.log(failures ? `\n✗ ${failures} problem(s)` : '\n✓ All lessons verified');
process.exit(failures ? 1 : 0);

function report(lesson, kind, ok, r) {
  console.log(`${ok ? '✓' : '✗'} ${lesson.id.padEnd(20)} ${kind} ${(r.durationMs / 1000).toFixed(1)}s`);
  if (!ok) {
    for (const c of r.checks) console.log(`     ${c.ok ? '✓' : '✗'} ${c.label}${c.detail ? ' — ' + c.detail : ''}`);
    for (const e of r.globalErrors) {
      const text = typeof e === 'string' ? e : `${e.message}${e.line ? ` (line ${e.line})` : ''}`;
      console.log('     ' + text.split('\n').slice(0, 8).join('\n     '));
    }
    for (const t of r.tests) for (const e of t.errors) console.log(`     [${t.title}] ` + e.message.split('\n').slice(0, 6).join('\n     '));
  }
}
