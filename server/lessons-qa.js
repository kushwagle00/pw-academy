// QA-automation lessons: fixtures, auth, API testing, network mocking and real-world patterns.
// Same shape and grading rules as lessons.js.

const IMPORT = "import { test, expect } from '@playwright/test';\n\n";
const LOGIN = "{ data: { email: 'ada@pixel.dev', password: 'pixel123' } }";

export const API_REFERENCE = `
<details class="api-ref"><summary>Pixel Market API reference</summary>
<table>
  <tr><th>Endpoint</th><th>Notes</th></tr>
  <tr><td><code>POST /api/login</code></td><td>Body <code>{ email, password }</code> (password <code>pixel123</code>). Returns <code>200 { token, user }</code> and sets a <code>pm_session</code> cookie. Bad credentials → <code>401</code>.</td></tr>
  <tr><td><code>POST /api/logout</code></td><td>Clears the session → <code>204</code></td></tr>
  <tr><td><code>GET /api/me</code></td><td>Current user. Needs auth.</td></tr>
  <tr><td><code>GET /api/products</code></td><td>Public. Query params <code>inStock=true|false</code>, <code>q=text</code>.</td></tr>
  <tr><td><code>GET /api/orders</code></td><td>Your orders (each login has its own). Optional <code>?status=</code>.</td></tr>
  <tr><td><code>POST /api/orders</code></td><td>Body <code>{ items: [{ productId, quantity }], shipping?: 'standard' | 'express' }</code> → <code>201</code>. Express adds $15.</td></tr>
  <tr><td><code>GET /api/orders/:id</code></td><td><code>200</code>, or <code>404</code> if missing</td></tr>
  <tr><td><code>PATCH /api/orders/:id</code></td><td>Body <code>{ status: 'cancelled' }</code>. A shipped order → <code>409</code>.</td></tr>
  <tr><td><code>DELETE /api/orders/:id</code></td><td><code>204</code></td></tr>
  <tr><td><code>POST /api/contact</code></td><td>Body <code>{ name, email, topic, message }</code> → <code>201</code></td></tr>
</table>
<p>"Needs auth" means a <code>pm_session</code> cookie <em>or</em> an <code>Authorization: Bearer &lt;token&gt;</code> header. Without one you get <code>401 { error: 'Unauthorized' }</code>. Express orders switch from <code>processing</code> to <code>shipped</code> about 2 seconds after they're created.</p>
</details>`;

