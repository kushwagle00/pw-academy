// Lesson catalogue.
//
// Every lesson is graded in three ways:
//   1. Your tests must pass against the real practice site.
//   2. Your code must use the API the lesson teaches (checks.mustUse / mustNotUse).
//   3. Your tests must FAIL against a "mutant" — a copy of the site with a bug injected
//      (mutation.pages). This proves your assertions actually test something.

import { qaLessons } from './lessons-qa.js';
import { pythonLessons } from './lessons-python.js';
import { csharpLessons } from './lessons-csharp.js';

// Per-language versions of each lesson, keyed by lesson id. They replace the TypeScript text,
// code and checks; the page under test and the hidden bug stay the same in every language.
const VARIANTS = { python: pythonLessons, csharp: csharpLessons };

const IMPORT = "import { test, expect } from '@playwright/test';\n\n";

export const chapters = [
  { id: 'basics', title: 'Getting started' },
  { id: 'forms', title: 'Forms & input' },
  { id: 'lists', title: 'Working with many elements' },
  { id: 'waiting', title: 'Waiting & events' },
  { id: 'structure', title: 'Organising tests' },
  { id: 'fixtures', title: 'Fixtures & configuration' },
  { id: 'api', title: 'API testing' },
  { id: 'mocking', title: 'Network mocking' },
  { id: 'patterns', title: 'Real-world patterns' },
  { id: 'capstone', title: 'Capstone' },
  { id: 'free', title: 'Free practice' },
];

