// Python versions of every lesson: pytest + pytest-playwright, sync API.
// Same ids, pages and hidden bugs as the TypeScript lessons; only the text, code and checks differ.
import { API_REFERENCE } from './lessons-qa.js';

// String.raw keeps backslashes as written, so Python regexes like r"shop\.html" read naturally.
const R = String.raw;
const BASE = 'from playwright.sync_api import Page, expect\n\n\n';
const WITH_RE = 'import re\n\n' + BASE;
const WITH_PYTEST = 'import pytest\n' + BASE;
const LOGIN = '{"email": "ada@pixel.dev", "password": "pixel123"}';

const API_FIXTURE = R`@pytest.fixture
def api(playwright: Playwright, base_url: str):
    context = playwright.request.new_context(base_url=base_url)
    yield context
    context.dispose()
`;
const API_IMPORTS = 'import pytest\nfrom playwright.sync_api import Playwright\n\n\n';

const ADD_TODOS = (todos) => R`    new_todo = page.get_by_placeholder("What needs to be done?")
    for todo in [${todos.map((t) => `"${t}"`).join(', ')}]:
        new_todo.fill(todo)
        new_todo.press("Enter")
`;

export const pythonLessons = {
  // ───────────────────────────── Getting started ─────────────────────────────
  'first-test': {
    content: R`
<p>Playwright for Python plugs into <strong>pytest</strong>. A test is a function whose name starts with <code>test_</code>, and its parameters are <strong>fixtures</strong>: pytest creates them and passes them in. The one you'll use most is <code>page</code>: a brand-new browser tab, isolated from every other test.</p>
<pre data-lang="python">from playwright.sync_api import Page, expect


def test_sign_in_page_has_the_right_title(page: Page):
    page.goto("/login.html")
    expect(page).to_have_title("Sign in · Pixel Market")</pre>
<ul>
  <li><code>page.goto("/login.html")</code> opens a URL. Relative URLs are resolved against <code>--base-url</code>, which here points at the <strong>Pixel Market</strong> practice site.</li>
  <li>This is Playwright's <strong>sync API</strong>: each call finishes before the next line runs, so there is no <code>await</code>. (There is also an async API for asyncio code.)</li>
  <li><code>expect(page).to_have_title()</code> is a <em>web-first assertion</em>: it keeps retrying until the title matches or the timeout runs out.</li>
</ul>
<p>Click the <strong>Page</strong> tab under the editor at any time to look at the page you're testing.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Assert that the page title is exactly <code>"Pixel Market"</code>',
    ],
    hints: [
      'You need two lines: one <code>page.goto(...)</code> and one <code>expect(page).to_have_title(...)</code>.',
    ],
    starter: BASE + R`def test_welcome_page_has_the_right_title(page: Page):
    # 1. Go to /welcome.html
    # 2. Assert the page title is "Pixel Market"
    ...
`,
    solution: BASE + R`def test_welcome_page_has_the_right_title(page: Page):
    page.goto("/welcome.html")
    expect(page).to_have_title("Pixel Market")
`,
    checks: {
      mustUse: [
        { pattern: 'page\\.goto\\(', label: 'Navigates with page.goto()' },
        { pattern: 'to_have_title\\(', label: 'Asserts with to_have_title()' },
      ],
    },
  },

  'get-by-role': {
    content: R`
<p>A <strong>locator</strong> describes how to find an element. Locators are <em>lazy</em>: nothing is looked up until you act on it or assert on it, and it is looked up again every time.</p>
<p>The recommended locator is <code>get_by_role()</code>. It finds elements the way a user or screen reader sees them: by their accessible role and name.</p>
<pre data-lang="python"># On /login.html
sign_in = page.get_by_role("button", name="Sign in")
expect(sign_in).to_be_visible()

expect(page.get_by_role("heading", name="Sign in")).to_be_visible()</pre>
<table>
  <tr><th>Role</th><th>Typical HTML</th></tr>
  <tr><td><code>heading</code></td><td><code>&lt;h1&gt;</code>…<code>&lt;h6&gt;</code></td></tr>
  <tr><td><code>link</code></td><td><code>&lt;a href&gt;</code></td></tr>
  <tr><td><code>button</code></td><td><code>&lt;button&gt;</code>, <code>&lt;input type=submit&gt;</code></td></tr>
  <tr><td><code>textbox</code></td><td><code>&lt;input&gt;</code>, <code>&lt;textarea&gt;</code></td></tr>
  <tr><td><code>checkbox</code></td><td><code>&lt;input type=checkbox&gt;</code></td></tr>
  <tr><td><code>list</code> / <code>listitem</code></td><td><code>&lt;ul&gt;</code> / <code>&lt;li&gt;</code></td></tr>
</table>
<p>By default <code>name</code> is a case-insensitive <em>substring</em> match. Pass <code>exact=True</code> for a full match. Locators are also <strong>strict</strong>: if an action matches more than one element, Playwright raises an error instead of guessing.</p>
<p><strong>Tip:</strong> not sure what role or name something has? Click <strong>Pick</strong> above the page preview, then click the element. The Inspector shows its role, accessible name and a suggested locator. You can also type a locator there to see what it matches.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Assert the heading <code>"Welcome to Pixel Market"</code> is visible',
      'Assert the link <code>"Start shopping"</code> is visible',
    ],
    hints: [
      'Use <code>page.get_by_role("heading", name="Welcome to Pixel Market")</code>.',
      'Links have the role <code>"link"</code>.',
    ],
    starter: BASE + R`def test_welcome_page_shows_the_hero(page: Page):
    page.goto("/welcome.html")

    # Assert the main heading and the "Start shopping" link are visible
`,
    solution: BASE + R`def test_welcome_page_shows_the_hero(page: Page):
    page.goto("/welcome.html")

    expect(page.get_by_role("heading", name="Welcome to Pixel Market")).to_be_visible()
    expect(page.get_by_role("link", name="Start shopping")).to_be_visible()
`,
    checks: {
      mustUse: [
        { pattern: 'get_by_role\\(', label: 'Uses page.get_by_role()' },
        { pattern: 'to_be_visible\\(', label: 'Asserts with to_be_visible()' },
      ],
    },
  },

  'text-assertions': {
    content: R`
<p>When an element has no useful role, find it by the text it shows with <code>get_by_text()</code>. Like role names, it matches a case-insensitive substring unless you pass <code>exact=True</code>.</p>
<pre data-lang="python">import re

hint = page.get_by_text("Demo account")                     # matches part of the text
expect(hint).to_contain_text("pixel123")                     # substring check
expect(hint).to_have_text(re.compile(r"password pixel\d+"))  # regex check</pre>
<table>
  <tr><th>Assertion</th><th>Passes when the element's text…</th></tr>
  <tr><td><code>to_have_text("…")</code></td><td>is exactly this, ignoring surrounding whitespace</td></tr>
  <tr><td><code>to_have_text(re.compile(…))</code></td><td>matches the regex</td></tr>
  <tr><td><code>to_contain_text("…")</code></td><td>contains this substring</td></tr>
</table>
<p>As a last resort you can also use CSS with <code>page.locator("footer")</code>. CSS is tied to implementation details, so prefer role, label and text locators.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Locate the tagline with <code>get_by_text("Hand-picked gadgets")</code>',
      'Assert its full text is exactly <code>"Hand-picked gadgets for curious people."</code>',
    ],
    hints: [
      '<code>to_have_text</code> compares the whole text, so a partial locator plus a full assertion catches more bugs.',
    ],
    starter: BASE + R`def test_tagline_is_correct(page: Page):
    page.goto("/welcome.html")

    # Find the tagline by text, then assert its exact text
`,
    solution: BASE + R`def test_tagline_is_correct(page: Page):
    page.goto("/welcome.html")

    tagline = page.get_by_text("Hand-picked gadgets")
    expect(tagline).to_have_text("Hand-picked gadgets for curious people.")
`,
    checks: {
      mustUse: [
        { pattern: 'get_by_text\\(', label: 'Uses page.get_by_text()' },
        { pattern: 'to_have_text\\(', label: 'Asserts with to_have_text()' },
      ],
    },
  },

  'click-navigate': {
    content: R`
<p>Actions like <code>click()</code> <strong>auto-wait</strong>. Before clicking, Playwright waits until the element is attached, visible, stable (not animating), enabled, and not covered by another element. You almost never need manual waits.</p>
<pre data-lang="python">import re

page.get_by_role("link", name="Sign in").click()

expect(page).to_have_url(re.compile(r"/login\.html$"))   # regex: just check the path
expect(page).to_have_url(f"{base_url}/login.html")       # or the full URL (add a base_url parameter)</pre>
<p>Other common actions: <code>dblclick()</code>, <code>hover()</code>, <code>focus()</code>, and <code>click(button="right")</code>.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Click the <code>"Start shopping"</code> link',
      'Assert the URL ends in <code>/shop.html</code>',
      'Assert the heading <code>"Shop"</code> is visible',
    ],
    hints: [
      'A regex like <code>re.compile(r"shop\\.html")</code> works well with <code>to_have_url</code>. Remember <code>import re</code>.',
    ],
    starter: WITH_RE + R`def test_start_shopping_goes_to_the_shop(page: Page):
    page.goto("/welcome.html")

    # Click "Start shopping", then check where you landed
`,
    solution: WITH_RE + R`def test_start_shopping_goes_to_the_shop(page: Page):
    page.goto("/welcome.html")

    page.get_by_role("link", name="Start shopping").click()

    expect(page).to_have_url(re.compile(r"shop\.html"))
    expect(page.get_by_role("heading", name="Shop")).to_be_visible()
`,
    checks: {
      mustUse: [
        { pattern: '\\.click\\(', label: 'Performs a click()' },
        { pattern: 'to_have_url\\(', label: 'Asserts with to_have_url()' },
      ],
    },
  },

  // ───────────────────────────── Forms & input ─────────────────────────────
  'fill-forms': {
    content: R`
<p>Form fields are easiest to find by their <strong>label</strong>: that's how a user identifies them.</p>
<pre data-lang="python">page.get_by_label("Email").fill("grace@pixel.dev")
page.get_by_placeholder("Search products").fill("cable")
page.get_by_role("textbox", name="Email").clear()

page.get_by_label("Password").press("Enter")   # press a key in a field</pre>
<ul>
  <li><code>fill()</code> clears the field, then sets the whole value in one go. It is fast and reliable.</li>
  <li><code>press_sequentially("abc")</code> types one key at a time. Use it only when the page reacts to each keystroke.</li>
  <li><code>get_by_label</code> works with <code>&lt;label for&gt;</code>, wrapping labels, and <code>aria-label</code>.</li>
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
    starter: BASE + R`def test_user_can_sign_in(page: Page):
    page.goto("/login.html")

    # Fill the form, submit it, check the greeting
`,
    solution: BASE + R`def test_user_can_sign_in(page: Page):
    page.goto("/login.html")

    page.get_by_label("Email").fill("ada@pixel.dev")
    page.get_by_label("Password").fill("pixel123")
    page.get_by_role("button", name="Sign in").click()

    expect(page.get_by_role("heading", name="Hello, Ada")).to_be_visible()
`,
    checks: {
      mustUse: [
        { pattern: 'get_by_label\\(', label: 'Uses page.get_by_label()' },
        { pattern: '\\.fill\\(', label: 'Types with fill()' },
      ],
    },
  },

  'error-states': {
    content: R`
<p>Good test suites check the <strong>unhappy paths</strong> too. Error messages often use <code>role="alert"</code>, which makes them easy to target.</p>
<pre data-lang="python">expect(page.get_by_role("alert")).to_have_text("Email is required")

# not_to_… flips any assertion
expect(page).not_to_have_url(re.compile("dashboard"))
expect(page.get_by_role("alert")).not_to_be_visible()   # same as to_be_hidden()</pre>
<p>Hidden elements (<code>hidden</code>, <code>display: none</code>, <code>aria-hidden</code>) are ignored by <code>get_by_role</code>, so the alert can only be found once it is shown.</p>`,
    task: [
      'Open <code>/login.html</code>',
      'Sign in as <code>ada@pixel.dev</code> with the <em>wrong</em> password <code>hunter2</code>',
      'Assert the alert says <code>"Invalid email or password"</code>',
      'Assert you are still on <code>/login.html</code>',
      '<em>Bonus:</em> add a second test: submitting with an empty email shows <code>"Email is required"</code>',
    ],
    hints: [
      '<code>page.get_by_role("alert")</code> finds the error banner.',
    ],
    starter: WITH_RE + R`def test_wrong_password_shows_an_error(page: Page):
    page.goto("/login.html")

    # Try to sign in with a wrong password and check the error
`,
    solution: WITH_RE + R`def test_wrong_password_shows_an_error(page: Page):
    page.goto("/login.html")

    page.get_by_label("Email").fill("ada@pixel.dev")
    page.get_by_label("Password").fill("hunter2")
    page.get_by_role("button", name="Sign in").click()

    expect(page.get_by_role("alert")).to_have_text("Invalid email or password")
    expect(page).to_have_url(re.compile(r"login\.html"))


def test_empty_email_is_rejected(page: Page):
    page.goto("/login.html")
    page.get_by_role("button", name="Sign in").click()
    expect(page.get_by_role("alert")).to_have_text("Email is required")
`,
    checks: {
      mustUse: [
        { pattern: "get_by_role\\(\\s*['\"]alert['\"]", label: 'Finds the error with get_by_role("alert")' },
      ],
    },
  },

  'checkboxes-selects': {
    content: R`
<pre data-lang="python">remember = page.get_by_label("Remember me")
remember.check()                  # or .uncheck(), or .set_checked(True)
expect(remember).to_be_checked()

sort = page.get_by_label("Sort by")
sort.select_option("price-desc")                  # by value…
sort.select_option(label="Price: high to low")    # …or by visible label
expect(sort).to_have_value("price-desc")</pre>
<p><code>to_have_text</code> also accepts a <strong>list</strong> when the locator matches several elements. It checks the count, the order and every text in one assertion:</p>
<pre data-lang="python">names = page.get_by_role("list", name="Products").get_by_role("heading")
expect(names).to_have_text(["Mechanical Keyboard", "Wireless Mouse", "…"])</pre>`,
    task: [
      'Open <code>/shop.html</code>',
      'Tick <code>"In stock only"</code> and assert it is checked',
      'Sort by <code>"Price: low to high"</code>',
      'Assert the result count says <code>"Showing 4 products"</code> (test id <code>result-count</code>)',
      'Assert the product headings are, in order: <code>USB-C Cable</code>, <code>Wireless Mouse</code>, <code>Mechanical Keyboard</code>, <code>Noise-cancelling Headphones</code>',
    ],
    hints: [
      '<code>page.get_by_test_id("result-count")</code> finds <code>data-testid="result-count"</code>.',
      'Scope the headings to the products list: <code>page.get_by_role("list", name="Products").get_by_role("heading")</code>.',
    ],
    starter: BASE + R`def test_filter_and_sort_products(page: Page):
    page.goto("/shop.html")

`,
    solution: BASE + R`def test_filter_and_sort_products(page: Page):
    page.goto("/shop.html")

    in_stock = page.get_by_label("In stock only")
    in_stock.check()
    expect(in_stock).to_be_checked()

    page.get_by_label("Sort by").select_option(label="Price: low to high")

    expect(page.get_by_test_id("result-count")).to_have_text("Showing 4 products")
    expect(page.get_by_role("list", name="Products").get_by_role("heading")).to_have_text([
        "USB-C Cable",
        "Wireless Mouse",
        "Mechanical Keyboard",
        "Noise-cancelling Headphones",
    ])
`,
    checks: {
      mustUse: [
        { pattern: '\\.check\\(', label: 'Ticks a checkbox with check()' },
        { pattern: 'select_option\\(', label: 'Picks an option with select_option()' },
      ],
    },
  },

  // ───────────────────────────── Working with many elements ─────────────────────────────
  'lists-count': {
    content: R`
<p>A locator can match many elements. Acting on it would break strictness, but you can still <em>assert</em> on the whole set:</p>
<pre data-lang="python">items = page.get_by_role("listitem")
expect(items).to_have_count(2)
expect(items).to_have_text(["Buy milk", "Walk the dog"])</pre>
<p>Tests are plain Python, so loops are fine:</p>
<pre data-lang="python">new_todo = page.get_by_placeholder("What needs to be done?")
for todo in ["Buy milk", "Walk the dog"]:
    new_todo.fill(todo)
    new_todo.press("Enter")</pre>`,
    task: [
      'Open <code>/todo.html</code>',
      'Add three todos by pressing <kbd>Enter</kbd>: <code>Buy milk</code>, <code>Walk the dog</code>, <code>Write tests</code>',
      'Assert there are exactly 3 list items',
      'Assert the counter (test id <code>todo-count</code>) says <code>"3 items left"</code>',
    ],
    hints: [
      'Use <code>press("Enter")</code> on the input after filling it.',
    ],
    starter: BASE + R`def test_can_add_several_todos(page: Page):
    page.goto("/todo.html")

`,
    solution: BASE + R`def test_can_add_several_todos(page: Page):
    page.goto("/todo.html")

` + ADD_TODOS(['Buy milk', 'Walk the dog', 'Write tests']) + R`
    expect(page.get_by_role("listitem")).to_have_count(3)
    expect(page.get_by_test_id("todo-count")).to_have_text("3 items left")
`,
    checks: {
      mustUse: [
        { pattern: 'to_have_count\\(', label: 'Asserts with to_have_count()' },
        { pattern: '\\.press\\(', label: 'Presses a key with press()' },
      ],
    },
  },

  'filter-locators': {
    content: R`
<p>Real pages repeat the same button many times, like an <em>"Add to cart"</em> on every product. Narrow things down by <strong>chaining</strong> and <strong>filtering</strong>:</p>
<pre data-lang="python"># chain: search inside another locator
cart = page.get_by_role("list", name="Cart items")
expect(cart.get_by_role("listitem")).to_have_count(0)

# filter: keep only the items that contain some text…
mouse = page.get_by_role("listitem").filter(has_text="Wireless Mouse")
mouse.get_by_role("button", name="Add to cart").click()

# …or that contain another locator
page.get_by_role("listitem").filter(has=page.get_by_role("heading", name="USB-C Cable"))
page.get_by_role("listitem").filter(has_not_text="Sold out")</pre>`,
    task: [
      'Open <code>/shop.html</code>',
      'Add <strong>Noise-cancelling Headphones</strong> to the cart, using <code>filter()</code> to pick the right product',
      'Assert the cart count (test id <code>cart-count</code>) is <code>"1"</code>',
      'Assert the <code>"Cart items"</code> list contains <code>"Noise-cancelling Headphones"</code>',
      'Assert the cart total (test id <code>cart-total</code>) is <code>"Total: $199.00"</code>',
    ],
    hints: [
      'There are six "Add to cart" buttons, so clicking <code>get_by_role("button", name="Add to cart")</code> on its own fails strict mode.',
      '<code>to_contain_text</code> is handy because cart rows also show the price.',
    ],
    starter: BASE + R`def test_add_headphones_to_the_cart(page: Page):
    page.goto("/shop.html")

`,
    solution: BASE + R`def test_add_headphones_to_the_cart(page: Page):
    page.goto("/shop.html")

    product = page.get_by_role("listitem").filter(has_text="Noise-cancelling Headphones")
    product.get_by_role("button", name="Add to cart").click()

    expect(page.get_by_test_id("cart-count")).to_have_text("1")
    expect(page.get_by_role("list", name="Cart items")).to_contain_text("Noise-cancelling Headphones")
    expect(page.get_by_test_id("cart-total")).to_have_text("Total: $199.00")
`,
    checks: {
      mustUse: [{ pattern: '\\.filter\\(', label: 'Narrows a locator with filter()' }],
    },
  },

  'nth-first-last': {
    title: 'first, last & nth()',
    content: R`
<p>When order is what matters, pick by position. In Python, <code>first</code> and <code>last</code> are <strong>properties</strong> (no brackets), while <code>nth()</code> is a method:</p>
<pre data-lang="python">items = page.get_by_role("listitem")
expect(items.first).to_have_text("Buy milk")
expect(items.last).to_have_text("Write tests")
items.nth(1).get_by_role("checkbox").check()   # nth is zero-based
expect(items.nth(1)).to_have_class(re.compile("completed"))</pre>
<p>Use positions sparingly: they break when the order changes. Text or role is usually better.</p>
<p><strong>Substring trap:</strong> on this page <code>get_by_role("button", name="Completed")</code> matches both <em>"Completed"</em> and <em>"Clear completed"</em>, so strict mode raises an error. Fix it with <code>name="Completed", exact=True</code>.</p>`,
    task: [
      'Open <code>/todo.html</code> and add <code>Buy milk</code>, <code>Walk the dog</code>, <code>Write tests</code>',
      'Complete the <strong>second</strong> todo using <code>nth(1)</code> and assert it has the class <code>completed</code>',
      'Assert the counter says <code>"2 items left"</code>',
      'Click the <code>"Active"</code> filter',
      'Assert the <code>first</code> item is <code>Buy milk</code> and the <code>last</code> is <code>Write tests</code>',
    ],
    hints: [
      'Each todo has a checkbox inside it: <code>items.nth(1).get_by_role("checkbox")</code>.',
    ],
    starter: WITH_RE + R`def test_complete_the_second_todo(page: Page):
    page.goto("/todo.html")

` + ADD_TODOS(['Buy milk', 'Walk the dog', 'Write tests']) + R`
    items = page.get_by_role("listitem")
    # your code here
`,
    solution: WITH_RE + R`def test_complete_the_second_todo(page: Page):
    page.goto("/todo.html")

` + ADD_TODOS(['Buy milk', 'Walk the dog', 'Write tests']) + R`
    items = page.get_by_role("listitem")
    items.nth(1).get_by_role("checkbox").check()
    expect(items.nth(1)).to_have_class(re.compile("completed"))
    expect(page.get_by_test_id("todo-count")).to_have_text("2 items left")

    page.get_by_role("button", name="Active").click()
    expect(items.first).to_have_text("Buy milk")
    expect(items.last).to_have_text("Write tests")
`,
    checks: {
      mustUse: [
        { pattern: '\\.nth\\(', label: 'Picks by index with nth()' },
        { pattern: '\\.(first|last)\\b', label: 'Uses first or last' },
      ],
    },
  },

  // ───────────────────────────── Waiting & events ─────────────────────────────
  'auto-waiting': {
    content: R`
<p>Web-first assertions such as <code>to_be_visible</code> and <code>to_have_text</code> <strong>retry automatically</strong> until they pass or time out (5 seconds by default). So you can assert on something that hasn't happened <em>yet</em>:</p>
<pre data-lang="python">page.get_by_role("button", name="Save").click()
expect(page.get_by_text("Saved!")).to_be_visible()                # waits for it
expect(page.get_by_test_id("spinner")).to_be_hidden()             # waits for it to go away
expect(page.get_by_text("Done")).to_be_visible(timeout=10_000)    # custom timeout</pre>
<p><strong>Never use <code>page.wait_for_timeout()</code> or <code>time.sleep()</code></strong> to wait for the app. A fixed sleep is either too short, which makes the test flaky, or too long, which makes it slow. Assert on the state you expect and let Playwright wait.</p>`,
    task: [
      'Open <code>/report.html</code> and click <code>"Generate report"</code>',
      'Assert the spinner (test id <code>spinner</code>) is visible',
      'Assert the status message (<code>role="status"</code>) becomes <code>"Report ready: 42 rows"</code>',
      'Assert the spinner is hidden again',
      'Do <strong>not</strong> use <code>wait_for_timeout</code> or <code>time.sleep</code>',
    ],
    hints: [
      'The report takes about 1.5 seconds. A plain <code>to_have_text</code> waits long enough.',
    ],
    starter: BASE + R`def test_generates_a_report(page: Page):
    page.goto("/report.html")

`,
    solution: BASE + R`def test_generates_a_report(page: Page):
    page.goto("/report.html")

    page.get_by_role("button", name="Generate report").click()
    expect(page.get_by_test_id("spinner")).to_be_visible()
    expect(page.get_by_role("status")).to_have_text("Report ready: 42 rows")
    expect(page.get_by_test_id("spinner")).to_be_hidden()
`,
    checks: {
      mustUse: [{ pattern: 'to_be_hidden\\(|not_to_be_visible\\(', label: 'Waits for the spinner to disappear' }],
      mustNotUse: [{ pattern: 'wait_for_timeout\\(|time\\.sleep\\(|\\bsleep\\(', label: 'No fixed sleeps (wait_for_timeout / time.sleep)' }],
    },
  },

  dialogs: {
    content: R`
<p><code>alert()</code>, <code>confirm()</code> and <code>prompt()</code> open native dialogs. <strong>Playwright dismisses them automatically</strong>, so a <code>confirm()</code> returns <code>false</code> unless you handle it.</p>
<p>Register a handler for the <code>dialog</code> event <em>before</em> you trigger it. The handler is a normal function that receives the dialog:</p>
<pre data-lang="python">messages = []

def handle_dialog(dialog):
    messages.append(dialog.message)
    dialog.accept()          # or dialog.dismiss()

page.once("dialog", handle_dialog)
page.get_by_role("button", name="Delete account").click()

assert messages == ["Are you sure?"]</pre>
<p>Make your assertions about the dialog <em>after</em> the action, in the test itself: an error raised inside an event handler doesn't fail the test.</p>
<p><code>page.on()</code> handles every event. <code>page.once()</code> handles only the next one. A one-liner also works: <code>page.once("dialog", lambda dialog: dialog.accept())</code>. Other useful events: <code>"console"</code>, <code>"request"</code>, <code>"response"</code>, <code>"popup"</code>.</p>`,
    task: [
      'Open <code>/todo.html</code> and add <code>Buy milk</code> and <code>Walk the dog</code>',
      'Complete <code>Buy milk</code> (its checkbox is labelled <code>"Toggle Buy milk"</code>)',
      'Click <code>"Clear completed"</code> and <strong>accept</strong> the confirm dialog',
      'Assert the only remaining item is <code>Walk the dog</code>',
    ],
    hints: [
      'Without a dialog handler the confirm is dismissed and nothing is cleared. Try it and see!',
      '<code>page.get_by_label("Toggle Buy milk").check()</code>',
    ],
    starter: BASE + R`def test_clear_completed_todos(page: Page):
    page.goto("/todo.html")

` + ADD_TODOS(['Buy milk', 'Walk the dog']) + R`
    # complete "Buy milk", clear completed, handle the dialog, check the result
`,
    solution: BASE + R`def test_clear_completed_todos(page: Page):
    page.goto("/todo.html")

` + ADD_TODOS(['Buy milk', 'Walk the dog']) + R`
    page.get_by_label("Toggle Buy milk").check()

    messages = []

    def handle_dialog(dialog):
        messages.append(dialog.message)
        dialog.accept()

    page.once("dialog", handle_dialog)
    page.get_by_role("button", name="Clear completed").click()

    expect(page.get_by_role("listitem")).to_have_text(["Walk the dog"])
    assert messages == ["Remove all completed todos?"]
`,
    checks: {
      mustUse: [{ pattern: "\\.(on|once)\\(\\s*['\"]dialog['\"]", label: 'Handles the "dialog" event' }],
    },
  },

  // ───────────────────────────── Organising tests ─────────────────────────────
  'hooks-describe': {
    title: 'Test classes & autouse fixtures',
    content: R`
<p>Group related tests in a <strong>class</strong> whose name starts with <code>Test</code>, and move shared setup into an <strong>autouse fixture</strong>. It runs before every test in the class without being asked for:</p>
<pre data-lang="python">import pytest
from playwright.sync_api import Page, expect


class TestLogin:
    @pytest.fixture(autouse=True)
    def open_login_page(self, page: Page):
        page.goto("/login.html")
        yield                       # the test runs here
        # anything after yield runs after each test (teardown)

    def test_shows_the_form(self, page: Page):
        ...

    def test_rejects_bad_passwords(self, page: Page):
        ...</pre>
<ul>
  <li>Test classes don't need (and mustn't have) an <code>__init__</code>. Each test method takes <code>self</code> plus the fixtures it wants.</li>
  <li>Every test gets a <strong>fresh browser context</strong>: new cookies, new storage, new page. Tests never leak state into each other.</li>
  <li><code>pytest -k "empty"</code> runs only tests whose name matches. <code>@pytest.mark.skip</code> skips a test and <code>@pytest.mark.xfail</code> marks it as known-broken.</li>