export const qaLessons = [
  // ───────────────────────────── Organising tests (cont.) / real-world ─────────────────────────────
  {
    id: 'data-driven',
    chapter: 'patterns',
    title: 'Data-driven tests',
    page: '/login.html',
    content: `
<p>QA suites often run the same flow with many inputs. Since a test file is just TypeScript, you can <strong>generate tests from data</strong>. Each case becomes its own test, with its own result and its own retry:</p>
<pre data-lang="typescript">const searches = [
  { query: 'cable', expected: 1 },
  { query: 'mouse', expected: 1 },
  { query: 'zzz',   expected: 0 },
];

for (const { query, expected } of searches) {
  test('search for "' + query + '" finds ' + expected, async ({ page }) => {
    await page.goto('/shop.html');
    await page.getByPlaceholder('Search products').fill(query);
    await expect(page.getByRole('list', { name: 'Products' }).getByRole('listitem')).toHaveCount(expected);
  });
}</pre>
<ul>
  <li><strong>Test titles must be unique</strong>, so put the data in the title.</li>
  <li>The data can come from anywhere: a JSON file (<code>import cases from './cases.json'</code>), a CSV, or a factory function.</li>
  <li>Wrap the loop in <code>test.describe('…', () =&gt; { … })</code> to group the generated tests in reports.</li>
</ul>`,
    task: [
      'Generate <strong>one test per case</strong> for the login form on <code>/login.html</code>',
      'Empty email + <code>pixel123</code> → alert <code>"Email is required"</code>',
      'Email <code>ada</code> (no @) + <code>pixel123</code> → alert <code>"Invalid email or password"</code>',
      'Email <code>ada@pixel.dev</code> + password <code>nope</code> → alert <code>"Invalid email or password"</code>',
    ],
    hints: [
      'Each case needs an email, a password, the expected error and something unique for the title.',
    ],
    starter: IMPORT + `const cases = [
  // { title: '…', email: '…', password: '…', error: '…' },
];

// Loop over the cases and create a test for each one
`,
    solution: IMPORT + `const cases = [
  { title: 'an empty email', email: '', password: 'pixel123', error: 'Email is required' },
  { title: 'an email without @', email: 'ada', password: 'pixel123', error: 'Invalid email or password' },
  { title: 'a wrong password', email: 'ada@pixel.dev', password: 'nope', error: 'Invalid email or password' },
];

for (const c of cases) {
  test('login rejects ' + c.title, async ({ page }) => {
    await page.goto('/login.html');
    await page.getByLabel('Email').fill(c.email);
    await page.getByLabel('Password').fill(c.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText(c.error);
  });
}
`,
    checks: {
      minTests: 3,
      mustUse: [{ pattern: 'for\\s*\\(|\\.forEach\\(', label: 'Generates tests in a loop' }],
    },
    mutation: {
      description: 'the "Email is required" message was changed to "Please fill in all fields"',
      pages: { 'login.html': `const __se = showError; showError = function (m) { __se(m === 'Email is required' ? 'Please fill in all fields' : m); };` },
    },
  },

  {
    id: 'steps-tags',
    chapter: 'patterns',
    title: 'Steps, tags & soft assertions',
    page: '/shop.html',
    content: `
<p>When a long end-to-end test fails in CI, the report should say <em>where</em> and <em>why</em>. Playwright gives you these tools for that:</p>
<pre data-lang="typescript">test('checkout works', {
  tag: ['@smoke', '@checkout'],
  annotation: { type: 'issue', description: 'https://jira.example.com/PM-42' },
}, async ({ page }) => {

  await test.step('Add a product to the cart', async () => {
    // …
  });

  await test.step('Verify the totals', async () => {
    await expect.soft(page.getByTestId('cart-count')).toHaveText('1');  // keeps going on failure
    await expect(page.getByTestId('cart-total')).toHaveText('Total: $9.00');
  });
});</pre>
<ul>
  <li><code>test.step()</code> names a block. Steps show up in the HTML report, the trace viewer, and in the <strong>Results</strong> panel here.</li>
  <li><strong>Tags</strong> let you run slices of the suite: <code>npx playwright test --grep @smoke</code>, or skip some with <code>--grep-invert @slow</code>.</li>
  <li><strong>Annotations</strong> attach metadata, such as linked issues or owners, to the report.</li>
  <li><code>expect.soft()</code> records a failure but <em>continues</em> the test, so one run reports several problems. The test still fails at the end.</li>
</ul>`,
    task: [
      'Write a test tagged <code>@smoke</code>',
      'Step <em>"Open the shop"</em>: go to <code>/shop.html</code>',
      'Step <em>"Add a keyboard and a mouse"</em>: add <strong>Mechanical Keyboard</strong> and <strong>Wireless Mouse</strong> to the cart',
      'Step <em>"Check the cart"</em>: soft-assert the cart count is <code>"2"</code>, then assert the total is <code>"Total: $118.00"</code>',
      'Run it and look at the steps in the Results panel',
    ],
    hints: [
      'The details object goes between the title and the function: <code>test(\'title\', { tag: \'@smoke\' }, async ({ page }) =&gt; { … })</code>.',
    ],
    starter: IMPORT + `test('cart totals add up', async ({ page }) => {
  // Add a @smoke tag and split this test into test.step() blocks
});
`,
    solution: IMPORT + `test('cart totals add up', { tag: '@smoke' }, async ({ page }) => {
  await test.step('Open the shop', async () => {
    await page.goto('/shop.html');
  });

  await test.step('Add a keyboard and a mouse', async () => {
    const products = page.getByRole('list', { name: 'Products' }).getByRole('listitem');
    await products.filter({ hasText: 'Mechanical Keyboard' }).getByRole('button', { name: 'Add to cart' }).click();
    await products.filter({ hasText: 'Wireless Mouse' }).getByRole('button', { name: 'Add to cart' }).click();
  });

  await test.step('Check the cart', async () => {
    await expect.soft(page.getByTestId('cart-count')).toHaveText('2');
    await expect(page.getByTestId('cart-total')).toHaveText('Total: $118.00');
  });
});
`,
    checks: {
      mustUse: [
        { pattern: 'test\\.step\\(', label: 'Uses test.step()' },
        { pattern: "tag\\s*:\\s*\\[?\\s*['\"\`]@smoke", label: 'Tags the test @smoke' },
        { pattern: 'expect\\.soft\\(', label: 'Uses a soft assertion' },
      ],
    },
    mutation: {
      description: 'every price shown on the page is $1 too high',
      pages: { 'shop.html': `money = function (n) { return '$' + (n + 1).toFixed(2); }; renderProducts(); renderCart();` },
    },
  },

  // ───────────────────────────── Fixtures & configuration ─────────────────────────────
  {
    id: 'custom-fixtures',
    chapter: 'fixtures',
    title: 'Custom fixtures',
    page: '/todo.html',
    content: `
<p><strong>Fixtures</strong> are how Playwright sets up what a test needs. You've already used built-in ones: <code>page</code>, <code>context</code>, <code>browser</code>, <code>request</code>, <code>baseURL</code>. You can define your own with <code>test.extend()</code>:</p>
<pre data-lang="typescript">import { test as base, expect } from '@playwright/test';

type MyFixtures = { shopPage: ShopPage };

export const test = base.extend&lt;MyFixtures&gt;({
  shopPage: async ({ page }, use) =&gt; {
    // ── setup: runs before the test ──
    const shopPage = new ShopPage(page);
    await page.goto('/shop.html');

    await use(shopPage);          // ← the test runs here

    // ── teardown: runs after the test, even if it failed ──
  },
});

test('search', async ({ shopPage }) =&gt; { /* ready to go */ });</pre>
<p>Why fixtures beat <code>beforeEach</code>:</p>
<ul>
  <li><strong>On demand.</strong> A fixture is only created if a test asks for it by name.</li>
  <li><strong>Setup and teardown live together</strong> around <code>await use()</code>, and teardown always runs.</li>
  <li><strong>Composable.</strong> Fixtures can depend on other fixtures, as <code>shopPage</code> depends on <code>page</code>.</li>
  <li><strong>Reusable.</strong> In real projects you put them in <code>fixtures.ts</code> and import <code>test</code> from there in every spec.</li>
</ul>
<p>Combined with page objects, this is the standard way a professional Playwright suite is structured.</p>`,
    task: [
      'Create a <code>todoPage</code> fixture with <code>base.extend</code> that opens <code>/todo.html</code> and hands the test a <code>TodoPage</code>',
      'Test 1: add <code>Buy milk</code> and <code>Walk the dog</code> and assert both items in order',
      'Test 2: add both, then delete <code>Walk the dog</code> and assert only <code>Buy milk</code> remains',
    ],
    hints: [
      'Inside the fixture: <code>const todoPage = new TodoPage(page); await page.goto(\'/todo.html\'); await use(todoPage);</code>',
      'Delete buttons are labelled <code>"Delete &lt;todo text&gt;"</code>, so the <code>TodoPage</code> class below already handles that.',
    ],
    starter: `import { test as base, expect, type Page, type Locator } from '@playwright/test';

class TodoPage {
  readonly input: Locator;
  readonly items: Locator;

  constructor(private readonly page: Page) {
    this.input = page.getByPlaceholder('What needs to be done?');
    this.items = page.getByRole('listitem');
  }

  async addTodo(text: string) {
    await this.input.fill(text);
    await this.input.press('Enter');
  }

  async deleteTodo(text: string) {
    await this.page.getByRole('button', { name: 'Delete ' + text }).click();
  }
}

const test = base.extend<{ todoPage: TodoPage }>({
  // todoPage: async ({ page }, use) => { ... },
});

test('adds todos', async ({ todoPage }) => {
  // ...
});
`,
    solution: `import { test as base, expect, type Page, type Locator } from '@playwright/test';

class TodoPage {
  readonly input: Locator;
  readonly items: Locator;

  constructor(private readonly page: Page) {
    this.input = page.getByPlaceholder('What needs to be done?');
    this.items = page.getByRole('listitem');
  }

  async addTodo(text: string) {
    await this.input.fill(text);
    await this.input.press('Enter');
  }

  async deleteTodo(text: string) {
    await this.page.getByRole('button', { name: 'Delete ' + text }).click();
  }
}

const test = base.extend<{ todoPage: TodoPage }>({
  todoPage: async ({ page }, use) => {
    const todoPage = new TodoPage(page);
    await page.goto('/todo.html');
    await use(todoPage);
  },
});

test('adds todos', async ({ todoPage }) => {
  await todoPage.addTodo('Buy milk');
  await todoPage.addTodo('Walk the dog');
  await expect(todoPage.items).toHaveText(['Buy milk', 'Walk the dog']);
});

test('deletes a todo', async ({ todoPage }) => {
  await todoPage.addTodo('Buy milk');
  await todoPage.addTodo('Walk the dog');
  await todoPage.deleteTodo('Walk the dog');
  await expect(todoPage.items).toHaveText(['Buy milk']);
});
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: '\\.extend\\s*(<[\\s\\S]*?>)?\\s*\\(', label: 'Defines fixtures with test.extend()' },
        { pattern: 'await\\s+use\\(', label: 'Hands the value over with await use()' },
      ],
    },
    mutation: {
      description: 'deleting any todo deletes the first one instead',
      pages: { 'todo.html': `deleteTodo = function () { todos = todos.slice(1); render(); };` },
    },
  },

  {
    id: 'auth-fixture',
    chapter: 'fixtures',
    title: 'Log in via API in a fixture',
    page: '/orders.html',
    content: `
<p>Logging in through the UI at the start of every test is slow, and it makes every test depend on the login form. The professional pattern is to <strong>log in through the API</strong> and only test the login UI in its own tests.</p>
<p>The key is <code>page.request</code>: an API client that <strong>shares cookies with the page's browser context</strong>. If the login response sets a session cookie, the page is now signed in:</p>
<pre data-lang="typescript">const test = base.extend&lt;{ adminPage: Page }&gt;({
  adminPage: async ({ page }, use) =&gt; {
    const res = await page.request.post('/api/login', { data: { email: 'admin@pixel.dev', password: 'pixel123' } });
    expect(res.ok()).toBeTruthy();

    await use(page);                          // test runs signed in

    await page.request.post('/api/logout');   // teardown
  },
});</pre>
<p>The <code>request</code> <em>fixture</em> is different: it has its <strong>own</strong> cookie jar, separate from the page. Use <code>page.request</code> when the browser should share the session, and <code>request</code> for pure API tests.</p>
<p><code>/orders.html</code> is protected. Without a session the server redirects to <code>/login.html</code>.</p>
${API_REFERENCE}`,
    task: [
      'Create an <code>authedPage</code> fixture that logs in as <code>ada@pixel.dev</code> via <code>page.request.post(\'/api/login\', …)</code>, uses the page, and logs out afterwards',
      'Test 1: with <code>authedPage</code>, open <code>/orders.html</code>, assert the heading <code>"My orders"</code> and that test id <code>signed-in-as</code> reads <code>"Signed in as ada@pixel.dev"</code>',
      'Test 2: with the plain <code>page</code>, opening <code>/orders.html</code> lands on <code>/login.html</code>',
    ],
    hints: [
      'The fixture\'s type is <code>Page</code>: <code>base.extend&lt;{ authedPage: Page }&gt;</code>.',
    ],
    starter: `import { test as base, expect, type Page } from '@playwright/test';

const test = base.extend<{ authedPage: Page }>({
  // authedPage: async ({ page }, use) => { ... },
});

test('signed-in users see their orders page', async ({ authedPage }) => {
  // ...
});
`,
    solution: `import { test as base, expect, type Page } from '@playwright/test';

const test = base.extend<{ authedPage: Page }>({
  authedPage: async ({ page }, use) => {
    const res = await page.request.post('/api/login', ${LOGIN});
    expect(res.ok()).toBeTruthy();
    await use(page);
    await page.request.post('/api/logout');
  },
});

test('signed-in users see their orders page', async ({ authedPage }) => {
  await authedPage.goto('/orders.html');
  await expect(authedPage.getByRole('heading', { name: 'My orders' })).toBeVisible();
  await expect(authedPage.getByTestId('signed-in-as')).toHaveText('Signed in as ada@pixel.dev');
});

test('anonymous users are sent to the login page', async ({ page }) => {
  await page.goto('/orders.html');
  await expect(page).toHaveURL(/login\\.html/);
});
`,
    checks: {
      mustUse: [
        { pattern: '\\.extend\\s*(<[\\s\\S]*?>)?\\s*\\(', label: 'Defines a fixture with test.extend()' },
        { pattern: 'page\\.request\\.post\\(', label: 'Logs in with page.request' },
        { pattern: 'await\\s+use\\(', label: 'Hands the page over with await use()' },
      ],
    },
    mutation: {
      description: 'the orders page says you are signed in as someone else',
      pages: { 'orders.html': `renderMe = function () { document.querySelector('[data-testid=signed-in-as]').textContent = 'Signed in as guest@pixel.dev'; };` },
    },
  },

  {
    id: 'storage-state',
    chapter: 'fixtures',
    title: 'Reusing auth with storageState',
    page: '/orders.html',
    content: `
<p><code>storageState</code> is a snapshot of a browser's <strong>cookies and localStorage</strong>. Load it into a new context and the user is already signed in.</p>
<p>In a real project, the standard setup is a <strong>setup project</strong> that logs in once and saves the state to a file. Every other project then starts from that file:</p>
<pre data-lang="typescript">// tests/auth.setup.ts
import { test as setup } from '@playwright/test';

setup('authenticate', async ({ request }) =&gt; {
  await request.post('/api/login', { data: { email: 'ada@pixel.dev', password: 'pixel123' } });
  await request.storageState({ path: 'playwright/.auth/user.json' });
});

// playwright.config.ts
projects: [
  { name: 'setup', testMatch: /.*\\.setup\\.ts/ },
  {
    name: 'chromium',
    use: { storageState: 'playwright/.auth/user.json' },
    dependencies: ['setup'],
  },
],</pre>
<p>Here you only have one file, so do the same thing by <strong>overriding the built-in <code>storageState</code> option</strong> with a fixture. <code>storageState</code> accepts an object as well as a path:</p>
<pre data-lang="typescript">const test = base.extend({
  storageState: async ({ playwright, baseURL }, use) =&gt; {
    const api = await playwright.request.newContext({ baseURL });
    // …log in with api…
    await use(await api.storageState());
    await api.dispose();
  },
});</pre>
<p>Now <em>every</em> <code>page</code> in the file starts signed in, without a single line of login code in the tests. Add <code>playwright/.auth</code> to <code>.gitignore</code>: it contains real session tokens.</p>
${API_REFERENCE}`,
    task: [
      'Override <code>storageState</code> with a fixture that logs in as <code>ada@pixel.dev</code> through a new request context and passes on <code>await api.storageState()</code>',
      'Test 1: open <code>/orders.html</code> with the normal <code>page</code>. Assert the heading <code>"My orders"</code> and the text <code>"You have no orders yet."</code>',
      'Test 2: using the <code>context</code> fixture, assert <code>context.cookies()</code> includes a cookie named <code>pm_session</code>',
    ],
    hints: [
      '<code>expect(cookies.map((c) =&gt; c.name)).toContain(\'pm_session\')</code>',
    ],
    starter: IMPORT.replace('test, expect', 'test as base, expect') + `const test = base.extend({
  // storageState: async ({ playwright, baseURL }, use) => { ... },
});

test('orders page works without a UI login', async ({ page }) => {
  // ...
});
`,
    solution: IMPORT.replace('test, expect', 'test as base, expect') + `const test = base.extend({
  storageState: async ({ playwright, baseURL }, use) => {
    const api = await playwright.request.newContext({ baseURL });
    await api.post('/api/login', ${LOGIN});
    await use(await api.storageState());
    await api.dispose();
  },
});

test('orders page works without a UI login', async ({ page }) => {
  await page.goto('/orders.html');
  await expect(page.getByRole('heading', { name: 'My orders' })).toBeVisible();
  await expect(page.getByText('You have no orders yet.')).toBeVisible();
});

test('the session cookie is loaded into the context', async ({ context }) => {
  const cookies = await context.cookies();
  expect(cookies.map((c) => c.name)).toContain('pm_session');
});
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'storageState\\s*:', label: 'Overrides the storageState fixture' },
        { pattern: '\\.storageState\\(', label: 'Captures state with storageState()' },
      ],
    },
    mutation: {
      description: 'the empty orders page says "No orders found." instead',
      pages: { 'orders.html': `document.getElementById('empty').textContent = 'No orders found.';` },
    },
  },

  {
    id: 'test-use-options',
    chapter: 'fixtures',
    title: 'test.use: devices & options',
    page: '/welcome.html',
    content: `
<p>Built-in fixtures such as <code>viewport</code>, <code>locale</code> and <code>colorScheme</code> are <strong>options</strong>. Set them for the whole run in the config, or for one file or <code>describe</code> block with <code>test.use()</code>:</p>
<pre data-lang="typescript">import { test, expect, devices } from '@playwright/test';

test.describe('mobile', () =&gt; {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  // or: test.use({ ...devices['Pixel 7'] })
  test('…', async ({ page }) =&gt; { /* runs on a phone-sized screen */ });
});

test.use({ locale: 'de-DE', timezoneId: 'Europe/Berlin' });
test.use({ colorScheme: 'dark' });
test.use({ geolocation: { latitude: 52.52, longitude: 13.4 }, permissions: ['geolocation'] });
test.use({ extraHTTPHeaders: { 'x-feature-flag': 'new-checkout' } });</pre>
<p>For cross-browser runs, define <strong>projects</strong> in <code>playwright.config.ts</code> (for example <code>{ name: 'webkit', use: { ...devices['iPhone 14'] } }</code>), and every test runs once per project.</p>
<p>Pixel Market's top navigation collapses into a <strong>Menu</strong> button below 640px wide.</p>`,
    task: [
      'In a <code>describe</code> block, <code>test.use()</code> a viewport of <code>375 × 740</code>',
      'Mobile test: on <code>/welcome.html</code>, the <code>"Shop"</code> link inside the <code>Main</code> navigation is hidden and the <code>"Menu"</code> button is visible',
      'Click <code>"Menu"</code>: it gets <code>aria-expanded="true"</code> and the <code>"Shop"</code> link becomes visible',
      'Desktop test (outside the describe): the <code>"Menu"</code> button is hidden and <code>"Shop"</code> is visible',
    ],
    hints: [
      'Scope the link to the nav, because "Shop" is also a substring of "Start shopping": <code>page.getByRole(\'navigation\', { name: \'Main\' }).getByRole(\'link\', { name: \'Shop\' })</code>',
      '<code>await expect(menu).toHaveAttribute(\'aria-expanded\', \'true\')</code>',
    ],
    starter: IMPORT + `test.describe('on a phone', () => {
  // test.use(...)

  test('navigation collapses into a menu', async ({ page }) => {
    await page.goto('/welcome.html');
  });
});

test('desktop shows the full navigation', async ({ page }) => {
  await page.goto('/welcome.html');
});
`,
    solution: IMPORT + `test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test('navigation collapses into a menu', async ({ page }) => {
    await page.goto('/welcome.html');
    const nav = page.getByRole('navigation', { name: 'Main' });
    const menu = nav.getByRole('button', { name: 'Menu' });
    const shop = nav.getByRole('link', { name: 'Shop' });

    await expect(shop).toBeHidden();
    await expect(menu).toBeVisible();

    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(shop).toBeVisible();
  });
});

test('desktop shows the full navigation', async ({ page }) => {
  await page.goto('/welcome.html');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('button', { name: 'Menu' })).toBeHidden();
  await expect(nav.getByRole('link', { name: 'Shop' })).toBeVisible();
});
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'test\\.use\\(', label: 'Configures with test.use()' },
        { pattern: 'viewport', label: 'Sets a viewport' },
      ],
    },
    mutation: {
      description: 'the mobile Menu button no longer opens anything',
      pages: { 'welcome.html': `toggleMenu = function () {};` },
    },
  },

  // ───────────────────────────── API testing ─────────────────────────────
  {
    id: 'api-auth',
    chapter: 'api',
    title: 'Auth tokens & negative API tests',
    page: '/api/products',
    content: `
<p>Most APIs need authentication, and a large part of API testing is <strong>negative testing</strong>: checking that the API refuses what it should refuse. A typical token flow:</p>
<pre data-lang="typescript">const login = await request.post('/api/login', { data: { email, password } });
const { token } = await login.json();

const res = await request.get('/api/me', {
  headers: { Authorization: 'Bearer ' + token },
});</pre>
<p>Status codes you'll assert on constantly:</p>
<table>
  <tr><th>Code</th><th>Meaning</th></tr>
  <tr><td><code>200</code> / <code>201</code> / <code>204</code></td><td>OK / Created / No content</td></tr>
  <tr><td><code>400</code></td><td>Bad request (validation failed)</td></tr>
  <tr><td><code>401</code></td><td>Not authenticated (missing or bad credentials)</td></tr>
  <tr><td><code>403</code></td><td>Authenticated, but not allowed</td></tr>
  <tr><td><code>404</code></td><td>Not found</td></tr>
  <tr><td><code>409</code></td><td>Conflict with the current state</td></tr>
</table>
<p><strong>Gotcha:</strong> an API request context <strong>keeps cookies</strong>, like a browser. After a successful <code>/api/login</code>, later calls in the same test are signed in through the cookie even without the header. Do "no auth" checks in their own test, where each test gets a fresh <code>request</code>.</p>
${API_REFERENCE}`,
    task: [
      'Test 1: <code>GET /api/orders</code> without any auth returns <code>401</code> and the body <code>{ error: \'Unauthorized\' }</code>',
      'Test 2: logging in with the wrong password returns <code>401</code>',
      'Test 3: log in as <code>ada@pixel.dev</code>, read the <code>token</code>, then <code>GET /api/orders</code> with an <code>Authorization: Bearer …</code> header returns <code>200</code> and an empty array',
    ],
    hints: [
      '<code>expect(await res.json()).toEqual({ error: \'Unauthorized\' })</code>',
    ],
    starter: IMPORT + `test('orders require authentication', async ({ request }) => {

});

test('a wrong password is rejected', async ({ request }) => {

});

test('a valid token can list orders', async ({ request }) => {

});
`,
    solution: IMPORT + `test('orders require authentication', async ({ request }) => {
  const res = await request.get('/api/orders');
  expect(res.status()).toBe(401);
  expect(await res.json()).toEqual({ error: 'Unauthorized' });
});

test('a wrong password is rejected', async ({ request }) => {
  const res = await request.post('/api/login', { data: { email: 'ada@pixel.dev', password: 'wrong' } });
  expect(res.status()).toBe(401);
});

test('a valid token can list orders', async ({ request }) => {
  const login = await request.post('/api/login', ${LOGIN});
  expect(login.ok()).toBeTruthy();
  const { token } = await login.json();

  const res = await request.get('/api/orders', {
    headers: { Authorization: 'Bearer ' + token },
  });
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual([]);
});
`,
    checks: {
      minTests: 3,
      mustUse: [
        { pattern: 'Authorization', label: 'Sends an Authorization header' },
        { pattern: '401', label: 'Checks for 401 Unauthorized' },
      ],
    },
    mutation: { description: '/api/orders stopped requiring authentication', api: 'orders-no-auth' },
  },

  {
    id: 'api-crud',
    chapter: 'api',
    title: 'CRUD lifecycle & API clients',
    page: '/api/products',
    content: `
<p>For a suite of authenticated API tests, build a dedicated <strong>API client</strong> with <code>playwright.request.newContext()</code>. It carries the base URL and auth headers for every call:</p>
<pre data-lang="typescript">import { test, expect, type APIRequestContext } from '@playwright/test';

let api: APIRequestContext;

test.beforeEach(async ({ playwright, baseURL, request }) =&gt; {
  const { token } = await (await request.post('/api/login', { data: creds })).json();
  api = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { Authorization: 'Bearer ' + token },
  });
});