const baseLessons = [
  // ───────────────────────────── Chapter 1 ─────────────────────────────
  {
    id: 'first-test',
    chapter: 'basics',
    title: 'Your first test',
    page: '/welcome.html',
    content: `
<p>Playwright Test is a test runner plus a browser automation library. A test is an <code>async</code> function that receives <strong>fixtures</strong>. The one you'll use most is <code>page</code>: a brand-new browser tab, isolated from every other test.</p>
<pre data-lang="typescript">import { test, expect } from '@playwright/test';

test('sign-in page has the right title', async ({ page }) => {
  await page.goto('/login.html');
  await expect(page).toHaveTitle('Sign in · Pixel Market');
});</pre>
<ul>
  <li><code>page.goto('/login.html')</code> opens a URL. Relative URLs are resolved against the <code>baseURL</code> in the config, which here points at the <strong>Pixel Market</strong> practice site.</li>
  <li>Almost every Playwright call returns a Promise, so <strong>always <code>await</code></strong>. A missing <code>await</code> is the #1 beginner bug.</li>
  <li><code>expect(page).toHaveTitle()</code> is a <em>web-first assertion</em>: it keeps retrying until the title matches or the timeout runs out.</li>
</ul>
<p>Click the <strong>Page</strong> tab under the editor at any time to look at the page you're testing.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Assert that the page title is exactly <code>"Pixel Market"</code>',
    ],
    hints: [
      'You need two lines: one <code>await page.goto(...)</code> and one <code>await expect(page).toHaveTitle(...)</code>.',
    ],
    starter: IMPORT + `test('welcome page has the right title', async ({ page }) => {
  // 1. Go to /welcome.html
  // 2. Assert the page title is "Pixel Market"
});
`,
    solution: IMPORT + `test('welcome page has the right title', async ({ page }) => {
  await page.goto('/welcome.html');
  await expect(page).toHaveTitle('Pixel Market');
});
`,
    checks: {
      mustUse: [
        { pattern: 'page\\.goto\\(', label: 'Navigates with page.goto()' },
        { pattern: 'toHaveTitle\\(', label: 'Asserts with toHaveTitle()' },
      ],
    },
    mutation: {
      description: 'the page title was changed to "Pixel Mart"',
      pages: { 'welcome.html': `document.title = 'Pixel Mart';` },
    },
  },

  {
    id: 'get-by-role',
    chapter: 'basics',
    title: 'Locating elements by role',
    page: '/welcome.html',
    content: `
<p>A <strong>locator</strong> describes how to find an element. Locators are <em>lazy</em>: nothing is looked up until you act on it or assert on it, and it is looked up again every time.</p>
<p>The recommended locator is <code>getByRole()</code>. It finds elements the way a user or screen reader sees them: by their accessible role and name.</p>
<pre data-lang="typescript">// On /login.html
const signIn = page.getByRole('button', { name: 'Sign in' });
await expect(signIn).toBeVisible();

await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();</pre>
<table>
  <tr><th>Role</th><th>Typical HTML</th></tr>
  <tr><td><code>heading</code></td><td><code>&lt;h1&gt;</code>…<code>&lt;h6&gt;</code></td></tr>
  <tr><td><code>link</code></td><td><code>&lt;a href&gt;</code></td></tr>
  <tr><td><code>button</code></td><td><code>&lt;button&gt;</code>, <code>&lt;input type=submit&gt;</code></td></tr>
  <tr><td><code>textbox</code></td><td><code>&lt;input&gt;</code>, <code>&lt;textarea&gt;</code></td></tr>
  <tr><td><code>checkbox</code></td><td><code>&lt;input type=checkbox&gt;</code></td></tr>
  <tr><td><code>list</code> / <code>listitem</code></td><td><code>&lt;ul&gt;</code> / <code>&lt;li&gt;</code></td></tr>
</table>
<p>By default <code>name</code> is a case-insensitive <em>substring</em> match. Pass <code>exact: true</code> for a full match. Locators are also <strong>strict</strong>: if an action matches more than one element, Playwright throws instead of guessing.</p>
<p><strong>Tip:</strong> not sure what role or name something has? Click <strong>Pick</strong> above the page preview, then click the element. The Inspector shows its role, accessible name and a suggested locator. You can also type a locator there to see what it matches.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Assert the heading <code>"Welcome to Pixel Market"</code> is visible',
      'Assert the link <code>"Start shopping"</code> is visible',
    ],
    hints: [
      'Use <code>page.getByRole(\'heading\', { name: \'Welcome to Pixel Market\' })</code>.',
      'Links have the role <code>\'link\'</code>.',
    ],
    starter: IMPORT + `test('welcome page shows the hero', async ({ page }) => {
  await page.goto('/welcome.html');

  // Assert the main heading and the "Start shopping" link are visible
});
`,
    solution: IMPORT + `test('welcome page shows the hero', async ({ page }) => {
  await page.goto('/welcome.html');

  await expect(page.getByRole('heading', { name: 'Welcome to Pixel Market' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start shopping' })).toBeVisible();
});
`,
    checks: {
      mustUse: [
        { pattern: 'getByRole\\(', label: 'Uses page.getByRole()' },
        { pattern: 'toBeVisible\\(', label: 'Asserts with toBeVisible()' },
      ],
    },
    mutation: {
      description: 'the heading text was changed to "Welcome to Pixel Mart"',
      pages: { 'welcome.html': `document.querySelector('h1').textContent = 'Welcome to Pixel Mart';` },
    },
  },

  {
    id: 'text-assertions',
    chapter: 'basics',
    title: 'Text & text assertions',
    page: '/welcome.html',
    content: `
<p>When an element has no useful role, find it by the text it shows with <code>getByText()</code>. Like role names, it matches a case-insensitive substring unless you pass <code>{ exact: true }</code>.</p>
<pre data-lang="typescript">const hint = page.getByText('Demo account');      // matches part of the text
await expect(hint).toContainText('pixel123');      // substring check
await expect(hint).toHaveText(/password pixel\\d+/); // regex check</pre>
<table>
  <tr><th>Assertion</th><th>Passes when the element's text…</th></tr>
  <tr><td><code>toHaveText('…')</code></td><td>is exactly this, ignoring surrounding whitespace</td></tr>
  <tr><td><code>toHaveText(/…/)</code></td><td>matches the regex</td></tr>
  <tr><td><code>toContainText('…')</code></td><td>contains this substring</td></tr>
</table>
<p>As a last resort you can also use CSS with <code>page.locator('footer')</code>. CSS is tied to implementation details, so prefer role, label and text locators.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Locate the tagline with <code>getByText(\'Hand-picked gadgets\')</code>',
      'Assert its full text is exactly <code>"Hand-picked gadgets for curious people."</code>',
    ],
    hints: [
      '<code>toHaveText</code> compares the whole text, so a partial locator plus a full assertion catches more bugs.',
    ],
    starter: IMPORT + `test('tagline is correct', async ({ page }) => {
  await page.goto('/welcome.html');

  // Find the tagline by text, then assert its exact text
});
`,
    solution: IMPORT + `test('tagline is correct', async ({ page }) => {
  await page.goto('/welcome.html');

  const tagline = page.getByText('Hand-picked gadgets');
  await expect(tagline).toHaveText('Hand-picked gadgets for curious people.');
});
`,
    checks: {
      mustUse: [
        { pattern: 'getByText\\(', label: 'Uses page.getByText()' },
        { pattern: 'toHaveText\\(', label: 'Asserts with toHaveText()' },
      ],
    },
    mutation: {
      description: 'the tagline was changed to "Hand-picked gadgets for everyone."',
      pages: { 'welcome.html': `document.querySelector('.tagline').textContent = 'Hand-picked gadgets for everyone.';` },
    },
  },

  {
    id: 'click-navigate',
    chapter: 'basics',
    title: 'Clicking & navigation',
    page: '/welcome.html',
    content: `
<p>Actions like <code>click()</code> <strong>auto-wait</strong>. Before clicking, Playwright waits until the element is attached, visible, stable (not animating), enabled, and not covered by another element. You almost never need manual waits.</p>
<pre data-lang="typescript">await page.getByRole('link', { name: 'Sign in' }).click();

await expect(page).toHaveURL(/\\/login\\.html$/);   // regex: just check the path
await expect(page).toHaveURL('/login.html');        // or the full URL, relative to baseURL</pre>
<p>Other common actions: <code>dblclick()</code>, <code>hover()</code>, <code>focus()</code>, and <code>click({ button: 'right' })</code>.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Click the <code>"Start shopping"</code> link',
      'Assert the URL ends in <code>/shop.html</code>',
      'Assert the heading <code>"Shop"</code> is visible',
    ],
    hints: [
      'A regex like <code>/shop\\.html/</code> works well with <code>toHaveURL</code>.',
    ],
    starter: IMPORT + `test('start shopping goes to the shop', async ({ page }) => {
  await page.goto('/welcome.html');

  // Click "Start shopping", then check where you landed
});
`,
    solution: IMPORT + `test('start shopping goes to the shop', async ({ page }) => {
  await page.goto('/welcome.html');

  await page.getByRole('link', { name: 'Start shopping' }).click();

  await expect(page).toHaveURL(/shop\\.html/);
  await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
});
`,
    checks: {
      mustUse: [
        { pattern: '\\.click\\(', label: 'Performs a click()' },
        { pattern: 'toHaveURL\\(', label: 'Asserts with toHaveURL()' },
      ],
    },
    mutation: {
      description: 'the "Start shopping" link was pointed at /todo.html',
      pages: { 'welcome.html': `document.getElementById('cta').setAttribute('href', '/todo.html');` },
    },
  },

  // ───────────────────────────── Chapter 2 ─────────────────────────────
  {
    id: 'fill-forms',
    chapter: 'forms',
    title: 'Filling in forms',
    page: '/login.html',
    content: `
<p>Form fields are easiest to find by their <strong>label</strong>: that's how a user identifies them.</p>
<pre data-lang="typescript">await page.getByLabel('Email').fill('grace@pixel.dev');
await page.getByPlaceholder('Search products').fill('cable');
await page.getByRole('textbox', { name: 'Email' }).clear();

await page.getByLabel('Password').press('Enter');   // press a key in a field</pre>
<ul>
  <li><code>fill()</code> clears the field, then sets the whole value in one go. It is fast and reliable.</li>
  <li><code>pressSequentially('abc')</code> types one key at a time. Use it only when the page reacts to each keystroke.</li>
  <li><code>getByLabel</code> works with <code>&lt;label for&gt;</code>, wrapping labels, and <code>aria-label</code>.</li>
</ul>
<p>The practice login accepts any email address with the password <code>pixel123</code>.</p>`,
    task: [
      'Open <code>/login.html</code>',
      'Fill <strong>Email</strong> with <code>ada@pixel.dev</code> and <strong>Password</strong> with <code>pixel123</code>',
      'Click the <code>"Sign in"</code> button',
      'Assert the heading <code>"Hello, Ada"</code> is visible on the dashboard',
    ],
    hints: [
      'The submit control is a button named "Sign in". The nav also has a <em>link</em> called "Sign in", which is why the role matters.',
    ],
    starter: IMPORT + `test('user can sign in', async ({ page }) => {
  await page.goto('/login.html');

  // Fill the form, submit it, check the greeting
});
`,
    solution: IMPORT + `test('user can sign in', async ({ page }) => {
  await page.goto('/login.html');

  await page.getByLabel('Email').fill('ada@pixel.dev');
  await page.getByLabel('Password').fill('pixel123');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('heading', { name: 'Hello, Ada' })).toBeVisible();
});
`,
    checks: {
      mustUse: [
        { pattern: 'getByLabel\\(', label: 'Uses page.getByLabel()' },
        { pattern: '\\.fill\\(', label: 'Types with fill()' },
      ],
    },
    mutation: {
      description: 'the dashboard greets everyone as "Guest"',
      pages: { 'dashboard.html': `document.getElementById('greeting').textContent = 'Hello, Guest';` },
    },
  },

  {
    id: 'error-states',
    chapter: 'forms',
    title: 'Testing error states',
    page: '/login.html',
    content: `
<p>Good test suites check the <strong>unhappy paths</strong> too. Error messages often use <code>role="alert"</code>, which makes them easy to target.</p>
<pre data-lang="typescript">await expect(page.getByRole('alert')).toHaveText('Email is required');

// .not flips any assertion
await expect(page).not.toHaveURL(/dashboard/);
await expect(page.getByRole('alert')).not.toBeVisible();   // same as toBeHidden()</pre>
<p>Hidden elements (<code>hidden</code>, <code>display: none</code>, <code>aria-hidden</code>) are ignored by <code>getByRole</code>, so the alert can only be found once it is shown.</p>`,
    task: [
      'Open <code>/login.html</code>',
      'Sign in as <code>ada@pixel.dev</code> with the <em>wrong</em> password <code>hunter2</code>',
      'Assert the alert says <code>"Invalid email or password"</code>',
      'Assert you are still on <code>/login.html</code>',
      '<em>Bonus:</em> add a second test: submitting with an empty email shows <code>"Email is required"</code>',
    ],
    hints: [
      '<code>page.getByRole(\'alert\')</code> finds the error banner.',
    ],
    starter: IMPORT + `test('wrong password shows an error', async ({ page }) => {
  await page.goto('/login.html');

  // Try to sign in with a wrong password and check the error
});
`,
    solution: IMPORT + `test('wrong password shows an error', async ({ page }) => {
  await page.goto('/login.html');

  await page.getByLabel('Email').fill('ada@pixel.dev');
  await page.getByLabel('Password').fill('hunter2');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
  await expect(page).toHaveURL(/login\\.html/);
});

test('empty email is rejected', async ({ page }) => {
  await page.goto('/login.html');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Email is required');
});
`,
    checks: {
      mustUse: [
        { pattern: "getByRole\\(\\s*['\"\`]alert['\"\`]", label: "Finds the error with getByRole('alert')" },
      ],
    },
    mutation: {
      description: 'the login accepts any password',
      pages: {
        'login.html': `handleLogin = function (email) { sessionStorage.setItem('user', email || 'guest@pixel.dev'); location.href = '/dashboard.html'; };`,
      },
    },
  },

  {
    id: 'checkboxes-selects',
    chapter: 'forms',
    title: 'Checkboxes & dropdowns',
    page: '/shop.html',
    content: `
<pre data-lang="typescript">const remember = page.getByLabel('Remember me');
await remember.check();                 // or .uncheck(), or .setChecked(true)
await expect(remember).toBeChecked();

const sort = page.getByLabel('Sort by');
await sort.selectOption('price-desc');               // by value…
await sort.selectOption({ label: 'Price: high to low' }); // …or by visible label
await expect(sort).toHaveValue('price-desc');</pre>
<p><code>toHaveText</code> also accepts an <strong>array</strong> when the locator matches several elements. It checks the count, the order and every text in one assertion:</p>
<pre data-lang="typescript">const names = page.getByRole('list', { name: 'Products' }).getByRole('heading');
await expect(names).toHaveText(['Mechanical Keyboard', 'Wireless Mouse', '…']);</pre>`,
    task: [
      'Open <code>/shop.html</code>',
      'Tick <code>"In stock only"</code> and assert it is checked',
      'Sort by <code>"Price: low to high"</code>',
      'Assert the result count says <code>"Showing 4 products"</code> (test id <code>result-count</code>)',
      'Assert the product headings are, in order: <code>USB-C Cable</code>, <code>Wireless Mouse</code>, <code>Mechanical Keyboard</code>, <code>Noise-cancelling Headphones</code>',
    ],
    hints: [
      '<code>page.getByTestId(\'result-count\')</code> finds <code>data-testid="result-count"</code>.',
      'Scope the headings to the products list: <code>page.getByRole(\'list\', { name: \'Products\' }).getByRole(\'heading\')</code>.',
    ],
    starter: IMPORT + `test('filter and sort products', async ({ page }) => {
  await page.goto('/shop.html');

});
`,
    solution: IMPORT + `test('filter and sort products', async ({ page }) => {
  await page.goto('/shop.html');

  const inStock = page.getByLabel('In stock only');
  await inStock.check();
  await expect(inStock).toBeChecked();

  await page.getByLabel('Sort by').selectOption({ label: 'Price: low to high' });

  await expect(page.getByTestId('result-count')).toHaveText('Showing 4 products');
  await expect(page.getByRole('list', { name: 'Products' }).getByRole('heading')).toHaveText([
    'USB-C Cable',
    'Wireless Mouse',
    'Mechanical Keyboard',
    'Noise-cancelling Headphones',
  ]);
});
`,
    checks: {
      mustUse: [
        { pattern: '\\.check\\(', label: 'Ticks a checkbox with check()' },
        { pattern: 'selectOption\\(', label: 'Picks an option with selectOption()' },
      ],
    },
    mutation: {
      description: 'the "In stock only" filter no longer filters anything',
      pages: {
        'shop.html': `const __vp = visibleProducts;
visibleProducts = function () { const s = state.inStockOnly; state.inStockOnly = false; const r = __vp(); state.inStockOnly = s; return r; };
renderProducts();`,
      },
    },
  },

  // ───────────────────────────── Chapter 3 ─────────────────────────────
  {
    id: 'lists-count',
    chapter: 'lists',
    title: 'Lists & counting',
    page: '/todo.html',
    content: `
<p>A locator can match many elements. Acting on it would break strictness, but you can still <em>assert</em> on the whole set:</p>
<pre data-lang="typescript">const items = page.getByRole('listitem');
await expect(items).toHaveCount(2);
await expect(items).toHaveText(['Buy milk', 'Walk the dog']);</pre>
<p>Plain TypeScript works in tests, so loops are fine:</p>
<pre data-lang="typescript">const input = page.getByPlaceholder('What needs to be done?');
for (const todo of ['Buy milk', 'Walk the dog']) {
  await input.fill(todo);
  await input.press('Enter');
}</pre>`,
    task: [
      'Open <code>/todo.html</code>',
      'Add three todos by pressing <kbd>Enter</kbd>: <code>Buy milk</code>, <code>Walk the dog</code>, <code>Write tests</code>',
      'Assert there are exactly 3 list items',
      'Assert the counter (test id <code>todo-count</code>) says <code>"3 items left"</code>',
    ],
    hints: [
      'Use <code>press(\'Enter\')</code> on the input after filling it.',
    ],
    starter: IMPORT + `test('can add several todos', async ({ page }) => {
  await page.goto('/todo.html');

});
`,
    solution: IMPORT + `test('can add several todos', async ({ page }) => {
  await page.goto('/todo.html');

  const input = page.getByPlaceholder('What needs to be done?');
  for (const todo of ['Buy milk', 'Walk the dog', 'Write tests']) {
    await input.fill(todo);
    await input.press('Enter');
  }

  await expect(page.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByTestId('todo-count')).toHaveText('3 items left');
});
`,
    checks: {
      mustUse: [
        { pattern: 'toHaveCount\\(', label: 'Asserts with toHaveCount()' },
        { pattern: "\\.press\\(", label: 'Presses a key with press()' },
      ],
    },
    mutation: {
      description: 'the todo list silently stops accepting items after 2',
      pages: { 'todo.html': `const __add = addTodo; addTodo = function (t) { if (todos.length >= 2) return; __add(t); };` },
    },
  },

  {
    id: 'filter-locators',
    chapter: 'lists',
    title: 'Filtering & chaining locators',
    page: '/shop.html',
    content: `
<p>Real pages repeat the same button many times, like an <em>"Add to cart"</em> on every product. Narrow things down by <strong>chaining</strong> and <strong>filtering</strong>:</p>
<pre data-lang="typescript">// chain: search inside another locator
const cart = page.getByRole('list', { name: 'Cart items' });
await expect(cart.getByRole('listitem')).toHaveCount(0);

// filter: keep only the items that contain some text…
const mouse = page.getByRole('listitem').filter({ hasText: 'Wireless Mouse' });
await mouse.getByRole('button', { name: 'Add to cart' }).click();

// …or that contain another locator
page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'USB-C Cable' }) });
page.getByRole('listitem').filter({ hasNotText: 'Sold out' });</pre>`,
    task: [
      'Open <code>/shop.html</code>',
      'Add <strong>Noise-cancelling Headphones</strong> to the cart, using <code>filter()</code> to pick the right product',
      'Assert the cart count (test id <code>cart-count</code>) is <code>"1"</code>',
      'Assert the <code>"Cart items"</code> list contains <code>"Noise-cancelling Headphones"</code>',
      'Assert the cart total (test id <code>cart-total</code>) is <code>"Total: $199.00"</code>',
    ],
    hints: [
      'There are six "Add to cart" buttons, so clicking <code>getByRole(\'button\', { name: \'Add to cart\' })</code> on its own fails strict mode.',
      '<code>toContainText</code> is handy because cart rows also show the price.',
    ],
    starter: IMPORT + `test('add headphones to the cart', async ({ page }) => {
  await page.goto('/shop.html');

});
`,
    solution: IMPORT + `test('add headphones to the cart', async ({ page }) => {
  await page.goto('/shop.html');

  const product = page.getByRole('listitem').filter({ hasText: 'Noise-cancelling Headphones' });
  await product.getByRole('button', { name: 'Add to cart' }).click();

  await expect(page.getByTestId('cart-count')).toHaveText('1');
  await expect(page.getByRole('list', { name: 'Cart items' })).toContainText('Noise-cancelling Headphones');
  await expect(page.getByTestId('cart-total')).toHaveText('Total: $199.00');
});
`,
    checks: {
      mustUse: [{ pattern: '\\.filter\\(', label: 'Narrows a locator with filter()' }],
    },
    mutation: {
      description: 'every "Add to cart" button adds the Mechanical Keyboard',
      pages: { 'shop.html': `const __atc = addToCart; addToCart = function () { __atc(PRODUCTS[0].id); };` },
    },
  },

  {
    id: 'nth-first-last',
    chapter: 'lists',
    title: 'first(), last() & nth()',
    page: '/todo.html',
    content: `
<p>When order is what matters, pick by position:</p>
<pre data-lang="typescript">const items = page.getByRole('listitem');
await expect(items.first()).toHaveText('Buy milk');
await expect(items.last()).toHaveText('Write tests');
await items.nth(1).getByRole('checkbox').check();   // nth is zero-based
await expect(items.nth(1)).toHaveClass(/completed/);</pre>
<p>Use positions sparingly: they break when the order changes. Text or role is usually better.</p>
<p><strong>Substring trap:</strong> on this page <code>getByRole('button', { name: 'Completed' })</code> matches both <em>"Completed"</em> and <em>"Clear completed"</em>, so strict mode throws. Fix it with <code>{ name: 'Completed', exact: true }</code>.</p>`,
    task: [
      'Open <code>/todo.html</code> and add <code>Buy milk</code>, <code>Walk the dog</code>, <code>Write tests</code>',
      'Complete the <strong>second</strong> todo using <code>nth(1)</code> and assert it has the class <code>completed</code>',
      'Assert the counter says <code>"2 items left"</code>',
      'Click the <code>"Active"</code> filter',
      'Assert the <code>first()</code> item is <code>Buy milk</code> and the <code>last()</code> is <code>Write tests</code>',
    ],
    hints: [
      'Each todo has a checkbox inside it: <code>items.nth(1).getByRole(\'checkbox\')</code>.',
    ],
    starter: IMPORT + `test('complete the second todo', async ({ page }) => {
  await page.goto('/todo.html');

  const input = page.getByPlaceholder('What needs to be done?');
  for (const todo of ['Buy milk', 'Walk the dog', 'Write tests']) {
    await input.fill(todo);
    await input.press('Enter');
  }

  const items = page.getByRole('listitem');
  // your code here
});
`,
    solution: IMPORT + `test('complete the second todo', async ({ page }) => {
  await page.goto('/todo.html');

  const input = page.getByPlaceholder('What needs to be done?');
  for (const todo of ['Buy milk', 'Walk the dog', 'Write tests']) {
    await input.fill(todo);
    await input.press('Enter');
  }

  const items = page.getByRole('listitem');
  await items.nth(1).getByRole('checkbox').check();
  await expect(items.nth(1)).toHaveClass(/completed/);
  await expect(page.getByTestId('todo-count')).toHaveText('2 items left');

  await page.getByRole('button', { name: 'Active' }).click();
  await expect(items.first()).toHaveText('Buy milk');
  await expect(items.last()).toHaveText('Write tests');
});
`,
    checks: {
      mustUse: [
        { pattern: '\\.nth\\(', label: 'Picks by index with nth()' },
        { pattern: '\\.(first|last)\\(\\)', label: 'Uses first() or last()' },
      ],
    },
    mutation: {
      description: 'ticking any checkbox completes the first todo instead',
      pages: { 'todo.html': `toggleTodo = function () { const t = todos[0]; if (t) t.done = !t.done; render(); };` },
    },
  },

  // ───────────────────────────── Chapter 4 ─────────────────────────────
  {
    id: 'auto-waiting',
    chapter: 'waiting',
    title: 'Auto-waiting (no sleeps!)',
    page: '/report.html',
    content: `
<p>Web-first assertions such as <code>toBeVisible</code> and <code>toHaveText</code> <strong>retry automatically</strong> until they pass or time out (5 seconds by default). So you can assert on something that hasn't happened <em>yet</em>:</p>
<pre data-lang="typescript">await page.getByRole('button', { name: 'Save' }).click();
await expect(page.getByText('Saved!')).toBeVisible();          // waits for it
await expect(page.getByTestId('spinner')).toBeHidden();         // waits for it to go away
await expect(page.getByText('Done')).toBeVisible({ timeout: 10_000 }); // custom timeout</pre>
<p><strong>Never use <code>page.waitForTimeout()</code></strong> (a fixed sleep) to wait for the app. It is either too short, which makes the test flaky, or too long, which makes it slow. Assert on the state you expect and let Playwright wait.</p>`,
    task: [
      'Open <code>/report.html</code> and click <code>"Generate report"</code>',
      'Assert the spinner (test id <code>spinner</code>) is visible',
      'Assert the status message (<code>role="status"</code>) becomes <code>"Report ready: 42 rows"</code>',
      'Assert the spinner is hidden again',
      'Do <strong>not</strong> use <code>waitForTimeout</code>',
    ],
    hints: [
      'The report takes about 1.5 seconds. A plain <code>toHaveText</code> waits long enough.',
    ],
    starter: IMPORT + `test('generates a report', async ({ page }) => {
  await page.goto('/report.html');

});
`,
    solution: IMPORT + `test('generates a report', async ({ page }) => {
  await page.goto('/report.html');

  await page.getByRole('button', { name: 'Generate report' }).click();
  await expect(page.getByTestId('spinner')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Report ready: 42 rows');
  await expect(page.getByTestId('spinner')).toBeHidden();
});
`,
    checks: {
      mustUse: [{ pattern: 'toBeHidden\\(|not\\.toBeVisible\\(', label: 'Waits for the spinner to disappear' }],
      mustNotUse: [{ pattern: 'waitForTimeout\\(', label: 'No fixed sleeps (waitForTimeout)' }],
    },
    mutation: {
      description: 'report generation fails with "Report failed"',
      pages: { 'report.html': `finishReport = function () { spinner.hidden = true; button.disabled = false; statusEl.textContent = 'Report failed'; };` },
    },
  },

  {
    id: 'network-mocking',
    chapter: 'mocking',
    title: 'Mocking the network',
    page: '/users.html',
    content: `
<p>The Team page loads its data from <code>GET /api/users</code>. With <code>page.route()</code> you can intercept that request and answer it yourself. This lets you test edge cases without touching the backend:</p>
<pre data-lang="typescript">await page.route('**/api/users', async (route) => {
  await route.fulfill({ json: [{ id: 1, name: 'Test User' }] });
});
await page.goto('/users.html');   // register the route BEFORE the page makes the request

// simulate a server error
await page.route('**/api/users', (route) => route.fulfill({ status: 500 }));

// or let it through, or kill it
await page.route('**/*.png', (route) => route.abort());
await page.route('**/api/**', (route) => route.continue());</pre>
<p>The real API returns <em>Ada Lovelace, Alan Turing and Katherine Johnson</em>. Your test should only pass when your mock is used.</p>`,
    task: [
      'Mock <code>**/api/users</code> to return two users: <code>Grace Hopper</code> and <code>Margaret Hamilton</code>',
      'Open <code>/users.html</code>',
      'Assert the list items are exactly those two names, in that order',
      'Assert the member count (test id <code>member-count</code>) says <code>"2 members"</code>',
      '<em>Bonus:</em> second test: mock a <code>500</code> and assert the alert <code>"Could not load the team"</code>',
    ],
    hints: [
      '<code>route.fulfill({ json: [...] })</code> sets the body and the JSON content-type for you.',
      'Users need <code>id</code> and <code>name</code> fields.',
    ],
    starter: IMPORT + `test('shows the team from the API', async ({ page }) => {
  // 1. mock the API
  // 2. open the page
  // 3. assert on what is rendered
});
`,
    solution: IMPORT + `test('shows the team from the API', async ({ page }) => {
  await page.route('**/api/users', async (route) => {
    await route.fulfill({
      json: [
        { id: 1, name: 'Grace Hopper' },
        { id: 2, name: 'Margaret Hamilton' },
      ],
    });
  });

  await page.goto('/users.html');

  await expect(page.getByRole('listitem')).toHaveText(['Grace Hopper', 'Margaret Hamilton']);
  await expect(page.getByTestId('member-count')).toHaveText('2 members');
});

test('shows an error when the API fails', async ({ page }) => {
  await page.route('**/api/users', (route) => route.fulfill({ status: 500 }));
  await page.goto('/users.html');
  await expect(page.getByRole('alert')).toHaveText('Could not load the team');
});
`,
    checks: {
      mustUse: [
        { pattern: 'page\\.route\\(', label: 'Intercepts with page.route()' },
        { pattern: '\\.fulfill\\(', label: 'Responds with route.fulfill()' },
      ],
    },
    mutation: {
      description: 'the Team page only renders the first user it receives',
      pages: { 'users.html': `const __ru = renderUsers; renderUsers = function (users) { __ru(users.slice(0, 1)); };` },
    },
  },

  {
    id: 'api-testing',
    chapter: 'api',
    title: 'API testing with request',
    page: '/api/users',
    content: `
<p>Playwright can test HTTP APIs directly, with no browser involved. The <code>request</code> fixture shares the config's <code>baseURL</code>:</p>
<pre data-lang="typescript">test('health check', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.ok()).toBeTruthy();          // 2xx status
  expect(res.status()).toBe(200);

  const body = await res.json();
  expect(body).toEqual({ status: 'up' });
});

const created = await request.post('/api/things', { data: { name: 'x' } });  // JSON body</pre>
<p>Note: <code>toBe</code>, <code>toEqual</code>, <code>toHaveLength</code>, <code>toMatchObject</code> and friends are <strong>generic</strong> assertions. They check a value once, with no retrying and no <code>await</code>.</p>
<p>The API: <code>GET /api/users</code> returns 3 users. <code>POST /api/users</code> with <code>{ name }</code> returns <strong>201</strong> and the new user, which has an <code>id</code>.</p>`,
    task: [
      'Test 1: <code>GET /api/users</code> returns status <code>200</code>, 3 users, and the first is named <code>Ada Lovelace</code>',
      'Test 2: <code>POST /api/users</code> with <code>{ name: \'Grace Hopper\' }</code> returns <code>201</code> and a body with that name and an <code>id</code>',
    ],
    hints: [
      '<code>expect(users).toHaveLength(3)</code> and <code>expect(users[0].name).toBe(\'Ada Lovelace\')</code>.',
      '<code>expect(user).toMatchObject({ name: \'Grace Hopper\' })</code> ignores extra fields.',
    ],
    starter: IMPORT + `test('GET /api/users lists the team', async ({ request }) => {

});

test('POST /api/users creates a user', async ({ request }) => {

});
`,
    solution: IMPORT + `test('GET /api/users lists the team', async ({ request }) => {
  const res = await request.get('/api/users');
  expect(res.status()).toBe(200);

  const users = await res.json();
  expect(users).toHaveLength(3);
  expect(users[0].name).toBe('Ada Lovelace');
});

test('POST /api/users creates a user', async ({ request }) => {
  const res = await request.post('/api/users', { data: { name: 'Grace Hopper' } });
  expect(res.status()).toBe(201);

  const user = await res.json();
  expect(user).toMatchObject({ name: 'Grace Hopper' });
  expect(user.id).toBeDefined();
});
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'request\\.get\\(', label: 'Calls request.get()' },
        { pattern: 'request\\.post\\(', label: 'Calls request.post()' },
      ],
    },
    mutation: {
      description: 'the API returns only 2 users and POST answers 200 instead of 201',
      api: 'users',
    },
  },

  // ───────────────────────────── Chapter 5 ─────────────────────────────
  {
    id: 'hooks-describe',
    chapter: 'structure',
    title: 'describe & beforeEach',
    page: '/todo.html',
    content: `
<p>Group related tests with <code>test.describe</code>, and move shared setup into hooks:</p>
<pre data-lang="typescript">test.describe('Login', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login.html');
  });

  test('shows the form', async ({ page }) => { /* … */ });
  test('rejects bad passwords', async ({ page }) => { /* … */ });
});</pre>
<ul>
  <li><code>beforeEach</code> / <code>afterEach</code> run around <em>every</em> test. <code>beforeAll</code> / <code>afterAll</code> run once per worker.</li>
  <li>Every test gets a <strong>fresh browser context</strong>: new cookies, new storage, new page. Tests never leak state into each other.</li>
  <li><code>test.only(…)</code> runs just that test, <code>test.skip(…)</code> skips it, and <code>test.fixme(…)</code> marks it as known-broken.</li>
