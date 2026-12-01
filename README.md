# PW Academy

Interactive, SQLBolt-style lessons for **Playwright** in **TypeScript, Python or C#**. Read a short lesson, write a real test in the editor, run it in a real Chromium browser, and get graded instantly. Your progress is saved.

## Quick start

```bash
npm run setup     # once: installs dependencies + the Chromium browser (TypeScript)
npm start         # then open http://localhost:4321
```

Pick your language with the switch at the top left. Python and C# need their own toolchain once:

```bash
npm run setup:python   # needs Python 3.9+: creates .venv with playwright + pytest-playwright
npm run setup:csharp   # needs the .NET 10 SDK: restores the NUnit project in runners/csharp
npm run setup:all      # all three
```

## Languages

Every lesson exists in all three languages. The pages under test, the tasks and the hidden bugs are the same; the explanations, starter code, solutions and API checks are written for each language and its usual test runner.

| | Runner | Your file | Notes |
|---|---|---|---|
| **TypeScript** | Playwright Test | `lesson.spec.ts` | Full IntelliSense from Playwright's types. Steps, tags and annotations show in the Results panel. |
| **Python** | pytest + pytest-playwright (sync API) | `test_lesson.py` | Fixtures with `@pytest.fixture`, `browser_context_args`, `@pytest.mark.parametrize`, markers. |
| **C#** | NUnit + Microsoft.Playwright.NUnit | `LessonTests.cs` | `PageTest` / `PlaywrightTest` base classes, `[SetUp]`, `ContextOptions()`, `[TestCase]`, `Assert.Multiple`. No screenshots. |

Where a language does something differently, its lesson teaches the idiomatic way rather than a word-for-word translation. For example, Python polls with a loop instead of `expect.poll`, C# shares setup through a base class instead of `test.extend`, and Python's "slow network" bonus is left out because the sync API can't watch a page while a route handler sleeps.

Progress and drafts are kept separately per language, so you can do the course more than once. The Inspector shows and accepts locators in the selected language and converts them for the page (`public/locator-lang.js`).

## How it works

- **Lessons** (`server/lessons.js`): 31 graded lessons across 10 chapters, plus a free-form Playground.
- **Practice site** (`sandbox/`, `server/sandbox.js`): "Pixel Market", a small fake store with a login, shop, checkout, orders, contact form, todo list, slow report page and a REST API. It runs on `http://localhost:4322` and is the `baseURL` for your tests. A "mutant" copy with the current lesson's bug injected runs on `:4323`.
- **Runner** (`server/runner.js`): your code is written to `runs/<id>/` and run with the real test runner for your language: the `playwright test` CLI, `pytest` from `.venv`, or `dotnet test` on `runners/csharp` (your file is compiled as `Lesson.cs`). Each runner's report (JSON, JUnit XML or TRX) is read into the same shape, so grading is identical in every language.

### Inspector

The **Page** tab has a built-in element inspector, similar to the one in browser DevTools:

- **Pick**: hover the page to see the locator Playwright-style rules would use, then click to select. Clicks are captured, so nothing on the page is triggered. Press Esc to cancel.
- **Locator box**: type or paste any locator in your language (`page.getByRole(...)`, `page.get_by_role(...)`, `Page.GetByRole(AriaRole…)`, with `filter`, `nth`, `first`, even a whole `expect(...)` line). Matches are highlighted live, with a count and a strict-mode warning when there are several. **Insert into code** puts it at the cursor in the editor.
- **Elements**: a DOM tree you can expand. Hover a node to highlight it; click it to get its locator.
- **Details**: the picked element's role, accessible name and attributes, plus other locators that would find it.

The inspector agent (`server/inspector-agent.js`) is injected only into pages loaded inside the preview iframe (`Sec-Fetch-Dest: iframe`). Your tests load pages as normal documents and never see it. Its matching imitates Playwright's; the real test run is the final word.

### Grading

A lesson is complete when all of these hold:

1. **Your tests pass** against the practice site.
2. **You used the API the lesson teaches**, for example `getByRole()` or `page.route()`. Code inside comments doesn't count.
3. **Your tests catch a bug.** The same tests also run against a *mutant* copy of the site with a deliberate bug injected, and at least one of them must **fail** there. An empty test, or one with weak assertions, can't pass the lesson.

Progress is stored in `progress.json` (TypeScript under the lesson id, other languages as `python:<id>` and `csharp:<id>`). Your in-progress code is kept per lesson and language in the browser.