test.afterEach(async () =&gt; {
  await api.dispose();
});</pre>
<p>Then test a resource through its whole <strong>lifecycle</strong>, checking the status code <em>and</em> the body at each step:</p>
<pre data-lang="typescript">const created = await api.post('/api/things', { data: { name: 'x' } });   // C
const read    = await api.get('/api/things/' + id);                      // R
const updated = await api.patch('/api/things/' + id, { data: {…} });     // U  (or api.put)
const removed = await api.delete('/api/things/' + id);                   // D</pre>
<p>Always prove a delete really worked by reading the resource again and expecting a <code>404</code>.</p>
${API_REFERENCE}`,
    task: [
      'Create an authenticated API client in <code>beforeEach</code> and dispose of it in <code>afterEach</code>',
      'Lifecycle test: <code>POST /api/orders</code> with 2 × USB-C Cable (<code>productId: 3</code>) → <code>201</code>, <code>status: \'processing\'</code>, <code>total: 18</code>',
      '<code>GET</code> it by id → <code>200</code> with the same id',
      '<code>PATCH</code> it to <code>{ status: \'cancelled\' }</code> → <code>200</code>, and the body\'s status is <code>cancelled</code>',
      '<code>DELETE</code> it → <code>204</code>, then <code>GET</code> it again → <code>404</code>',
      '<em>Bonus:</em> a second test where <code>items: []</code> is rejected with <code>400</code>',
    ],
    hints: [
      '<code>expect(order).toMatchObject({ status: \'processing\', total: 18 })</code> ignores the other fields.',
    ],
    starter: `import { test, expect, type APIRequestContext } from '@playwright/test';