</ul>`,
    task: [
      'Write a <code>test.describe(\'Todo app\', …)</code> block',
      'Use <code>test.beforeEach</code> to open <code>/todo.html</code>',
      'Test 1, "starts empty": there are 0 list items and the counter says <code>"0 items left"</code>',
      'Test 2, "adds a todo": add <code>Learn Playwright</code> and assert it is the only item',
    ],
    hints: [
      'Both tests get their own fresh page, so the todo from test 2 never shows up in test 1.',
    ],
    starter: IMPORT + `// Group your tests in test.describe and share setup with test.beforeEach
`,
    solution: IMPORT + `test.describe('Todo app', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/todo.html');
  });

  test('starts empty', async ({ page }) => {
    await expect(page.getByRole('listitem')).toHaveCount(0);
    await expect(page.getByTestId('todo-count')).toHaveText('0 items left');
  });

  test('adds a todo', async ({ page }) => {
    const input = page.getByPlaceholder('What needs to be done?');
    await input.fill('Learn Playwright');
    await input.press('Enter');
    await expect(page.getByRole('listitem')).toHaveText(['Learn Playwright']);
  });
});
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'test\\.describe\\(', label: 'Groups tests with test.describe()' },
        { pattern: 'test\\.beforeEach\\(', label: 'Shares setup with test.beforeEach()' },
      ],
    },
    mutation: {
      description: 'the todo page starts with a leftover "Sample todo"',
      pages: { 'todo.html': `addTodo('Sample todo');` },
    },
  },

  {
    id: 'dialogs',
    chapter: 'waiting',
    title: 'Dialogs & events',
    page: '/todo.html',
    content: `
<p><code>alert()</code>, <code>confirm()</code> and <code>prompt()</code> open native dialogs. <strong>Playwright dismisses them automatically</strong>, so a <code>confirm()</code> returns <code>false</code> unless you handle it.</p>
<p>Listen for the <code>dialog</code> event <em>before</em> you trigger it:</p>
<pre data-lang="typescript">page.once('dialog', async (dialog) => {
  expect(dialog.message()).toBe('Are you sure?');
  await dialog.accept();          // or dialog.dismiss()
});
await page.getByRole('button', { name: 'Delete account' }).click();</pre>
<p><code>page.on()</code> handles every event. <code>page.once()</code> handles only the next one. Other useful events: <code>'console'</code>, <code>'request'</code>, <code>'response'</code>, <code>'popup'</code>.</p>`,
    task: [
      'Open <code>/todo.html</code> and add <code>Buy milk</code> and <code>Walk the dog</code>',
      'Complete <code>Buy milk</code> (its checkbox is labelled <code>"Toggle Buy milk"</code>)',
      'Click <code>"Clear completed"</code> and <strong>accept</strong> the confirm dialog',
      'Assert the only remaining item is <code>Walk the dog</code>',
    ],
    hints: [
      'Without a dialog handler the confirm is dismissed and nothing is cleared. Try it and see!',
      '<code>page.getByLabel(\'Toggle Buy milk\').check()</code>',
    ],
    starter: IMPORT + `test('clear completed todos', async ({ page }) => {
  await page.goto('/todo.html');

  const input = page.getByPlaceholder('What needs to be done?');
  for (const todo of ['Buy milk', 'Walk the dog']) {
    await input.fill(todo);
    await input.press('Enter');
  }

  // complete "Buy milk", clear completed, handle the dialog, check the result
});
`,
    solution: IMPORT + `test('clear completed todos', async ({ page }) => {
  await page.goto('/todo.html');

  const input = page.getByPlaceholder('What needs to be done?');
  for (const todo of ['Buy milk', 'Walk the dog']) {
    await input.fill(todo);
    await input.press('Enter');
  }

  await page.getByLabel('Toggle Buy milk').check();

  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toBe('Remove all completed todos?');
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'Clear completed' }).click();

  await expect(page.getByRole('listitem')).toHaveText(['Walk the dog']);
});
`,
    checks: {
      mustUse: [{ pattern: "\\.(on|once)\\(\\s*['\"\`]dialog['\"\`]", label: "Handles the 'dialog' event" }],
    },
    mutation: {
      description: '"Clear completed" asks for confirmation but then removes nothing',
      pages: { 'todo.html': `clearCompleted = function () { confirm('Remove all completed todos?'); render(); };` },
    },
  },

  {
    id: 'page-objects',
    chapter: 'structure',
    title: 'Page Object Model',
    page: '/todo.html',
    content: `
<p>As a suite grows, wrap each page's locators and actions in a class. That's the <strong>Page Object Model</strong>. Tests then read like user stories, and when the page changes you fix one place.</p>
<pre data-lang="typescript">import { test, expect, type Page, type Locator } from '@playwright/test';

class LoginPage {
  readonly email: Locator;
  readonly password: Locator;

  constructor(private readonly page: Page) {
    this.email = page.getByLabel('Email');
    this.password = page.getByLabel('Password');
  }

  async goto() {
    await this.page.goto('/login.html');
  }

  async signIn(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.page.getByRole('button', { name: 'Sign in' }).click();
  }
}

test('sign in via page object', async ({ page }) => {
  const login = new LoginPage(page);
  await login.goto();
  await login.signIn('ada@pixel.dev', 'pixel123');
  await expect(page.getByRole('heading', { name: 'Hello, Ada' })).toBeVisible();
});</pre>
<p>In a real project the class lives in its own file, for example <code>pages/login-page.ts</code>, and you import it.</p>`,
    task: [
      'Write a <code>TodoPage</code> class with a constructor taking <code>page</code>',
      'Give it a <code>goto()</code> method, an <code>addTodo(text)</code> method and an <code>items</code> locator',
      'In a test: add <code>First</code> then <code>Second</code>, and assert <code>items</code> has the text <code>[\'First\', \'Second\']</code> in that order',
    ],
    hints: [
      'Import the types: <code>import { test, expect, type Page, type Locator } from \'@playwright/test\';</code>',
    ],
    starter: `import { test, expect, type Page, type Locator } from '@playwright/test';

class TodoPage {
  // your page object here
}

test('adds todos in order', async ({ page }) => {
  const todos = new TodoPage(page);
  // use it!
});
`,
    solution: `import { test, expect, type Page, type Locator } from '@playwright/test';

class TodoPage {
  readonly input: Locator;
  readonly items: Locator;

  constructor(private readonly page: Page) {
    this.input = page.getByPlaceholder('What needs to be done?');
    this.items = page.getByRole('listitem');
  }

  async goto() {
    await this.page.goto('/todo.html');
  }

  async addTodo(text: string) {
    await this.input.fill(text);
    await this.input.press('Enter');
  }
}

test('adds todos in order', async ({ page }) => {
  const todos = new TodoPage(page);
  await todos.goto();
  await todos.addTodo('First');
  await todos.addTodo('Second');
  await expect(todos.items).toHaveText(['First', 'Second']);
});
`,
    checks: {
      mustUse: [
        { pattern: 'class\\s+TodoPage', label: 'Defines a TodoPage class' },
        { pattern: 'new\\s+TodoPage\\(', label: 'Uses it with new TodoPage(page)' },
      ],
    },
    mutation: {
      description: 'new todos are added to the top of the list instead of the bottom',
      pages: {
        'todo.html': `addTodo = function (text) { text = text.trim(); if (!text) return; todos.unshift({ id: nextId++, text, done: false }); render(); };`,
      },
    },
  },

  // ───────────────────────────── Chapter 6 ─────────────────────────────
  {
    id: 'capstone',
    chapter: 'capstone',
    title: 'Capstone: end-to-end checkout',
    page: '/shop.html',
    content: `
<p>Time to put it all together. Write a full <strong>end-to-end</strong> test of the purchase flow, from the shop through to the order confirmation.</p>
<p>The flow spans two pages. The cart is saved in <code>sessionStorage</code>, so it carries over when you click <em>Checkout</em>. Shipping costs: Standard is free and Express adds <strong>$15.00</strong>.</p>
<p>Things to remember:</p>
<ul>
  <li>Scope repeated buttons with <code>filter()</code></li>
  <li>Assert on totals at <em>each</em> step, so a failure tells you exactly where it broke</li>
  <li>The <em>Place order</em> button stays disabled until the terms are accepted</li>
</ul>`,
    task: [
      'Add <strong>Mechanical Keyboard</strong> and <strong>Wireless Mouse</strong> to the cart and assert the cart total is <code>"Total: $118.00"</code>',
      'Go to checkout via the <code>"Checkout"</code> link',
      'Fill <strong>Full name</strong> and <strong>Email</strong>, choose <strong>Express</strong> shipping and assert the order total (test id <code>order-total</code>) is <code>"Total: $133.00"</code>',
      'Accept the terms and place the order',
      'Assert the heading <code>"Order confirmed"</code> and <code>"Total charged: $133.00"</code> (test id <code>charged</code>)',
    ],
    hints: [
      'Shipping is a <code>&lt;select&gt;</code> labelled "Shipping". Its option values are <code>standard</code> and <code>express</code>.',
    ],
    starter: IMPORT + `test('customer can complete a purchase', async ({ page }) => {
  await page.goto('/shop.html');

});
`,
    solution: IMPORT + `test('customer can complete a purchase', async ({ page }) => {
  await page.goto('/shop.html');

  const products = page.getByRole('list', { name: 'Products' }).getByRole('listitem');
  for (const name of ['Mechanical Keyboard', 'Wireless Mouse']) {
    await products.filter({ hasText: name }).getByRole('button', { name: 'Add to cart' }).click();
  }
  await expect(page.getByTestId('cart-count')).toHaveText('2');
  await expect(page.getByTestId('cart-total')).toHaveText('Total: $118.00');

  await page.getByRole('link', { name: 'Checkout' }).click();
  await page.getByLabel('Full name').fill('Ada Lovelace');
  await page.getByLabel('Email').fill('ada@pixel.dev');
  await page.getByLabel('Shipping').selectOption('express');
  await expect(page.getByTestId('order-total')).toHaveText('Total: $133.00');

  await page.getByLabel('I agree to the terms').check();
  await page.getByRole('button', { name: 'Place order' }).click();

  await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  await expect(page.getByTestId('charged')).toHaveText('Total charged: $133.00');
});
`,
    checks: {},
    mutation: {
      description: 'Express shipping is charged at $5.00 instead of $15.00',
      pages: { 'checkout.html': `shippingCost = function (m) { return m === 'express' ? 5 : 0; }; updateTotals();` },
    },
  },

  // ───────────────────────────── Free practice ─────────────────────────────
  {
    id: 'playground',
    chapter: 'free',
    title: 'Playground',
    page: '/welcome.html',
    free: true,
    content: `
<p>A free-form editor with no grading. Write any tests you like against the Pixel Market site.</p>
<table>
  <tr><th>Page</th><th>What's on it</th></tr>
  <tr><td><code>/welcome.html</code></td><td>Hero, links, feature list</td></tr>
  <tr><td><code>/login.html</code> → <code>/dashboard.html</code></td><td>Login form (password <code>pixel123</code>), errors, greeting</td></tr>
  <tr><td><code>/shop.html</code></td><td>Search, sort, filter, add to cart</td></tr>
  <tr><td><code>/checkout.html</code></td><td>Order form, shipping, confirmation</td></tr>
  <tr><td><code>/todo.html</code></td><td>Add / toggle / delete / filter todos, confirm dialog</td></tr>
  <tr><td><code>/report.html</code></td><td>Slow async action with a spinner</td></tr>
  <tr><td><code>/users.html</code></td><td>Renders <code>GET /api/users</code></td></tr>
  <tr><td><code>/orders.html</code></td><td>Signed-in only: list and cancel orders</td></tr>
  <tr><td><code>/contact.html</code></td><td>Form that POSTs to <code>/api/contact</code>, with loading and error states</td></tr>
  <tr><td><code>/api/*</code></td><td><code>users</code>, <code>products</code>, <code>login</code>/<code>logout</code>, <code>me</code>, <code>orders</code> (full CRUD), <code>contact</code></td></tr>
</table>
<p>Ideas: test the shop search box, delete a todo, test the "Completed" filter (watch the substring trap!), try cancelling a shipped order (expect a <code>409</code>), build a fixture that seeds orders, or try <code>page.screenshot()</code>.</p>`,
    task: [],
    hints: [],
    starter: IMPORT + `test('my experiment', async ({ page }) => {
  await page.goto('/shop.html');
  await page.getByPlaceholder('Search products').fill('cable');
  await expect(page.getByTestId('result-count')).toHaveText('Showing 1 product');
});
`,
    solution: null,
    checks: {},
    mutation: null,
  },
];