## Curriculum

The topics below use TypeScript names; each language's lesson uses its own equivalents (for example `get_by_role` / `GetByRole`, fixtures / `[SetUp]`).

| # | Lesson | You'll learn |
|---|--------|--------------|
| **Getting started** |||
| 1 | Your first test | `test`, `page.goto`, `toHaveTitle` |
| 2 | Locating by role | `getByRole`, `toBeVisible`, strictness |
| 3 | Text assertions | `getByText`, `toHaveText`, `toContainText` |
| 4 | Clicking & navigation | `click`, auto-waiting, `toHaveURL` |
| **Forms & input** |||
| 5 | Filling in forms | `getByLabel`, `fill`, `press` |
| 6 | Error states | `role="alert"`, `.not`, unhappy paths |
| 7 | Checkboxes & dropdowns | `check`, `selectOption`, array `toHaveText` |
| **Working with many elements** |||
| 8 | Lists & counting | `toHaveCount`, loops |
| 9 | Filtering & chaining | `filter({ hasText })`, scoping |
| 10 | first / last / nth | positional locators, `exact: true` |
| **Waiting & events** |||
| 11 | Auto-waiting | `toBeHidden`, why not `waitForTimeout` |
| 12 | Dialogs & events | `page.once('dialog')` |
| **Organising tests** |||
| 13 | describe & beforeEach | hooks, test isolation |
| 14 | Page Object Model | classes, `Locator`/`Page` types |
| **Fixtures & configuration** |||
| 15 | Custom fixtures | `test.extend`, `await use()`, setup/teardown |
| 16 | Log in via API in a fixture | `page.request` shares cookies with the browser |
| 17 | Reusing auth with storageState | setup projects, overriding `storageState` |
| 18 | test.use: devices & options | viewport/mobile emulation, locale, projects |
| **API testing** |||
| 19 | API testing with request | `request` fixture, generic matchers |
| 20 | Auth tokens & negative tests | Bearer tokens, 401/400/404, cookie-jar gotcha |
| 21 | CRUD lifecycle & API clients | `request.newContext`, POST/GET/PATCH/DELETE |
| 22 | Validating response shape | contract tests, `expect.any`, `params` |
| 23 | Eventual consistency | `expect.poll`, `toPass` |
| **Network mocking** |||
| 24 | Mocking the network | `page.route`, `route.fulfill` |
| 25 | Patching real responses | `route.fetch`, HAR replay |
| 26 | Asserting outgoing requests | `waitForRequest`, `postDataJSON` |
| 27 | Failures & slow networks | 5xx, `route.abort`, latency, offline |
| **Real-world patterns** |||
| 28 | Data-driven tests | generating tests from data |
| 29 | Steps, tags & soft assertions | `test.step`, `@smoke`, annotations, `expect.soft` |
| 30 | Seed via API, verify in UI + API | the hybrid arrange/act/assert pattern |
| **Capstone** |||
| 31 | End-to-end checkout | everything together |

### The practice API

Pixel Market has a small REST API: login/logout (cookie **and** Bearer token), `me`, `products` (with query params), full CRUD on `orders` (with an async processing → shipped transition), `users` and `contact`. Each login gets its own isolated data. The full reference is in the API lessons.

## Authoring

Add a lesson to `server/lessons.js`: content, task, starter, solution, `checks` and a `mutation`. Then add its Python and C# versions, keyed by the same id, to `server/lessons-python.js` and `server/lessons-csharp.js` (content, task, hints, starter, solution, `checks`; the page and the mutation are shared). Then run:

```bash
npm run verify                          # TypeScript: every solution must pass, every starter must fail
npm run verify -- capstone              # just one lesson
npm run verify -- --lang=python         # or csharp, or ts,python
npm run verify:all                      # every lesson in every language
```

Ports can be changed with the `PORT` and `SANDBOX_PORT` environment variables.

## Security note

PW Academy is built to run **on your own machine**. Clicking Run executes the code in the editor as a real test process, with your user's permissions. Don't expose the server to the internet as it is: a public deployment needs a sandbox around each run (an unprivileged user, no outbound network, CPU/memory limits and rate limiting).

## Contributing

Issues and pull requests are welcome: new lessons, translations of existing ones, more languages, or fixes. Before opening a pull request, run `npm run verify:all` (or `--lang=` for the languages you changed) and make sure every lesson still passes.

## License

[MIT](LICENSE)