let api: APIRequestContext;

test.beforeEach(async ({ playwright, baseURL, request }) => {
  // log in, then create an API client with an Authorization header
});

test.afterEach(async () => {
  await api?.dispose();
});

test('order lifecycle', async () => {

});
`,
    solution: `import { test, expect, type APIRequestContext } from '@playwright/test';

let api: APIRequestContext;

test.beforeEach(async ({ playwright, baseURL, request }) => {
  const login = await request.post('/api/login', ${LOGIN});
  const { token } = await login.json();
  api = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { Authorization: 'Bearer ' + token },
  });
});

test.afterEach(async () => {
  await api?.dispose();
});

test('order lifecycle', async () => {
  const created = await api.post('/api/orders', { data: { items: [{ productId: 3, quantity: 2 }] } });
  expect(created.status()).toBe(201);
  const order = await created.json();
  expect(order).toMatchObject({ status: 'processing', total: 18 });

  const read = await api.get('/api/orders/' + order.id);
  expect(read.status()).toBe(200);
  expect((await read.json()).id).toBe(order.id);

  const cancelled = await api.patch('/api/orders/' + order.id, { data: { status: 'cancelled' } });
  expect(cancelled.status()).toBe(200);
  expect((await cancelled.json()).status).toBe('cancelled');

  const removed = await api.delete('/api/orders/' + order.id);
  expect(removed.status()).toBe(204);

  const gone = await api.get('/api/orders/' + order.id);
  expect(gone.status()).toBe(404);
});