const chapterIndex = (l) => chapters.findIndex((c) => c.id === l.chapter);
// Stable sort: lessons keep their file order within a chapter; the capstone stays last.
export const lessons = [...baseLessons, ...qaLessons].sort((a, b) => chapterIndex(a) - chapterIndex(b));

export function getLesson(id, lang = 'ts') {
  const base = lessons.find((l) => l.id === id);
  if (!base || lang === 'ts') return base;
  const variant = VARIANTS[lang]?.[id];
  if (!variant) return undefined;
  return {
    ...base,
    ...variant,
    // never overridden per language:
    id: base.id,
    chapter: base.chapter,
    page: base.page,
    free: base.free,
    mutation: base.mutation,
    checks: variant.checks || {},
  };
}

/** Lesson data that is safe and useful for the browser UI. */
export function publicLessons(lang = 'ts') {
  return lessons.map((l) => getLesson(l.id, lang)).filter(Boolean).map((l) => ({
    id: l.id,
    chapter: l.chapter,
    title: l.title,
    page: l.page,
    free: !!l.free,
    content: l.content,
    task: l.task,
    hints: l.hints,
    starter: l.starter,
    solution: l.solution,
    requirements: [
      ...(l.checks.mustUse || []).map((c) => c.label),
      ...(l.checks.mustNotUse || []).map((c) => c.label),
    ],
    minTests: l.checks.minTests || 1,
    hasMutation: !!l.mutation,
  }));
}
