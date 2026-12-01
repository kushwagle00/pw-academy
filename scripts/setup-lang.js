// Sets up the toolchain for the Python or C# lessons.
//   npm run setup:python   → creates .venv with playwright + pytest-playwright
//   npm run setup:csharp   → restores and builds runners/csharp (NUnit + Microsoft.Playwright.NUnit)
// TypeScript needs nothing beyond `npm run setup`. All three use the same Chromium build.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PY_PACKAGES = ['playwright==1.65.2', 'pytest-playwright==0.10.0'];
const which = process.argv[2];

function run(cmd, args, opts = {}) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: ROOT, ...opts });
  if (r.error?.code === 'ENOENT') return { missing: true };
  return { ok: r.status === 0 };
}

function fail(msg) {
  console.error('\n✗ ' + msg);
  process.exit(1);
}

if (which === 'python') {
  const venvPython = process.platform === 'win32'
    ? path.join(ROOT, '.venv', 'Scripts', 'python.exe')
    : path.join(ROOT, '.venv', 'bin', 'python');
  if (!existsSync(venvPython)) {
    const candidates = process.platform === 'win32' ? [['py', ['-3']], ['python', []], ['python3', []]] : [['python3', []], ['python', []]];
    let made = false;
    for (const [cmd, pre] of candidates) {
      const r = run(cmd, [...pre, '-m', 'venv', '.venv']);
      if (r.missing) continue;
      if (!r.ok) fail(`Could not create a virtual environment with ${cmd}.`);
      made = true;
      break;
    }
    if (!made) fail('Python 3.9 or newer was not found. Install it from https://www.python.org, then run npm run setup:python again.');
  }
  if (!run(venvPython, ['-m', 'pip', 'install', '--disable-pip-version-check', ...PY_PACKAGES]).ok) fail('pip install failed.');
  if (!run(venvPython, ['-m', 'playwright', 'install', 'chromium']).ok) fail('Installing Chromium for Python failed.');
  console.log('\n✓ Python lessons are ready.');
} else if (which === 'csharp') {
  const cwd = path.join(ROOT, 'runners', 'csharp');
  const restore = run('dotnet', ['restore'], { cwd });
  if (restore.missing) fail('The .NET SDK (dotnet) was not found. Install .NET 10 from https://dot.net, then run npm run setup:csharp again.');
  if (!restore.ok) fail('dotnet restore failed.');
  if (!run('dotnet', ['build', '--no-restore', '-nologo', '-v', 'q'], { cwd }).ok) fail('dotnet build failed.');
  console.log('\n✓ C# lessons are ready.');
} else {
  fail('Usage: node scripts/setup-lang.js python|csharp');
}