test('an order needs at least one item', async () => {
  const res = await api.post('/api/orders', { data: { items: [] } });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toBe('items must be a non-empty array');
});
`,
    checks: {
      mustUse: [
        { pattern: 'request\\.newContext\\(', label: 'Builds a client with request.newContext()' },
        { pattern: '\\.patch\\(', label: 'Updates with PATCH' },
        { pattern: '\\.delete\\(', label: 'Deletes with DELETE' },
        { pattern: '404', label: 'Verifies the delete with a 404' },
      ],
    },
    mutation: { description: 'DELETE returns 204 but the order is never actually removed', api: 'delete-noop' },
  },

  {
    id: 'api-schema',
    chapter: 'api',
    title: 'Validating response shape',
    page: '/api/products',
    content: `
<p>Checking a couple of fields isn't enough when other teams consume your API. <strong>Contract tests</strong> check the shape of every object: field names and types. Asymmetric matchers let you describe a shape instead of exact values:</p>
<pre data-lang="typescript">expect(user).toEqual({
  id: expect.any(Number),
  email: expect.stringMatching(/@/),
  name: expect.any(String),
  createdAt: expect.any(String),
});

expect(list).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Ada' })]));
expect(res.headers()['content-type']).toContain('application/json');</pre>
<p>Pass query-string parameters with <code>params</code> instead of building URLs by hand:</p>
<pre data-lang="typescript">await request.get('/api/products', { params: { q: 'cable', inStock: true } });</pre>
<p>In bigger projects, teams often validate against a JSON Schema or a <code>zod</code> schema. The idea is the same.</p>`,
    task: [
      'Test 1: <code>GET /api/products</code> returns JSON, at least one product, and <strong>every</strong> product exactly matches <code>{ id: number, name: string, price: number, inStock: boolean }</code>',
      'Test 2: with <code>params: { inStock: true }</code>, there are 4 products and every one has <code>inStock === true</code>',
    ],
    hints: [
      'Loop over the array and use <code>toEqual</code> with <code>expect.any(Number)</code> and friends.',
    ],
    starter: IMPORT + `test('products match the contract', async ({ request }) => {

});