</ul>`,
    task: [
      'Write a <code>class TestTodoApp</code>',
      'Give it an <code>@pytest.fixture(autouse=True)</code> method that opens <code>/todo.html</code>',
      'Test 1, <code>test_starts_empty</code>: there are 0 list items and the counter says <code>"0 items left"</code>',
      'Test 2, <code>test_adds_a_todo</code>: add <code>Learn Playwright</code> and assert it is the only item',
    ],
    hints: [
      'Both tests get their own fresh page, so the todo from test 2 never shows up in test 1.',
      'Methods need <code>self</code> as their first parameter: <code>def test_starts_empty(self, page: Page):</code>',
    ],
    starter: WITH_PYTEST + R`# Group your tests in a Test… class and share setup with an autouse fixture
`,
    solution: WITH_PYTEST + R`class TestTodoApp:
    @pytest.fixture(autouse=True)
    def open_todo_page(self, page: Page):
        page.goto("/todo.html")

    def test_starts_empty(self, page: Page):
        expect(page.get_by_role("listitem")).to_have_count(0)
        expect(page.get_by_test_id("todo-count")).to_have_text("0 items left")

    def test_adds_a_todo(self, page: Page):
        new_todo = page.get_by_placeholder("What needs to be done?")
        new_todo.fill("Learn Playwright")
        new_todo.press("Enter")
        expect(page.get_by_role("listitem")).to_have_text(["Learn Playwright"])
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'class\\s+Test\\w*', label: 'Groups tests in a Test… class' },
        { pattern: 'autouse\\s*=\\s*True', label: 'Shares setup with an autouse fixture' },
      ],
    },
  },

  'page-objects': {
    content: R`
<p>As a suite grows, wrap each page's locators and actions in a class. That's the <strong>Page Object Model</strong>. Tests then read like user stories, and when the page changes you fix one place.</p>
<pre data-lang="python">from playwright.sync_api import Page, expect


class LoginPage:
    def __init__(self, page: Page):
        self.page = page
        self.email = page.get_by_label("Email")
        self.password = page.get_by_label("Password")

    def goto(self):
        self.page.goto("/login.html")

    def sign_in(self, email: str, password: str):
        self.email.fill(email)
        self.password.fill(password)
        self.page.get_by_role("button", name="Sign in").click()


def test_sign_in_via_page_object(page: Page):
    login = LoginPage(page)
    login.goto()
    login.sign_in("ada@pixel.dev", "pixel123")
    expect(page.get_by_role("heading", name="Hello, Ada")).to_be_visible()</pre>
<p>In a real project the class lives in its own module, for example <code>pages/login_page.py</code>, and you import it.</p>`,
    task: [
      'Write a <code>TodoPage</code> class whose <code>__init__</code> takes <code>page</code>',
      'Give it a <code>goto()</code> method, an <code>add_todo(text)</code> method and an <code>items</code> locator',
      'In a test: add <code>First</code> then <code>Second</code>, and assert <code>items</code> has the text <code>["First", "Second"]</code> in that order',
    ],
    hints: [
      'Locators are lazy, so it is fine to create them in <code>__init__</code> before the page has loaded.',
    ],
    starter: BASE + R`class TodoPage:
    def __init__(self, page: Page):
        self.page = page
        # create the input and items locators here

    # add goto() and add_todo(text) methods


def test_adds_todos_in_order(page: Page):
    todos = TodoPage(page)
    # use it!
`,
    solution: BASE + R`class TodoPage:
    def __init__(self, page: Page):
        self.page = page
        self.input = page.get_by_placeholder("What needs to be done?")
        self.items = page.get_by_role("listitem")

    def goto(self):
        self.page.goto("/todo.html")

    def add_todo(self, text: str):
        self.input.fill(text)
        self.input.press("Enter")


def test_adds_todos_in_order(page: Page):
    todos = TodoPage(page)
    todos.goto()
    todos.add_todo("First")
    todos.add_todo("Second")
    expect(todos.items).to_have_text(["First", "Second"])
`,
    checks: {
      mustUse: [
        { pattern: 'self\\.items\\s*=', label: 'Exposes an items locator' },
        { pattern: 'def\\s+add_todo\\s*\\(', label: 'Defines an add_todo() method' },
      ],
    },
  },

  // ───────────────────────────── Fixtures & configuration ─────────────────────────────
  'custom-fixtures': {
    content: R`
<p><strong>Fixtures</strong> are how pytest sets up what a test needs. You've already used built-in ones from pytest-playwright: <code>page</code>, <code>context</code>, <code>browser</code>, <code>playwright</code>, <code>base_url</code>. You can define your own with <code>@pytest.fixture</code>:</p>
<pre data-lang="python">import pytest


@pytest.fixture
def shop_page(page: Page):
    # ── setup: runs before the test ──
    shop_page = ShopPage(page)
    page.goto("/shop.html")

    yield shop_page          # ← the test runs here

    # ── teardown: runs after the test, even if it failed ──


def test_search(shop_page: ShopPage):
    ...                      # ready to go</pre>
<p>Why fixtures beat setup code at the top of every test:</p>
<ul>
  <li><strong>On demand.</strong> A fixture is only created if a test asks for it by parameter name.</li>
  <li><strong>Setup and teardown live together</strong> around <code>yield</code>, and teardown always runs.</li>
  <li><strong>Composable.</strong> Fixtures can depend on other fixtures, as <code>shop_page</code> depends on <code>page</code>.</li>
  <li><strong>Shareable.</strong> Put them in <code>conftest.py</code> and every test file in that folder can use them, without importing anything. <code>scope="session"</code> builds a fixture once for the whole run.</li>
</ul>
<p>Combined with page objects, this is the standard way a professional Playwright suite is structured.</p>`,
    task: [
      'Create a <code>todo_page</code> fixture that opens <code>/todo.html</code> and yields a <code>TodoPage</code>',
      'Test 1: add <code>Buy milk</code> and <code>Walk the dog</code> and assert both items in order',
      'Test 2: add both, then delete <code>Walk the dog</code> and assert only <code>Buy milk</code> remains',
    ],
    hints: [
      'Inside the fixture: <code>todo_page = TodoPage(page)</code>, <code>page.goto("/todo.html")</code>, <code>yield todo_page</code>.',
      'Delete buttons are labelled <code>"Delete &lt;todo text&gt;"</code>, so the <code>TodoPage</code> class below already handles that.',
    ],
    starter: WITH_PYTEST + R`class TodoPage:
    def __init__(self, page: Page):
        self.page = page
        self.input = page.get_by_placeholder("What needs to be done?")
        self.items = page.get_by_role("listitem")

    def add_todo(self, text: str):
        self.input.fill(text)
        self.input.press("Enter")

    def delete_todo(self, text: str):
        self.page.get_by_role("button", name="Delete " + text).click()


# @pytest.fixture
# def todo_page(page: Page):
#     ...


def test_adds_todos(todo_page):
    ...
`,
    solution: WITH_PYTEST + R`class TodoPage:
    def __init__(self, page: Page):
        self.page = page
        self.input = page.get_by_placeholder("What needs to be done?")
        self.items = page.get_by_role("listitem")

    def add_todo(self, text: str):
        self.input.fill(text)
        self.input.press("Enter")

    def delete_todo(self, text: str):
        self.page.get_by_role("button", name="Delete " + text).click()


@pytest.fixture
def todo_page(page: Page):
    todo_page = TodoPage(page)
    page.goto("/todo.html")
    yield todo_page


def test_adds_todos(todo_page: TodoPage):
    todo_page.add_todo("Buy milk")
    todo_page.add_todo("Walk the dog")
    expect(todo_page.items).to_have_text(["Buy milk", "Walk the dog"])


def test_deletes_a_todo(todo_page: TodoPage):
    todo_page.add_todo("Buy milk")
    todo_page.add_todo("Walk the dog")
    todo_page.delete_todo("Walk the dog")
    expect(todo_page.items).to_have_text(["Buy milk"])
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: '@pytest\\.fixture', label: 'Defines a fixture with @pytest.fixture' },
        { pattern: '\\byield\\b', label: 'Hands the value over with yield' },
      ],
    },
  },

  'auth-fixture': {
    content: R`
<p>Logging in through the UI at the start of every test is slow, and it makes every test depend on the login form. The professional pattern is to <strong>log in through the API</strong> and only test the login UI in its own tests.</p>
<p>The key is <code>page.request</code>: an API client that <strong>shares cookies with the page's browser context</strong>. If the login response sets a session cookie, the page is now signed in:</p>
<pre data-lang="python">@pytest.fixture
def admin_page(page: Page):
    res = page.request.post("/api/login", data={"email": "admin@pixel.dev", "password": "pixel123"})
    assert res.ok

    yield page                          # test runs signed in

    page.request.post("/api/logout")    # teardown</pre>
<p>A dict passed as <code>data=</code> is sent as a JSON body. Note that <code>res.ok</code> and <code>res.status</code> are <strong>properties</strong> in Python, while <code>res.json()</code> is a method.</p>
<p>A request context made with <code>playwright.request.new_context()</code> is different: it has its <strong>own</strong> cookie jar, separate from any page. Use <code>page.request</code> when the browser should share the session.</p>
<p><code>/orders.html</code> is protected. Without a session the server redirects to <code>/login.html</code>.</p>
${API_REFERENCE}`,
    task: [
      'Create an <code>authed_page</code> fixture that logs in as <code>ada@pixel.dev</code> via <code>page.request.post("/api/login", …)</code>, yields the page, and logs out afterwards',
      'Test 1: with <code>authed_page</code>, open <code>/orders.html</code>, assert the heading <code>"My orders"</code> and that test id <code>signed-in-as</code> reads <code>"Signed in as ada@pixel.dev"</code>',
      'Test 2: with the plain <code>page</code>, opening <code>/orders.html</code> lands on <code>/login.html</code>',
    ],
    hints: [
      'The password for every account is <code>pixel123</code>.',
    ],
    starter: 'import re\n\n' + WITH_PYTEST + R`# @pytest.fixture
# def authed_page(page: Page):
#     ...


def test_signed_in_users_see_their_orders_page(authed_page: Page):
    ...
`,
    solution: 'import re\n\n' + WITH_PYTEST + R`@pytest.fixture
def authed_page(page: Page):
    res = page.request.post("/api/login", data=${LOGIN})
    assert res.ok
    yield page
    page.request.post("/api/logout")


def test_signed_in_users_see_their_orders_page(authed_page: Page):
    authed_page.goto("/orders.html")
    expect(authed_page.get_by_role("heading", name="My orders")).to_be_visible()
    expect(authed_page.get_by_test_id("signed-in-as")).to_have_text("Signed in as ada@pixel.dev")


def test_anonymous_users_are_sent_to_the_login_page(page: Page):
    page.goto("/orders.html")
    expect(page).to_have_url(re.compile(r"login\.html"))
`,
    checks: {
      mustUse: [
        { pattern: '@pytest\\.fixture', label: 'Defines a fixture with @pytest.fixture' },
        { pattern: 'page\\.request\\.post\\(', label: 'Logs in with page.request' },
        { pattern: '\\byield\\b', label: 'Hands the page over with yield' },
      ],
    },
  },

  'storage-state': {
    content: R`
<p><code>storage_state</code> is a snapshot of a browser's <strong>cookies and localStorage</strong>. Load it into a new context and the user is already signed in.</p>
<p>In a real project you log in <strong>once per test run</strong>, then start every browser context from that state. pytest-playwright builds each context from the <code>browser_context_args</code> fixture, so override it in <code>conftest.py</code>:</p>
<pre data-lang="python">@pytest.fixture(scope="session")
def browser_context_args(browser_context_args, playwright, base_url):
    api = playwright.request.new_context(base_url=base_url)
    api.post("/api/login", data={"email": "ada@pixel.dev", "password": "pixel123"})
    state = api.storage_state()      # a dict; pass path="auth.json" to save a file instead
    api.dispose()
    return {**browser_context_args, "storage_state": state}</pre>
<ul>
  <li>Asking for <code>browser_context_args</code> inside your override gives you the <em>original</em> value (it already holds the base URL), so you extend it instead of replacing it.</li>
  <li><code>scope="session"</code> means the login happens once, however many tests use <code>page</code>.</li>
  <li>If you save the state to a file, keep that file out of git: it contains real session tokens.</li>
</ul>
<p>Now <em>every</em> <code>page</code> in the file starts signed in, without a single line of login code in the tests.</p>
${API_REFERENCE}`,
    task: [
      'Override <code>browser_context_args</code> with a session-scoped fixture that logs in as <code>ada@pixel.dev</code> through a new request context and adds its <code>storage_state()</code>',
      'Test 1: open <code>/orders.html</code> with the normal <code>page</code>. Assert the heading <code>"My orders"</code> and the text <code>"You have no orders yet."</code>',
      'Test 2: using the <code>context</code> fixture, assert <code>context.cookies()</code> includes a cookie named <code>pm_session</code>',
    ],
    hints: [
      'Cookies are dicts: <code>assert "pm_session" in [c["name"] for c in context.cookies()]</code>',
    ],
    starter: 'import pytest\nfrom playwright.sync_api import BrowserContext, Page, expect\n\n\n' + R`# @pytest.fixture(scope="session")
# def browser_context_args(browser_context_args, playwright, base_url):
#     ...


def test_orders_page_works_without_a_ui_login(page: Page):
    ...
`,
    solution: 'import pytest\nfrom playwright.sync_api import BrowserContext, Page, expect\n\n\n' + R`@pytest.fixture(scope="session")
def browser_context_args(browser_context_args, playwright, base_url):
    api = playwright.request.new_context(base_url=base_url)
    api.post("/api/login", data=${LOGIN})
    state = api.storage_state()
    api.dispose()
    return {**browser_context_args, "storage_state": state}


def test_orders_page_works_without_a_ui_login(page: Page):
    page.goto("/orders.html")
    expect(page.get_by_role("heading", name="My orders")).to_be_visible()
    expect(page.get_by_text("You have no orders yet.")).to_be_visible()


def test_the_session_cookie_is_loaded_into_the_context(context: BrowserContext):
    names = [cookie["name"] for cookie in context.cookies()]
    assert "pm_session" in names
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'def\\s+browser_context_args\\s*\\(', label: 'Overrides the browser_context_args fixture' },
        { pattern: '\\.storage_state\\(', label: 'Captures state with storage_state()' },
      ],
    },
  },

  'test-use-options': {
    title: 'Context options: devices & viewports',
    content: R`
<p>Every browser context can be created with <strong>options</strong>: <code>viewport</code>, <code>locale</code>, <code>color_scheme</code>, <code>timezone_id</code> and many more. With pytest-playwright you set them for a test, or a whole class, with the <code>browser_context_args</code> marker:</p>
<pre data-lang="python">@pytest.mark.browser_context_args(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
class TestMobile:
    def test_something(self, page: Page):
        ...   # runs on a phone-sized screen


@pytest.mark.browser_context_args(locale="de-DE", timezone_id="Europe/Berlin")
def test_german_dates(page: Page): ...

@pytest.mark.browser_context_args(color_scheme="dark")
def test_dark_mode(page: Page): ...</pre>
<p>For options that apply to the whole run, override the <code>browser_context_args</code> fixture in <code>conftest.py</code>. From the command line, <code>pytest --device="iPhone 13"</code> emulates a device and <code>--browser webkit --browser firefox</code> runs every test once per browser.</p>
<p>Pixel Market's top navigation collapses into a <strong>Menu</strong> button below 640px wide.</p>`,
    task: [
      'Write a test class marked with <code>browser_context_args</code> for a viewport of <code>375 × 740</code>',
      'Mobile test: on <code>/welcome.html</code>, the <code>"Shop"</code> link inside the <code>Main</code> navigation is hidden and the <code>"Menu"</code> button is visible',
      'Click <code>"Menu"</code>: it gets <code>aria-expanded="true"</code> and the <code>"Shop"</code> link becomes visible',
      'Desktop test (outside the class): the <code>"Menu"</code> button is hidden and <code>"Shop"</code> is visible',
    ],
    hints: [
      'Scope the link to the nav, because "Shop" is also a substring of "Start shopping": <code>page.get_by_role("navigation", name="Main").get_by_role("link", name="Shop")</code>',
      '<code>expect(menu).to_have_attribute("aria-expanded", "true")</code>',
    ],
    starter: WITH_PYTEST + R`# @pytest.mark.browser_context_args(...)
class TestOnAPhone:
    def test_navigation_collapses_into_a_menu(self, page: Page):
        page.goto("/welcome.html")


def test_desktop_shows_the_full_navigation(page: Page):
    page.goto("/welcome.html")
`,
    solution: WITH_PYTEST + R`@pytest.mark.browser_context_args(viewport={"width": 375, "height": 740})
class TestOnAPhone:
    def test_navigation_collapses_into_a_menu(self, page: Page):
        page.goto("/welcome.html")
        nav = page.get_by_role("navigation", name="Main")
        menu = nav.get_by_role("button", name="Menu")
        shop = nav.get_by_role("link", name="Shop")

        expect(shop).to_be_hidden()
        expect(menu).to_be_visible()

        menu.click()
        expect(menu).to_have_attribute("aria-expanded", "true")
        expect(shop).to_be_visible()


def test_desktop_shows_the_full_navigation(page: Page):
    page.goto("/welcome.html")
    nav = page.get_by_role("navigation", name="Main")
    expect(nav.get_by_role("button", name="Menu")).to_be_hidden()
    expect(nav.get_by_role("link", name="Shop")).to_be_visible()
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'browser_context_args', label: 'Configures the context with browser_context_args' },
        { pattern: 'viewport', label: 'Sets a viewport' },
      ],
    },
  },

  // ───────────────────────────── API testing ─────────────────────────────
  'api-testing': {
    title: 'API testing with APIRequestContext',
    content: R`
<p>Playwright can test HTTP APIs directly, with no browser involved. <code>playwright.request.new_context()</code> creates an <strong>API client</strong>. Wrap it in a fixture so every test gets a fresh one that is cleaned up afterwards:</p>
<pre data-lang="python">import pytest
from playwright.sync_api import Playwright


@pytest.fixture
def api(playwright: Playwright, base_url: str):
    context = playwright.request.new_context(base_url=base_url)
    yield context
    context.dispose()


def test_health_check(api):
    res = api.get("/api/health")
    assert res.ok                    # 2xx status
    assert res.status == 200
    assert res.json() == {"status": "up"}


created = api.post("/api/things", data={"name": "x"})   # a dict is sent as JSON</pre>
<p>For API checks you use plain <code>assert</code>, which checks a value once. pytest shows both sides of a failed comparison, so <code>assert users[0]["name"] == "Ada Lovelace"</code> gives a readable error. Remember that <code>status</code> and <code>ok</code> are properties, and <code>json()</code> is a method.</p>
<p>The API: <code>GET /api/users</code> returns 3 users. <code>POST /api/users</code> with <code>{"name": …}</code> returns <strong>201</strong> and the new user, which has an <code>id</code>.</p>`,
    task: [
      'Test 1: <code>GET /api/users</code> returns status <code>200</code>, 3 users, and the first is named <code>Ada Lovelace</code>',
      'Test 2: <code>POST /api/users</code> with <code>{"name": "Grace Hopper"}</code> returns <code>201</code> and a body with that name and an <code>id</code>',
    ],
    hints: [
      '<code>assert len(users) == 3</code> and <code>assert users[0]["name"] == "Ada Lovelace"</code>.',
      '<code>assert "id" in user</code> checks that a key exists.',
    ],
    starter: API_IMPORTS + API_FIXTURE + R`

def test_get_users_lists_the_team(api):
    ...


def test_post_users_creates_a_user(api):
    ...
`,
    solution: API_IMPORTS + API_FIXTURE + R`

def test_get_users_lists_the_team(api):
    res = api.get("/api/users")
    assert res.status == 200

    users = res.json()
    assert len(users) == 3
    assert users[0]["name"] == "Ada Lovelace"


def test_post_users_creates_a_user(api):
    res = api.post("/api/users", data={"name": "Grace Hopper"})
    assert res.status == 201

    user = res.json()
    assert user["name"] == "Grace Hopper"
    assert "id" in user
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: '\\.get\\(\\s*f?["\']/api/users', label: 'Calls GET /api/users' },
        { pattern: '\\.post\\(\\s*f?["\']/api/users', label: 'Calls POST /api/users' },
      ],
    },
  },

  'api-auth': {
    content: R`
<p>Most APIs need authentication, and a large part of API testing is <strong>negative testing</strong>: checking that the API refuses what it should refuse. A typical token flow:</p>
<pre data-lang="python">login = api.post("/api/login", data={"email": email, "password": password})
token = login.json()["token"]

res = api.get("/api/me", headers={"Authorization": f"Bearer {token}"})</pre>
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
<p><strong>Gotcha:</strong> an API request context <strong>keeps cookies</strong>, like a browser. After a successful <code>/api/login</code>, later calls with the same context are signed in through the cookie even without the header. Do "no auth" checks in their own test: the <code>api</code> fixture gives each test a fresh context.</p>
${API_REFERENCE}`,
    task: [
      'Test 1: <code>GET /api/orders</code> without any auth returns <code>401</code> and the body <code>{"error": "Unauthorized"}</code>',
      'Test 2: logging in with the wrong password returns <code>401</code>',
      'Test 3: log in as <code>ada@pixel.dev</code>, read the <code>token</code>, then <code>GET /api/orders</code> with an <code>Authorization: Bearer …</code> header returns <code>200</code> and an empty list',
    ],
    hints: [
      '<code>assert res.json() == {"error": "Unauthorized"}</code>',
    ],
    starter: API_IMPORTS + API_FIXTURE + R`

def test_orders_require_authentication(api):
    ...


def test_a_wrong_password_is_rejected(api):
    ...


def test_a_valid_token_can_list_orders(api):
    ...
`,
    solution: API_IMPORTS + API_FIXTURE + R`

def test_orders_require_authentication(api):
    res = api.get("/api/orders")
    assert res.status == 401
    assert res.json() == {"error": "Unauthorized"}


def test_a_wrong_password_is_rejected(api):
    res = api.post("/api/login", data={"email": "ada@pixel.dev", "password": "wrong"})
    assert res.status == 401


def test_a_valid_token_can_list_orders(api):
    login = api.post("/api/login", data=${LOGIN})
    assert login.ok
    token = login.json()["token"]

    res = api.get("/api/orders", headers={"Authorization": f"Bearer {token}"})
    assert res.status == 200
    assert res.json() == []
`,
    checks: {
      minTests: 3,
      mustUse: [
        { pattern: 'Authorization', label: 'Sends an Authorization header' },
        { pattern: '401', label: 'Checks for 401 Unauthorized' },
      ],
    },
  },

  'api-crud': {
    content: R`
<p>For a suite of authenticated API tests, build a dedicated <strong>API client</strong> fixture with <code>playwright.request.new_context()</code>. It carries the base URL and auth headers for every call:</p>
<pre data-lang="python">@pytest.fixture
def api(playwright: Playwright, base_url: str):
    login = playwright.request.new_context(base_url=base_url)
    token = login.post("/api/login", data=CREDENTIALS).json()["token"]
    login.dispose()

    context = playwright.request.new_context(
        base_url=base_url,
        extra_http_headers={"Authorization": f"Bearer {token}"},
    )
    yield context
    context.dispose()</pre>
<p>Then test a resource through its whole <strong>lifecycle</strong>, checking the status code <em>and</em> the body at each step:</p>
<pre data-lang="python">created = api.post("/api/things", data={"name": "x"})    # C
read    = api.get(f"/api/things/{thing_id}")              # R
updated = api.patch(f"/api/things/{thing_id}", data={…})  # U  (or api.put)
removed = api.delete(f"/api/things/{thing_id}")           # D</pre>
<p>To check some fields of a dict and ignore the rest, compare item views: <code>assert {"status": "processing"}.items() &lt;= order.items()</code>. Always prove a delete really worked by reading the resource again and expecting a <code>404</code>.</p>
${API_REFERENCE}`,
    task: [
      'Make the <code>api</code> fixture log in and create an authenticated client, and dispose of it afterwards',
      'Lifecycle test: <code>POST /api/orders</code> with 2 × USB-C Cable (<code>productId: 3</code>) → <code>201</code>, <code>status: "processing"</code>, <code>total: 18</code>',
      '<code>GET</code> it by id → <code>200</code> with the same id',
      '<code>PATCH</code> it to <code>{"status": "cancelled"}</code> → <code>200</code>, and the body\'s status is <code>cancelled</code>',
      '<code>DELETE</code> it → <code>204</code>, then <code>GET</code> it again → <code>404</code>',
      '<em>Bonus:</em> a second test where <code>"items": []</code> is rejected with <code>400</code>',
    ],
    hints: [
      'Order ids are strings like <code>"ORD-1001"</code>, so build URLs with an f-string: <code>f"/api/orders/{order[\'id\']}"</code>.',
    ],
    starter: API_IMPORTS + R`@pytest.fixture
def api(playwright: Playwright, base_url: str):
    # log in, then create an API client with an Authorization header
    ...


def test_order_lifecycle(api):
    ...
`,
    solution: API_IMPORTS + R`@pytest.fixture
def api(playwright: Playwright, base_url: str):
    login = playwright.request.new_context(base_url=base_url)
    token = login.post("/api/login", data=${LOGIN}).json()["token"]
    login.dispose()

    context = playwright.request.new_context(
        base_url=base_url,
        extra_http_headers={"Authorization": f"Bearer {token}"},
    )
    yield context
    context.dispose()


def test_order_lifecycle(api):
    created = api.post("/api/orders", data={"items": [{"productId": 3, "quantity": 2}]})
    assert created.status == 201
    order = created.json()
    assert {"status": "processing", "total": 18}.items() <= order.items()
    url = f"/api/orders/{order['id']}"

    read = api.get(url)
    assert read.status == 200
    assert read.json()["id"] == order["id"]

    cancelled = api.patch(url, data={"status": "cancelled"})
    assert cancelled.status == 200
    assert cancelled.json()["status"] == "cancelled"

    removed = api.delete(url)
    assert removed.status == 204

    gone = api.get(url)
    assert gone.status == 404


def test_an_order_needs_at_least_one_item(api):
    res = api.post("/api/orders", data={"items": []})
    assert res.status == 400
    assert res.json()["error"] == "items must be a non-empty array"
`,
    checks: {
      mustUse: [
        { pattern: 'request\\.new_context\\(', label: 'Builds a client with request.new_context()' },
        { pattern: '\\.patch\\(', label: 'Updates with PATCH' },
        { pattern: '\\.delete\\(', label: 'Deletes with DELETE' },
        { pattern: '404', label: 'Verifies the delete with a 404' },
      ],
    },
  },

  'api-schema': {
    content: R`
<p>Checking a couple of fields isn't enough when other teams consume your API. <strong>Contract tests</strong> check the shape of every object: field names and types.</p>
<pre data-lang="python">assert set(user) == {"id", "email", "name", "createdAt"}   # exactly these keys
assert type(user["id"]) is int
assert isinstance(user["name"], str)
assert "@" in user["email"]

assert any(u["name"] == "Ada" for u in users)               # at least one match
assert "application/json" in res.headers["content-type"]</pre>
<p><strong>Watch out:</strong> in Python <code>True</code> is also an <code>int</code>, so <code>isinstance(True, int)</code> is <code>True</code>. Use <code>type(x) is int</code> when you must tell numbers and booleans apart. JSON numbers like <code>89</code> arrive as <code>int</code>, and <code>89.5</code> as <code>float</code>.</p>
<p>Pass query-string parameters with <code>params</code> instead of building URLs by hand:</p>
<pre data-lang="python">api.get("/api/products", params={"q": "cable", "inStock": "true"})</pre>
<p>In bigger projects, teams often validate against a JSON Schema (the <code>jsonschema</code> package) or a <code>pydantic</code> model. The idea is the same.</p>`,
    task: [
      'Test 1: <code>GET /api/products</code> returns JSON, at least one product, and <strong>every</strong> product has exactly the keys <code>id</code>, <code>name</code>, <code>price</code>, <code>inStock</code> with types int, str, number and bool',
      'Test 2: with <code>params={"inStock": "true"}</code>, there are 4 products and every one has <code>inStock</code> set to <code>True</code>',
    ],
    hints: [
      'A price could be an int or a float: <code>type(product["price"]) in (int, float)</code>.',
    ],
    starter: API_IMPORTS + API_FIXTURE + R`

def test_products_match_the_contract(api):
    ...


def test_the_in_stock_filter_works(api):
    ...
`,
    solution: API_IMPORTS + API_FIXTURE + R`

def test_products_match_the_contract(api):
    res = api.get("/api/products")
    assert res.ok
    assert "application/json" in res.headers["content-type"]

    products = res.json()
    assert len(products) > 0
    for product in products:
        assert set(product) == {"id", "name", "price", "inStock"}
        assert type(product["id"]) is int
        assert type(product["name"]) is str
        assert type(product["price"]) in (int, float)
        assert type(product["inStock"]) is bool


def test_the_in_stock_filter_works(api):
    res = api.get("/api/products", params={"inStock": "true"})
    products = res.json()
    assert len(products) == 4
    assert all(product["inStock"] is True for product in products)
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'isinstance\\(|type\\(', label: 'Checks value types' },
        { pattern: 'params\\s*=', label: 'Sends query params with params=' },
      ],
    },
  },

  'api-polling': {
    title: 'Eventual consistency: polling',
    content: R`
<p>Real backends are asynchronous. Orders get processed by queues and emails go out later. Don't add one long sleep. <strong>Poll</strong>: check repeatedly until the expected state appears, or give up after a deadline:</p>
<pre data-lang="python">import time

deadline = time.monotonic() + 10      # give up after 10 seconds
state = None
while time.monotonic() &lt; deadline:
    state = api.get(f"/api/jobs/{job_id}").json()["state"]
    if state == "done":
        break
    time.sleep(0.25)                  # a short pause between checks

assert state == "done", f"job never finished (last state: {state})"</pre>
<p>The short pause inside the loop is fine: the test moves on as soon as the state is right. What you must avoid is a fixed wait such as <code>page.wait_for_timeout(3000)</code> that <em>hopes</em> the work is finished. (TypeScript's Playwright Test has this built in as <code>expect.poll()</code>; in Python you write the loop, or put it in a helper.)</p>
<p>This test also uses the API context's <strong>cookie jar</strong>: after <code>POST /api/login</code>, later calls with the same context are signed in automatically.</p>
${API_REFERENCE}`,
    task: [
      'Log in with <code>api.post("/api/login", …)</code>',
      'Create an <strong>express</strong> order for a Mechanical Keyboard (<code>productId: 1</code>) and assert its status is <code>processing</code>',
      'Poll <code>GET /api/orders/:id</code> until the status is <code>shipped</code> (it takes about 2s), with a deadline of a few seconds',
      'Do <strong>not</strong> use <code>wait_for_timeout</code>',
    ],
    hints: [
      'Give the deadline plenty of room above 2 seconds, for example 10 seconds.',
    ],
    starter: 'import time\n\n' + API_IMPORTS + API_FIXTURE + R`

def test_express_orders_ship_automatically(api):
    ...
`,
    solution: 'import time\n\n' + API_IMPORTS + API_FIXTURE + R`

def test_express_orders_ship_automatically(api):
    api.post("/api/login", data=${LOGIN})

    res = api.post("/api/orders", data={"items": [{"productId": 1, "quantity": 1}], "shipping": "express"})
    assert res.status == 201
    order = res.json()
    assert order["status"] == "processing"

    deadline = time.monotonic() + 10
    status = None
    while time.monotonic() < deadline:
        status = api.get(f"/api/orders/{order['id']}").json()["status"]
        if status == "shipped":
            break
        time.sleep(0.25)
    assert status == "shipped"
`,
    checks: {
      mustUse: [{ pattern: '\\bwhile\\b|\\bfor\\b[^\\n]*\\brange\\(', label: 'Polls in a loop until the status changes' }],
      mustNotUse: [{ pattern: 'wait_for_timeout\\(', label: 'No fixed sleeps (wait_for_timeout)' }],
    },
  },

  // ───────────────────────────── Network mocking ─────────────────────────────
  'network-mocking': {
    content: R`
<p>The Team page loads its data from <code>GET /api/users</code>. With <code>page.route()</code> you can intercept that request and answer it yourself. This lets you test edge cases without touching the backend:</p>
<pre data-lang="python">page.route("**/api/users", lambda route: route.fulfill(json=[{"id": 1, "name": "Test User"}]))
page.goto("/users.html")   # register the route BEFORE the page makes the request

# simulate a server error
page.route("**/api/users", lambda route: route.fulfill(status=500))

# or kill it, or let it through (continue is a Python keyword, hence the underscore)
page.route("**/*.png", lambda route: route.abort())
page.route("**/api/**", lambda route: route.continue_())</pre>
<p>A handler can also be a normal <code>def handle(route):</code> function when it needs more than one line.</p>
<p>The real API returns <em>Ada Lovelace, Alan Turing and Katherine Johnson</em>. Your test should only pass when your mock is used.</p>`,
    task: [
      'Mock <code>**/api/users</code> to return two users: <code>Grace Hopper</code> and <code>Margaret Hamilton</code>',
      'Open <code>/users.html</code>',
      'Assert the list items are exactly those two names, in that order',
      'Assert the member count (test id <code>member-count</code>) says <code>"2 members"</code>',
      '<em>Bonus:</em> second test: mock a <code>500</code> and assert the alert <code>"Could not load the team"</code>',
    ],
    hints: [
      '<code>route.fulfill(json=[...])</code> sets the body and the JSON content-type for you.',
      'Users need <code>id</code> and <code>name</code> fields.',
    ],
    starter: BASE + R`def test_shows_the_team_from_the_api(page: Page):
    # 1. mock the API
    # 2. open the page
    # 3. assert on what is rendered
    ...
`,
    solution: BASE + R`def test_shows_the_team_from_the_api(page: Page):
    page.route("**/api/users", lambda route: route.fulfill(json=[
        {"id": 1, "name": "Grace Hopper"},
        {"id": 2, "name": "Margaret Hamilton"},
    ]))

    page.goto("/users.html")

    expect(page.get_by_role("listitem")).to_have_text(["Grace Hopper", "Margaret Hamilton"])
    expect(page.get_by_test_id("member-count")).to_have_text("2 members")


def test_shows_an_error_when_the_api_fails(page: Page):
    page.route("**/api/users", lambda route: route.fulfill(status=500))
    page.goto("/users.html")
    expect(page.get_by_role("alert")).to_have_text("Could not load the team")
`,
    checks: {
      mustUse: [
        { pattern: 'page\\.route\\(', label: 'Intercepts with page.route()' },
        { pattern: '\\.fulfill\\(', label: 'Responds with route.fulfill()' },
      ],
    },
  },

  'modify-responses': {
    content: R`
<p>Sometimes you want the <em>real</em> backend response with one small change, for example to add an edge case or flip a feature flag. <code>route.fetch()</code> performs the real request, then you fulfill with a modified copy:</p>
<pre data-lang="python">def handle(route: Route):
    response = route.fetch()                   # real network call
    data = response.json()
    data["featureFlags"]["newCheckout"] = True # tweak it
    route.fulfill(response=response, json=data)  # keep status + headers, swap the body

page.route("**/api/settings", handle)</pre>
<p>Related tools:</p>
<ul>
  <li><code>page.route_from_har("api.har", url="**/api/**")</code> replays a recorded HAR file, a whole recorded backend.</li>
  <li><code>page.unroute(url)</code> removes a handler. <code>context.route()</code> intercepts for every page in the context.</li>
  <li><code>route.continue_(headers={…}, post_data=…)</code> modifies the <em>request</em> instead of the response.</li>
</ul>`,
    task: [
      'Intercept <code>**/api/users</code>, fetch the real response, and append <code>{"id": 99, "name": "Test Engineer"}</code>',
      'Open <code>/users.html</code>',
      'Assert the list shows the 3 real members followed by <code>Test Engineer</code>',
      'Assert the member count says <code>"4 members"</code>',
    ],
    hints: [
      'The real members are Ada Lovelace, Alan Turing and Katherine Johnson.',
      'Import the type with <code>from playwright.sync_api import Route</code> if you want the annotation.',
    ],
    starter: 'from playwright.sync_api import Page, Route, expect\n\n\n' + R`def test_an_extra_team_member_is_shown(page: Page):
    ...
`,
    solution: 'from playwright.sync_api import Page, Route, expect\n\n\n' + R`def test_an_extra_team_member_is_shown(page: Page):
    def add_member(route: Route):
        response = route.fetch()
        users = response.json()
        users.append({"id": 99, "name": "Test Engineer"})
        route.fulfill(response=response, json=users)

    page.route("**/api/users", add_member)

    page.goto("/users.html")

    expect(page.get_by_role("listitem")).to_have_text([
        "Ada Lovelace",
        "Alan Turing",
        "Katherine Johnson",
        "Test Engineer",
    ])
    expect(page.get_by_test_id("member-count")).to_have_text("4 members")
`,
    checks: {
      mustUse: [
        { pattern: 'route\\.fetch\\(', label: 'Fetches the real response with route.fetch()' },
        { pattern: '\\.fulfill\\(', label: 'Responds with route.fulfill()' },
      ],
    },
  },

  'wait-for-request': {
    content: R`
<p>A form can <em>look</em> fine and still send the wrong data to the backend. Catch that by inspecting the request the page sends. In Python you wrap the action in a <code>with</code> block that waits for the request:</p>
<pre data-lang="python">with page.expect_request("**/api/subscribe") as request_info:
    page.get_by_role("button", name="Subscribe").click()     # 1. trigger it inside the block

req = request_info.value                                      # 2. inspect
assert req.method == "POST"
assert req.post_data_json == {"email": "ada@pixel.dev"}
assert "application/json" in req.headers["content-type"]

response = req.response()
assert response.status == 201</pre>
<ul>
  <li>The <code>with</code> block starts listening <em>before</em> the click, so the request can't slip past.</li>
  <li><code>page.expect_response(…)</code> works the same way. Both also accept a function: <code>page.expect_response(lambda r: "/api/subscribe" in r.url and r.status == 201)</code>.</li>
  <li><code>method</code>, <code>url</code>, <code>headers</code> and <code>post_data_json</code> are properties; <code>response()</code> is a method.</li>
</ul>
<p>To watch all traffic, use <code>page.on("request", lambda r: print(r.method, r.url))</code>. The output appears in the Results panel.</p>`,
    task: [
      'On <code>/contact.html</code>, fill in Name <code>Ada Lovelace</code>, Email <code>ada@pixel.dev</code>, Topic <code>Returns &amp; refunds</code> (value <code>returns</code>), Message <code>My keyboard arrived broken.</code>',
      'Wait for the request to <code>**/api/contact</code> while clicking <code>"Send message"</code>',
      'Assert it is a <code>POST</code> whose JSON body is exactly <code>{"name", "email", "topic": "returns", "message"}</code>',
      'Assert the response status is <code>201</code>',
      'Assert the status message reads <code>"Thanks, Ada Lovelace! We will reply within 24 hours."</code>',
    ],
    hints: [
      'The confirmation has <code>role="status"</code>.',
      'Avoid naming your variable <code>request</code>: pytest has a built-in fixture with that name. <code>req</code> is fine.',
    ],
    starter: BASE + R`def test_the_contact_form_sends_the_right_data(page: Page):
    page.goto("/contact.html")

`,
    solution: BASE + R`def test_the_contact_form_sends_the_right_data(page: Page):
    page.goto("/contact.html")
    page.get_by_label("Name").fill("Ada Lovelace")
    page.get_by_label("Email").fill("ada@pixel.dev")
    page.get_by_label("Topic").select_option("returns")
    page.get_by_label("Message").fill("My keyboard arrived broken.")

    with page.expect_request("**/api/contact") as request_info:
        page.get_by_role("button", name="Send message").click()

    req = request_info.value
    assert req.method == "POST"
    assert req.post_data_json == {
        "name": "Ada Lovelace",
        "email": "ada@pixel.dev",
        "topic": "returns",
        "message": "My keyboard arrived broken.",
    }

    response = req.response()
    assert response.status == 201

    expect(page.get_by_role("status")).to_have_text("Thanks, Ada Lovelace! We will reply within 24 hours.")
`,
    checks: {
      mustUse: [
        { pattern: 'expect_request\\(|expect_response\\(', label: 'Waits for the network call' },
        { pattern: 'post_data_json', label: 'Inspects the body with post_data_json' },
      ],
    },
  },

  'mock-errors-latency': {
    title: 'Simulating failures',
    content: R`
<p>Error handling is where real bugs hide, and it's hard to trigger against a healthy backend. With routing you can make the network fail on demand:</p>
<pre data-lang="python"># server errors
page.route("**/api/save", lambda route: route.fulfill(status=500, json={"error": "boom"}))
page.route("**/api/save", lambda route: route.fulfill(status=503, body="Service Unavailable"))

# network failures (no response at all)
page.route("**/api/save", lambda route: route.abort("failed"))   # or "timedout", "connectionrefused"

# go fully offline
page.context.set_offline(True)</pre>
<p><strong>Slow networks:</strong> with the sync API, a route handler that sleeps also pauses your test, so you can't watch a loading state while the request hangs. Playwright's async API (<code>playwright.async_api</code> with <code>await asyncio.sleep()</code> in the handler) can do it.</p>
<p>Shared form-filling steps belong in a plain helper function. It keeps each test focused on what makes it different.</p>`,
    task: [
      'Fill in the contact form with any valid values (the helper function does this for you)',
      'Test 1: mock <code>**/api/contact</code> with a <code>500</code> → the alert reads <code>"Something went wrong. Please try again."</code> and <code>"Send message"</code> is enabled again',
      'Test 2: <code>abort</code> the request → the same alert appears',
    ],
    hints: [
      'Register the route before you click the button.',
    ],
    starter: BASE + R`def fill_form(page: Page):
    page.goto("/contact.html")
    page.get_by_label("Name").fill("Ada Lovelace")
    page.get_by_label("Email").fill("ada@pixel.dev")
    page.get_by_label("Message").fill("Hello!")


def test_shows_an_error_when_the_server_fails(page: Page):
    ...
`,
    solution: BASE + R`def fill_form(page: Page):
    page.goto("/contact.html")
    page.get_by_label("Name").fill("Ada Lovelace")
    page.get_by_label("Email").fill("ada@pixel.dev")
    page.get_by_label("Message").fill("Hello!")


def test_shows_an_error_when_the_server_fails(page: Page):
    page.route("**/api/contact", lambda route: route.fulfill(status=500, json={"error": "boom"}))
    fill_form(page)
    page.get_by_role("button", name="Send message").click()

    expect(page.get_by_role("alert")).to_have_text("Something went wrong. Please try again.")
    expect(page.get_by_role("button", name="Send message")).to_be_enabled()


def test_shows_an_error_when_the_network_is_down(page: Page):
    page.route("**/api/contact", lambda route: route.abort("failed"))
    fill_form(page)
    page.get_by_role("button", name="Send message").click()

    expect(page.get_by_role("alert")).to_have_text("Something went wrong. Please try again.")
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'status\\s*=\\s*5\\d\\d', label: 'Mocks a 5xx server error' },
        { pattern: '\\.abort\\(', label: 'Simulates a network failure with route.abort()' },
      ],
    },
  },

  // ───────────────────────────── Real-world patterns ─────────────────────────────
  'data-driven': {
    content: R`
<p>QA suites often run the same flow with many inputs. <code>@pytest.mark.parametrize</code> turns one test function into <strong>one test per case</strong>, each with its own result:</p>
<pre data-lang="python">@pytest.mark.parametrize(
    "query, expected",
    [
        ("cable", 1),
        ("mouse", 1),
        ("zzz", 0),
    ],
)
def test_search(page: Page, query: str, expected: int):
    page.goto("/shop.html")
    page.get_by_placeholder("Search products").fill(query)
    expect(page.get_by_role("list", name="Products").get_by_role("listitem")).to_have_count(expected)</pre>
<ul>
  <li>The first argument names the parameters; each tuple in the list is one case.</li>
  <li>Add <code>ids=["…", "…"]</code> to give each case a readable name in the report, like <code>test_search[cable]</code>.</li>
  <li>The data can come from anywhere: a JSON or CSV file you load at import time, or a function that builds the list.</li>
</ul>`,
    task: [
      'Generate <strong>one test per case</strong> for the login form on <code>/login.html</code>',
      'Empty email + <code>pixel123</code> → alert <code>"Email is required"</code>',
      'Email <code>ada</code> (no @) + <code>pixel123</code> → alert <code>"Invalid email or password"</code>',
      'Email <code>ada@pixel.dev</code> + password <code>nope</code> → alert <code>"Invalid email or password"</code>',
    ],
    hints: [
      'Each case needs an email, a password and the expected error: <code>("", "pixel123", "Email is required")</code>.',
    ],
    starter: WITH_PYTEST + R`# @pytest.mark.parametrize("email, password, error", [ ... ])
def test_login_rejects(page: Page):
    ...
`,
    solution: WITH_PYTEST + R`@pytest.mark.parametrize(
    "email, password, error",
    [
        ("", "pixel123", "Email is required"),
        ("ada", "pixel123", "Invalid email or password"),
        ("ada@pixel.dev", "nope", "Invalid email or password"),
    ],
    ids=["an empty email", "an email without @", "a wrong password"],
)
def test_login_rejects(page: Page, email: str, password: str, error: str):
    page.goto("/login.html")
    page.get_by_label("Email").fill(email)
    page.get_by_label("Password").fill(password)
    page.get_by_role("button", name="Sign in").click()
    expect(page.get_by_role("alert")).to_have_text(error)
`,
    checks: {
      minTests: 3,
      mustUse: [{ pattern: '@pytest\\.mark\\.parametrize\\(', label: 'Generates tests with @pytest.mark.parametrize' }],
    },
  },

  'steps-tags': {
    title: 'Markers & assertion messages',
    content: R`
<p>When a long end-to-end test fails in CI, the report should say <em>what</em> broke and <em>why</em>. Two tools help:</p>
<pre data-lang="python">@pytest.mark.smoke
def test_checkout_works(page: Page):
    page.goto("/shop.html")
    # …
    expect(page.get_by_test_id("cart-count"), "the cart should hold one item").to_have_text("1")</pre>
<ul>
  <li><strong>Markers</strong> label tests so you can run slices of the suite: <code>pytest -m smoke</code>, or skip some with <code>pytest -m "not slow"</code>. Register your markers in <code>pytest.ini</code> (done for you here: <code>smoke</code> and <code>slow</code>).</li>
  <li>The second argument to <code>expect()</code> is a <strong>custom message</strong>. When the assertion fails, the report leads with <em>your</em> explanation instead of only "expected '1', got '2'". Plain <code>assert</code> takes one too: <code>assert ok, "why it matters"</code>.</li>
  <li>For named steps, split a long test into small, well-named helper functions. Each one shows up in the traceback when it fails.</li>
  <li>Soft assertions (keep going after a failure) aren't built in; the <code>pytest-check</code> plugin adds them.</li>
</ul>`,
    task: [
      'Write a test marked <code>@pytest.mark.smoke</code>',
      'Go to <code>/shop.html</code> and add <strong>Mechanical Keyboard</strong> and <strong>Wireless Mouse</strong> to the cart',
      'Assert the cart count is <code>"2"</code>, with a custom message in <code>expect()</code>',
      'Assert the total is <code>"Total: $118.00"</code>',
    ],
    hints: [
      'The message goes inside <code>expect(…)</code>, after the locator: <code>expect(locator, "message").to_have_text("2")</code>.',
    ],
    starter: WITH_PYTEST + R`def test_cart_totals_add_up(page: Page):
    # Mark this test as smoke, and give an assertion a custom message
    ...
`,
    solution: WITH_PYTEST + R`@pytest.mark.smoke
def test_cart_totals_add_up(page: Page):
    page.goto("/shop.html")

    products = page.get_by_role("list", name="Products").get_by_role("listitem")
    products.filter(has_text="Mechanical Keyboard").get_by_role("button", name="Add to cart").click()
    products.filter(has_text="Wireless Mouse").get_by_role("button", name="Add to cart").click()

    expect(page.get_by_test_id("cart-count"), "the cart should hold both products").to_have_text("2")
    expect(page.get_by_test_id("cart-total")).to_have_text("Total: $118.00")
`,
    checks: {
      mustUse: [
        { pattern: '@pytest\\.mark\\.smoke', label: 'Marks the test as smoke' },
        { pattern: 'expect\\([^\\n]*,\\s*(message\\s*=\\s*)?f?["\'][^"\'\\n]+["\']\\s*\\)\\s*\\.\\s*(not_)?to_', label: 'Gives an assertion a custom message' },
      ],
    },
  },

  'hybrid-ui-api': {
    content: R`
<p>Senior QA engineers mix the two layers in one test:</p>
<ol>
  <li><strong>Arrange via API.</strong> Create the data you need directly. It's fast and doesn't depend on unrelated UI.</li>
  <li><strong>Act via UI.</strong> Exercise the feature the way a user would.</li>
  <li><strong>Assert in both.</strong> Check what the user sees, <em>and</em> check the backend state through the API.</li>
</ol>
<pre data-lang="python"># arrange
page.request.post("/api/login", data=CREDENTIALS)
order = page.request.post("/api/orders", data={"items": [{"productId": 2}]}).json()

# act
page.goto("/orders.html")
row = page.get_by_role("row").filter(has_text=order["id"])
row.get_by_role("button", name="Cancel").click()

# assert: UI…
expect(row).to_contain_text("Cancelled")
# …and the source of truth
fresh = page.request.get(f"/api/orders/{order['id']}").json()
assert fresh["status"] == "cancelled"</pre>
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
      'Use <code>page.request</code>, not a separate request context, so the browser shares the login cookie.',
    ],
    starter: BASE + R`def test_cancelling_in_the_ui_cancels_on_the_server(page: Page):
    # Arrange (API)

    # Act (UI)

    # Assert (UI + API)
    ...
`,
    solution: BASE + R`def test_cancelling_in_the_ui_cancels_on_the_server(page: Page):
    # Arrange (API)
    page.request.post("/api/login", data=${LOGIN})
    created = page.request.post("/api/orders", data={"items": [{"productId": 1, "quantity": 1}]})
    assert created.status == 201
    order = created.json()

    # Act (UI)
    page.goto("/orders.html")
    row = page.get_by_role("row").filter(has_text=order["id"])
    expect(row).to_contain_text("Processing")
    expect(row).to_contain_text("$89.00")
    row.get_by_role("button", name="Cancel").click()

    # Assert (UI + API)
    expect(row).to_contain_text("Cancelled")
    fresh = page.request.get(f"/api/orders/{order['id']}")
    assert fresh.json()["status"] == "cancelled"
`,
    checks: {
      mustUse: [
        { pattern: 'page\\.request\\.post\\(', label: 'Seeds data with page.request' },
        { pattern: 'page\\.goto\\(', label: 'Exercises the UI' },
        { pattern: 'request\\.get\\(', label: 'Verifies the backend through the API' },
      ],
    },
  },

  // ───────────────────────────── Capstone ─────────────────────────────
  capstone: {
    content: R`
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
    starter: BASE + R`def test_customer_can_complete_a_purchase(page: Page):
    page.goto("/shop.html")

`,
    solution: BASE + R`def test_customer_can_complete_a_purchase(page: Page):
    page.goto("/shop.html")

    products = page.get_by_role("list", name="Products").get_by_role("listitem")
    for name in ["Mechanical Keyboard", "Wireless Mouse"]:
        products.filter(has_text=name).get_by_role("button", name="Add to cart").click()
    expect(page.get_by_test_id("cart-count")).to_have_text("2")
    expect(page.get_by_test_id("cart-total")).to_have_text("Total: $118.00")

    page.get_by_role("link", name="Checkout").click()
    page.get_by_label("Full name").fill("Ada Lovelace")
    page.get_by_label("Email").fill("ada@pixel.dev")
    page.get_by_label("Shipping").select_option("express")
    expect(page.get_by_test_id("order-total")).to_have_text("Total: $133.00")

    page.get_by_label("I agree to the terms").check()
    page.get_by_role("button", name="Place order").click()

    expect(page.get_by_role("heading", name="Order confirmed")).to_be_visible()
    expect(page.get_by_test_id("charged")).to_have_text("Total charged: $133.00")
`,
    checks: {},
  },

  // ───────────────────────────── Free practice ─────────────────────────────
  playground: {
    content: R`
<p>A free-form editor with no grading. Write any tests you like against the Pixel Market site. Every function whose name starts with <code>test_</code> runs.</p>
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
<p>Ideas: test the shop search box, delete a todo, test the "Completed" filter (watch the substring trap!), try cancelling a shipped order (expect a <code>409</code>), build a fixture that seeds orders, or try <code>page.screenshot(path="shot.png")</code>.</p>`,
    task: [],
    hints: [],
    starter: BASE + R`def test_my_experiment(page: Page):
    page.goto("/shop.html")
    page.get_by_placeholder("Search products").fill("cable")
    expect(page.get_by_test_id("result-count")).to_have_text("Showing 1 product")
`,
    solution: null,
    checks: {},
  },
};