test('the inStock filter works', async ({ request }) => {

});
`,
    solution: IMPORT + `test('products match the contract', async ({ request }) => {
  const res = await request.get('/api/products');
  expect(res.ok()).toBeTruthy();
  expect(res.headers()['content-type']).toContain('application/json');

  const products = await res.json();
  expect(products.length).toBeGreaterThan(0);
  for (const product of products) {
    expect(product).toEqual({
      id: expect.any(Number),
      name: expect.any(String),
      price: expect.any(Number),
      inStock: expect.any(Boolean),
    });
  }
});

test('the inStock filter works', async ({ request }) => {
  const res = await request.get('/api/products', { params: { inStock: true } });
  const products = await res.json();
  expect(products).toHaveLength(4);
  for (const product of products) expect(product.inStock).toBe(true);
});
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'expect\\.any\\(', label: 'Checks types with expect.any()' },
        { pattern: 'params\\s*:', label: 'Sends query params with params' },
      ],
    },
    mutation: { description: 'the API started returning prices as strings ("89.00")', api: 'products-string-price' },
  },

  {
    id: 'api-polling',
    chapter: 'api',
    title: 'Eventual consistency: expect.poll',
    page: '/api/products',
    content: `
<p>Real backends are asynchronous. Orders get processed by queues and emails go out later. Don't add sleeps. <strong>Poll</strong> until the expected state appears, or time out:</p>
<pre data-lang="typescript">await expect.poll(async () =&gt; {
  const res = await request.get('/api/jobs/' + id);
  return (await res.json()).state;
}, {
  message: 'job should finish',
  timeout: 10_000,
  intervals: [250, 500, 1000],   // optional back-off
}).toBe('done');

// Or retry a whole block of assertions until it passes:
await expect(async () =&gt; {
  const res = await request.get('/api/jobs/' + id);
  expect(res.status()).toBe(200);
  expect((await res.json()).state).toBe('done');
}).toPass({ timeout: 10_000 });</pre>
<p>This test also uses the <code>request</code> fixture's <strong>cookie jar</strong>: after <code>POST /api/login</code>, later calls in the same test are signed in automatically.</p>
${API_REFERENCE}`,
    task: [
      'Log in with <code>request.post(\'/api/login\', …)</code>',
      'Create an <strong>express</strong> order for a Mechanical Keyboard (<code>productId: 1</code>) and assert its status is <code>processing</code>',
      'Poll <code>GET /api/orders/:id</code> until the status is <code>shipped</code> (it takes about 2s)',
      'Do <strong>not</strong> use <code>waitForTimeout</code>',
    ],
    hints: [
      'Give the poll a <code>timeout</code> comfortably above 2 seconds, for example <code>10_000</code>.',
    ],
    starter: IMPORT + `test('express orders ship automatically', async ({ request }) => {

});
`,
    solution: IMPORT + `test('express orders ship automatically', async ({ request }) => {
  await request.post('/api/login', ${LOGIN});

  const res = await request.post('/api/orders', {
    data: { items: [{ productId: 1, quantity: 1 }], shipping: 'express' },
  });
  expect(res.status()).toBe(201);
  const order = await res.json();
  expect(order.status).toBe('processing');

  await expect.poll(async () => {
    const latest = await request.get('/api/orders/' + order.id);
    return (await latest.json()).status;
  }, { timeout: 10_000 }).toBe('shipped');
});
`,
    checks: {
      mustUse: [{ pattern: 'expect\\.poll\\(|\\.toPass\\(', label: 'Polls with expect.poll() or toPass()' }],
      mustNotUse: [{ pattern: 'waitForTimeout\\(', label: 'No fixed sleeps (waitForTimeout)' }],
    },
    mutation: { description: 'express orders get stuck in "processing" forever', api: 'never-ships' },
  },

  // ───────────────────────────── Network mocking ─────────────────────────────
  {
    id: 'modify-responses',
    chapter: 'mocking',
    title: 'Patching real responses',
    page: '/users.html',
    content: `
<p>Sometimes you want the <em>real</em> backend response with one small change, for example to add an edge case or flip a feature flag. <code>route.fetch()</code> performs the real request, then you fulfill with a modified copy:</p>
<pre data-lang="typescript">await page.route('**/api/settings', async (route) =&gt; {
  const response = await route.fetch();          // real network call
  const json = await response.json();
  json.featureFlags.newCheckout = true;          // tweak it
  await route.fulfill({ response, json });       // keep status + headers, swap the body
});</pre>
<p>Related tools:</p>
<ul>
  <li><code>page.routeFromHAR('api.har', { url: '**/api/**', update: false })</code> replays a recorded HAR file, a whole recorded backend.</li>
  <li><code>page.unroute(url)</code> removes a handler. <code>context.route()</code> intercepts for every page in the context.</li>
  <li><code>route.continue({ headers: {…}, postData: … })</code> modifies the <em>request</em> instead of the response.</li>
</ul>`,
    task: [
      'Intercept <code>**/api/users</code>, fetch the real response, and append <code>{ id: 99, name: \'Test Engineer\' }</code>',
      'Open <code>/users.html</code>',
      'Assert the list shows the 3 real members followed by <code>Test Engineer</code>',
      'Assert the member count says <code>"4 members"</code>',
    ],
    hints: [
      'The real members are Ada Lovelace, Alan Turing and Katherine Johnson.',
    ],
    starter: IMPORT + `test('an extra team member is shown', async ({ page }) => {

});
`,
    solution: IMPORT + `test('an extra team member is shown', async ({ page }) => {
  await page.route('**/api/users', async (route) => {
    const response = await route.fetch();
    const users = await response.json();
    users.push({ id: 99, name: 'Test Engineer' });
    await route.fulfill({ response, json: users });
  });

  await page.goto('/users.html');

  await expect(page.getByRole('listitem')).toHaveText([
    'Ada Lovelace',
    'Alan Turing',
    'Katherine Johnson',
    'Test Engineer',
  ]);
  await expect(page.getByTestId('member-count')).toHaveText('4 members');
});
`,
    checks: {
      mustUse: [
        { pattern: 'route\\.fetch\\(', label: 'Fetches the real response with route.fetch()' },
        { pattern: '\\.fulfill\\(', label: 'Responds with route.fulfill()' },
      ],
    },
    mutation: {
      description: 'the Team page silently drops everyone after the third member',
      pages: { 'users.html': `const __ru = renderUsers; renderUsers = function (users) { __ru(users.slice(0, 3)); };` },
    },
  },

  {
    id: 'wait-for-request',
    chapter: 'mocking',
    title: 'Asserting outgoing requests',
    page: '/contact.html',
    content: `
<p>A form can <em>look</em> fine and still send the wrong data to the backend. Catch that by inspecting the request the page sends:</p>
<pre data-lang="typescript">// 1. start waiting BEFORE the action that triggers the request
const requestPromise  = page.waitForRequest('**/api/subscribe');
const responsePromise = page.waitForResponse((r) =&gt; r.url().includes('/api/subscribe') &amp;&amp; r.status() === 201);

// 2. trigger it
await page.getByRole('button', { name: 'Subscribe' }).click();

// 3. inspect
const request = await requestPromise;
expect(request.method()).toBe('POST');
expect(request.postDataJSON()).toEqual({ email: 'ada@pixel.dev' });
expect(request.headers()['content-type']).toContain('application/json');

const response = await responsePromise;
expect(await response.json()).toMatchObject({ ok: true });</pre>
<p>If you await <code>waitForRequest</code> <em>after</em> clicking, the request may already be gone and the test hangs. Always create the promise first.</p>
<p>To watch all traffic, use <code>page.on('request', (r) =&gt; console.log(r.method(), r.url()))</code>. The output appears in the Results panel.</p>`,
    task: [
      'On <code>/contact.html</code>, fill in Name <code>Ada Lovelace</code>, Email <code>ada@pixel.dev</code>, Topic <code>Returns &amp; refunds</code> (value <code>returns</code>), Message <code>My keyboard arrived broken.</code>',
      'Wait for the request to <code>**/api/contact</code> while clicking <code>"Send message"</code>',
      'Assert it is a <code>POST</code> whose JSON body is exactly <code>{ name, email, topic: \'returns\', message }</code>',
      'Assert the response status is <code>201</code>',
      'Assert the status message reads <code>"Thanks, Ada Lovelace! We will reply within 24 hours."</code>',
    ],
    hints: [
      'The confirmation has <code>role="status"</code>.',
    ],
    starter: IMPORT + `test('the contact form sends the right data', async ({ page }) => {
  await page.goto('/contact.html');

});
`,
    solution: IMPORT + `test('the contact form sends the right data', async ({ page }) => {
  await page.goto('/contact.html');
  await page.getByLabel('Name').fill('Ada Lovelace');
  await page.getByLabel('Email').fill('ada@pixel.dev');
  await page.getByLabel('Topic').selectOption('returns');
  await page.getByLabel('Message').fill('My keyboard arrived broken.');

  const requestPromise = page.waitForRequest('**/api/contact');
  const responsePromise = page.waitForResponse('**/api/contact');
  await page.getByRole('button', { name: 'Send message' }).click();

  const request = await requestPromise;
  expect(request.method()).toBe('POST');
  expect(request.postDataJSON()).toEqual({
    name: 'Ada Lovelace',
    email: 'ada@pixel.dev',
    topic: 'returns',
    message: 'My keyboard arrived broken.',
  });

  const response = await responsePromise;
  expect(response.status()).toBe(201);

  await expect(page.getByRole('status')).toHaveText('Thanks, Ada Lovelace! We will reply within 24 hours.');
});
`,
    checks: {
      mustUse: [
        { pattern: 'waitForRequest\\(|waitForResponse\\(', label: 'Waits for the network call' },
        { pattern: 'postDataJSON\\(\\)', label: 'Inspects the body with postDataJSON()' },
      ],
    },
    mutation: {
      description: 'the form always sends topic "general", whatever you pick',
      pages: { 'contact.html': `const __bp = buildPayload; buildPayload = function () { return { ...__bp(), topic: 'general' }; };` },
    },
  },

  {
    id: 'mock-errors-latency',
    chapter: 'mocking',
    title: 'Simulating failures & slow networks',
    page: '/contact.html',
    content: `
<p>Error handling is where real bugs hide, and it's hard to trigger against a healthy backend. With routing you can make the network fail on demand:</p>
<pre data-lang="typescript">// server errors
await page.route('**/api/save', (route) =&gt; route.fulfill({ status: 500, json: { error: 'boom' } }));
await page.route('**/api/save', (route) =&gt; route.fulfill({ status: 503, body: 'Service Unavailable' }));

// network failures (no response at all)
await page.route('**/api/save', (route) =&gt; route.abort('failed'));      // or 'timedout', 'connectionrefused'

// slow network: delay inside the handler, then let it through
await page.route('**/api/save', async (route) =&gt; {
  await new Promise((resolve) =&gt; setTimeout(resolve, 1500));
  await route.continue();
});

// go fully offline
await context.setOffline(true);</pre>
<p>A delay <em>inside a route handler</em> simulates the server being slow. That's fine, and different from a <code>waitForTimeout</code> in your test, which only makes the test slow.</p>`,
    task: [
      'Fill in the contact form with any valid values (a helper function keeps this short)',
      'Test 1: mock <code>**/api/contact</code> with a <code>500</code> → the alert reads <code>"Something went wrong. Please try again."</code> and <code>"Send message"</code> is enabled again',
      'Test 2: <code>abort</code> the request → the same alert appears',
      '<em>Bonus:</em> delay the request by 1.5s and assert the button reads <code>"Sending..."</code> and is disabled while waiting',
    ],
    hints: [
      'A helper: <code>async function fillForm(page: Page) { … }</code>. Import <code>type Page</code> from <code>@playwright/test</code>.',
    ],
    starter: `import { test, expect, type Page } from '@playwright/test';

async function fillForm(page: Page) {
  await page.goto('/contact.html');
  await page.getByLabel('Name').fill('Ada Lovelace');
  await page.getByLabel('Email').fill('ada@pixel.dev');
  await page.getByLabel('Message').fill('Hello!');
}

test('shows an error when the server fails', async ({ page }) => {

});
`,
    solution: `import { test, expect, type Page } from '@playwright/test';

async function fillForm(page: Page) {
  await page.goto('/contact.html');
  await page.getByLabel('Name').fill('Ada Lovelace');
  await page.getByLabel('Email').fill('ada@pixel.dev');
  await page.getByLabel('Message').fill('Hello!');
}

test('shows an error when the server fails', async ({ page }) => {
  await page.route('**/api/contact', (route) => route.fulfill({ status: 500, json: { error: 'boom' } }));
  await fillForm(page);
  await page.getByRole('button', { name: 'Send message' }).click();

  await expect(page.getByRole('alert')).toHaveText('Something went wrong. Please try again.');
  await expect(page.getByRole('button', { name: 'Send message' })).toBeEnabled();
});

test('shows an error when the network is down', async ({ page }) => {
  await page.route('**/api/contact', (route) => route.abort('failed'));
  await fillForm(page);
  await page.getByRole('button', { name: 'Send message' }).click();

  await expect(page.getByRole('alert')).toHaveText('Something went wrong. Please try again.');
});

test('shows a sending state on a slow network', async ({ page }) => {
  await page.route('**/api/contact', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await fillForm(page);
  await page.getByRole('button', { name: 'Send message' }).click();

  await expect(page.getByRole('button', { name: 'Sending...' })).toBeDisabled();
  await expect(page.getByRole('status')).toContainText('Thanks, Ada Lovelace');
});
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'status\\s*:\\s*5\\d\\d', label: 'Mocks a 5xx server error' },
        { pattern: '\\.abort\\(', label: 'Simulates a network failure with route.abort()' },
      ],
    },
    mutation: {
      description: 'the form shows "Thanks!" even when sending failed',
      pages: { 'contact.html': `handleResponse = function (ok, payload) { setSending(false); showThanks(payload.name); };` },
    },
  },

  // ───────────────────────────── Real-world patterns ─────────────────────────────
  {
    id: 'hybrid-ui-api',
    chapter: 'patterns',
    title: 'Seed via API, verify in UI and API',
    page: '/orders.html',
    content: `
<p>Senior QA engineers mix the two layers in one test:</p>
<ol>
  <li><strong>Arrange via API.</strong> Create the data you need directly. It's fast and doesn't depend on unrelated UI.</li>
  <li><strong>Act via UI.</strong> Exercise the feature the way a user would.</li>
  <li><strong>Assert in both.</strong> Check what the user sees, <em>and</em> check the backend state through the API.</li>
</ol>
<pre data-lang="typescript">// arrange
await page.request.post('/api/login', { data: creds });
const order = await (await page.request.post('/api/orders', { data: { items: [{ productId: 2 }] } })).json();

// act
await page.goto('/orders.html');
const row = page.getByRole('row').filter({ hasText: order.id });
await row.getByRole('button', { name: 'Cancel' }).click();

// assert: UI…
await expect(row).toContainText('Cancelled');
// …and the source of truth
const fresh = await (await page.request.get('/api/orders/' + order.id)).json();
expect(fresh.status).toBe('cancelled');</pre>
<p>Why check the API too? A UI can show <em>"Cancelled"</em> while the request to the server failed or never went out. Only the backend knows the truth.</p>
${API_REFERENCE}`,
    task: [
      'Log in and create a <strong>standard</strong> order for 1 × Mechanical Keyboard (<code>productId: 1</code>) using <code>page.request</code>',
      'Open <code>/orders.html</code> and find the table <strong>row</strong> containing that order\'s id',
      'Assert the row shows <code>Processing</code> and <code>$89.00</code>',
      'Click the row\'s <code>"Cancel"</code> button and assert the row shows <code>Cancelled</code>',
      'Assert via the API that the order\'s status is now <code>cancelled</code>',
    ],
    hints: [
      'Use <code>page.request</code>, not <code>request</code>, so the browser shares the login cookie.',
    ],
    starter: IMPORT + `test('cancelling in the UI cancels on the server', async ({ page }) => {
  // Arrange (API)

  // Act (UI)

  // Assert (UI + API)
});
`,
    solution: IMPORT + `test('cancelling in the UI cancels on the server', async ({ page }) => {
  // Arrange (API)
  await page.request.post('/api/login', ${LOGIN});
  const created = await page.request.post('/api/orders', { data: { items: [{ productId: 1, quantity: 1 }] } });
  expect(created.status()).toBe(201);
  const order = await created.json();

  // Act (UI)
  await page.goto('/orders.html');
  const row = page.getByRole('row').filter({ hasText: order.id });
  await expect(row).toContainText('Processing');
  await expect(row).toContainText('$89.00');
  await row.getByRole('button', { name: 'Cancel' }).click();

  // Assert (UI + API)
  await expect(row).toContainText('Cancelled');
  const fresh = await page.request.get('/api/orders/' + order.id);
  expect((await fresh.json()).status).toBe('cancelled');
});
`,
    checks: {
      mustUse: [
        { pattern: 'page\\.request\\.post\\(', label: 'Seeds data with page.request' },
        { pattern: 'page\\.goto\\(', label: 'Exercises the UI' },
        { pattern: 'page\\.request\\.get\\(|request\\.get\\(', label: 'Verifies the backend through the API' },
      ],
    },
    mutation: {
      description: 'the Cancel button only changes the label on screen and never tells the server',
      pages: {
        'orders.html': `cancelOrder = function (id) { const o = currentOrders.find((x) => x.id === id); if (o) o.status = 'cancelled'; renderOrders(currentOrders); };`,
      },
    },
  },
];
