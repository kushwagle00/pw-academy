// C# versions of every lesson: NUnit + Microsoft.Playwright.NUnit.
// Same ids, pages and hidden bugs as the TypeScript lessons; only the text, code and checks differ.
import { API_REFERENCE } from './lessons-qa.js';

// String.raw keeps backslashes as written, so verbatim strings like @"shop\.html" read naturally.
const R = String.raw;
const USINGS = 'using System.Text.RegularExpressions;\nusing Microsoft.Playwright;\nusing Microsoft.Playwright.NUnit;\nusing NUnit.Framework;\n\n';
const USINGS_JSON = 'using System.Text.Json;\n' + USINGS;
const BASE_URL = 'TestContext.Parameters["BaseUrl"]';
const OPTIONS = `    public override BrowserNewContextOptions ContextOptions() => new() { BaseURL = ${BASE_URL} };\n`;
const LOGIN = 'new() { DataObject = new { email = "ada@pixel.dev", password = "pixel123" } }';

/** A PageTest class with the base-URL option. `body` is indented by four spaces. */
const pageClass = (name, body) => `[TestFixture]\npublic class ${name} : PageTest\n{\n${OPTIONS}\n${body}}\n`;

/** A browser-less API test class with a fresh API client per test. */
const apiClass = (name, body, setUp = API_SETUP) => `[TestFixture]\npublic class ${name} : PlaywrightTest\n{\n    private IAPIRequestContext Api;\n\n${setUp}\n${body}}\n`;
const API_SETUP = R`    [SetUp]
    public async Task CreateApiClient()
    {
        Api = await Playwright.APIRequest.NewContextAsync(new() { BaseURL = TestContext.Parameters["BaseUrl"] });
    }

    [TearDown]
    public async Task DisposeApiClient() => await Api.DisposeAsync();
`;

const ADD_TODOS = (todos) => R`        var newTodo = Page.GetByPlaceholder("What needs to be done?");
        foreach (var todo in new[] { ${todos.map((t) => `"${t}"`).join(', ')} })
        {
            await newTodo.FillAsync(todo);
            await newTodo.PressAsync("Enter");
        }
`;

const TODO_PAGE = R`public class TodoPage
{
    private readonly IPage page;

    public TodoPage(IPage page)
    {
        this.page = page;
        Input = page.GetByPlaceholder("What needs to be done?");
        Items = page.GetByRole(AriaRole.Listitem);
    }

    public ILocator Input { get; }
    public ILocator Items { get; }

    public async Task AddTodoAsync(string text)
    {
        await Input.FillAsync(text);
        await Input.PressAsync("Enter");
    }

    public async Task DeleteTodoAsync(string text)
    {
        await page.GetByRole(AriaRole.Button, new() { Name = "Delete " + text }).ClickAsync();
    }
}
`;

export const csharpLessons = {
  // ───────────────────────────── Getting started ─────────────────────────────
  'first-test': {
    content: R`
<p>Playwright for .NET plugs into <strong>NUnit</strong>. A test is an <code>async Task</code> method marked <code>[Test]</code>, inside a class that inherits from <code>PageTest</code>. That base class gives every test a <code>Page</code>: a brand-new browser tab, isolated from every other test.</p>
<pre data-lang="csharp">using Microsoft.Playwright;
using Microsoft.Playwright.NUnit;
using NUnit.Framework;

[TestFixture]
public class LoginTests : PageTest
{
    public override BrowserNewContextOptions ContextOptions() =&gt; new() { BaseURL = TestContext.Parameters["BaseUrl"] };

    [Test]
    public async Task SignInPageHasTheRightTitle()
    {
        await Page.GotoAsync("/login.html");
        await Expect(Page).ToHaveTitleAsync("Sign in · Pixel Market");
    }
}</pre>
<ul>
  <li><code>ContextOptions()</code> configures the browser context for each test. Here it sets <code>BaseURL</code>, read from the test run's parameters, so relative URLs like <code>"/login.html"</code> point at the <strong>Pixel Market</strong> practice site. Every lesson keeps this line.</li>
  <li>Almost every Playwright call returns a <code>Task</code>, so <strong>always <code>await</code></strong>. A missing <code>await</code> is the #1 beginner bug.</li>
  <li><code>Expect(Page).ToHaveTitleAsync()</code> is a <em>web-first assertion</em>: it keeps retrying until the title matches or the timeout runs out.</li>
</ul>
<p>Click the <strong>Page</strong> tab under the editor at any time to look at the page you're testing.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Assert that the page title is exactly <code>"Pixel Market"</code>',
    ],
    hints: [
      'You need two lines: one <code>await Page.GotoAsync(...)</code> and one <code>await Expect(Page).ToHaveTitleAsync(...)</code>.',
    ],
    starter: USINGS + pageClass('WelcomeTests', R`    [Test]
    public async Task WelcomePageHasTheRightTitle()
    {
        // 1. Go to /welcome.html
        // 2. Assert the page title is "Pixel Market"
    }
`),
    solution: USINGS + pageClass('WelcomeTests', R`    [Test]
    public async Task WelcomePageHasTheRightTitle()
    {
        await Page.GotoAsync("/welcome.html");
        await Expect(Page).ToHaveTitleAsync("Pixel Market");
    }
`),
    checks: {
      mustUse: [
        { pattern: 'Page\\.GotoAsync\\(', label: 'Navigates with Page.GotoAsync()' },
        { pattern: 'ToHaveTitleAsync\\(', label: 'Asserts with ToHaveTitleAsync()' },
      ],
    },
  },

  'get-by-role': {
    content: R`
<p>A <strong>locator</strong> describes how to find an element. Locators are <em>lazy</em>: nothing is looked up until you act on it or assert on it, and it is looked up again every time.</p>
<p>The recommended locator is <code>GetByRole()</code>. It finds elements the way a user or screen reader sees them: by their accessible role (an <code>AriaRole</code> value) and name.</p>
<pre data-lang="csharp">// On /login.html
var signIn = Page.GetByRole(AriaRole.Button, new() { Name = "Sign in" });
await Expect(signIn).ToBeVisibleAsync();

await Expect(Page.GetByRole(AriaRole.Heading, new() { Name = "Sign in" })).ToBeVisibleAsync();</pre>
<table>
  <tr><th>Role</th><th>Typical HTML</th></tr>
  <tr><td><code>AriaRole.Heading</code></td><td><code>&lt;h1&gt;</code>…<code>&lt;h6&gt;</code></td></tr>
  <tr><td><code>AriaRole.Link</code></td><td><code>&lt;a href&gt;</code></td></tr>
  <tr><td><code>AriaRole.Button</code></td><td><code>&lt;button&gt;</code>, <code>&lt;input type=submit&gt;</code></td></tr>
  <tr><td><code>AriaRole.Textbox</code></td><td><code>&lt;input&gt;</code>, <code>&lt;textarea&gt;</code></td></tr>
  <tr><td><code>AriaRole.Checkbox</code></td><td><code>&lt;input type=checkbox&gt;</code></td></tr>
  <tr><td><code>AriaRole.List</code> / <code>AriaRole.Listitem</code></td><td><code>&lt;ul&gt;</code> / <code>&lt;li&gt;</code></td></tr>
</table>
<p>By default <code>Name</code> is a case-insensitive <em>substring</em> match. Add <code>Exact = true</code> for a full match. Locators are also <strong>strict</strong>: if an action matches more than one element, Playwright throws instead of guessing.</p>
<p><strong>Tip:</strong> not sure what role or name something has? Click <strong>Pick</strong> above the page preview, then click the element. The Inspector shows its role, accessible name and a suggested locator. You can also type a locator there to see what it matches.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Assert the heading <code>"Welcome to Pixel Market"</code> is visible',
      'Assert the link <code>"Start shopping"</code> is visible',
    ],
    hints: [
      'Use <code>Page.GetByRole(AriaRole.Heading, new() { Name = "Welcome to Pixel Market" })</code>.',
      'Links have the role <code>AriaRole.Link</code>.',
    ],
    starter: USINGS + pageClass('WelcomeTests', R`    [Test]
    public async Task WelcomePageShowsTheHero()
    {
        await Page.GotoAsync("/welcome.html");

        // Assert the main heading and the "Start shopping" link are visible
    }
`),
    solution: USINGS + pageClass('WelcomeTests', R`    [Test]
    public async Task WelcomePageShowsTheHero()
    {
        await Page.GotoAsync("/welcome.html");

        await Expect(Page.GetByRole(AriaRole.Heading, new() { Name = "Welcome to Pixel Market" })).ToBeVisibleAsync();
        await Expect(Page.GetByRole(AriaRole.Link, new() { Name = "Start shopping" })).ToBeVisibleAsync();
    }
`),
    checks: {
      mustUse: [
        { pattern: 'GetByRole\\(', label: 'Uses Page.GetByRole()' },
        { pattern: 'ToBeVisibleAsync\\(', label: 'Asserts with ToBeVisibleAsync()' },
      ],
    },
  },

  'text-assertions': {
    content: R`
<p>When an element has no useful role, find it by the text it shows with <code>GetByText()</code>. Like role names, it matches a case-insensitive substring unless you pass <code>new() { Exact = true }</code>.</p>
<pre data-lang="csharp">var hint = Page.GetByText("Demo account");                            // matches part of the text
await Expect(hint).ToContainTextAsync("pixel123");                      // substring check
await Expect(hint).ToHaveTextAsync(new Regex(@"password pixel\d+"));    // regex check</pre>
<table>
  <tr><th>Assertion</th><th>Passes when the element's text…</th></tr>
  <tr><td><code>ToHaveTextAsync("…")</code></td><td>is exactly this, ignoring surrounding whitespace</td></tr>
  <tr><td><code>ToHaveTextAsync(new Regex(…))</code></td><td>matches the regex</td></tr>
  <tr><td><code>ToContainTextAsync("…")</code></td><td>contains this substring</td></tr>
</table>
<p>As a last resort you can also use CSS with <code>Page.Locator("footer")</code>. CSS is tied to implementation details, so prefer role, label and text locators.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Locate the tagline with <code>GetByText("Hand-picked gadgets")</code>',
      'Assert its full text is exactly <code>"Hand-picked gadgets for curious people."</code>',
    ],
    hints: [
      '<code>ToHaveTextAsync</code> compares the whole text, so a partial locator plus a full assertion catches more bugs.',
    ],
    starter: USINGS + pageClass('WelcomeTests', R`    [Test]
    public async Task TaglineIsCorrect()
    {
        await Page.GotoAsync("/welcome.html");

        // Find the tagline by text, then assert its exact text
    }
`),
    solution: USINGS + pageClass('WelcomeTests', R`    [Test]
    public async Task TaglineIsCorrect()
    {
        await Page.GotoAsync("/welcome.html");

        var tagline = Page.GetByText("Hand-picked gadgets");
        await Expect(tagline).ToHaveTextAsync("Hand-picked gadgets for curious people.");
    }
`),
    checks: {
      mustUse: [
        { pattern: 'GetByText\\(', label: 'Uses Page.GetByText()' },
        { pattern: 'ToHaveTextAsync\\(', label: 'Asserts with ToHaveTextAsync()' },
      ],
    },
  },

  'click-navigate': {
    content: R`
<p>Actions like <code>ClickAsync()</code> <strong>auto-wait</strong>. Before clicking, Playwright waits until the element is attached, visible, stable (not animating), enabled, and not covered by another element. You almost never need manual waits.</p>
<pre data-lang="csharp">await Page.GetByRole(AriaRole.Link, new() { Name = "Sign in" }).ClickAsync();

await Expect(Page).ToHaveURLAsync(new Regex(@"/login\.html$"));   // regex: just check the path
await Expect(Page).ToHaveURLAsync("/login.html");                 // or the full URL, relative to BaseURL</pre>
<p>Other common actions: <code>DblClickAsync()</code>, <code>HoverAsync()</code>, <code>FocusAsync()</code>, and <code>ClickAsync(new() { Button = MouseButton.Right })</code>.</p>`,
    task: [
      'Open <code>/welcome.html</code>',
      'Click the <code>"Start shopping"</code> link',
      'Assert the URL ends in <code>/shop.html</code>',
      'Assert the heading <code>"Shop"</code> is visible',
    ],
    hints: [
      'A regex like <code>new Regex(@"shop\\.html")</code> works well with <code>ToHaveURLAsync</code>.',
    ],
    starter: USINGS + pageClass('WelcomeTests', R`    [Test]
    public async Task StartShoppingGoesToTheShop()
    {
        await Page.GotoAsync("/welcome.html");

        // Click "Start shopping", then check where you landed
    }
`),
    solution: USINGS + pageClass('WelcomeTests', R`    [Test]
    public async Task StartShoppingGoesToTheShop()
    {
        await Page.GotoAsync("/welcome.html");

        await Page.GetByRole(AriaRole.Link, new() { Name = "Start shopping" }).ClickAsync();

        await Expect(Page).ToHaveURLAsync(new Regex(@"shop\.html"));
        await Expect(Page.GetByRole(AriaRole.Heading, new() { Name = "Shop" })).ToBeVisibleAsync();
    }
`),
    checks: {
      mustUse: [
        { pattern: 'ClickAsync\\(', label: 'Performs a ClickAsync()' },
        { pattern: 'ToHaveURLAsync\\(', label: 'Asserts with ToHaveURLAsync()' },
      ],
    },
  },

  // ───────────────────────────── Forms & input ─────────────────────────────
  'fill-forms': {
    content: R`
<p>Form fields are easiest to find by their <strong>label</strong>: that's how a user identifies them.</p>
<pre data-lang="csharp">await Page.GetByLabel("Email").FillAsync("grace@pixel.dev");
await Page.GetByPlaceholder("Search products").FillAsync("cable");
await Page.GetByRole(AriaRole.Textbox, new() { Name = "Email" }).ClearAsync();

await Page.GetByLabel("Password").PressAsync("Enter");   // press a key in a field</pre>
<ul>
  <li><code>FillAsync()</code> clears the field, then sets the whole value in one go. It is fast and reliable.</li>
  <li><code>PressSequentiallyAsync("abc")</code> types one key at a time. Use it only when the page reacts to each keystroke.</li>
  <li><code>GetByLabel</code> works with <code>&lt;label for&gt;</code>, wrapping labels, and <code>aria-label</code>.</li>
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
    starter: USINGS + pageClass('LoginTests', R`    [Test]
    public async Task UserCanSignIn()
    {
        await Page.GotoAsync("/login.html");

        // Fill the form, submit it, check the greeting
    }
`),
    solution: USINGS + pageClass('LoginTests', R`    [Test]
    public async Task UserCanSignIn()
    {
        await Page.GotoAsync("/login.html");

        await Page.GetByLabel("Email").FillAsync("ada@pixel.dev");
        await Page.GetByLabel("Password").FillAsync("pixel123");
        await Page.GetByRole(AriaRole.Button, new() { Name = "Sign in" }).ClickAsync();

        await Expect(Page.GetByRole(AriaRole.Heading, new() { Name = "Hello, Ada" })).ToBeVisibleAsync();
    }
`),
    checks: {
      mustUse: [
        { pattern: 'GetByLabel\\(', label: 'Uses Page.GetByLabel()' },
        { pattern: 'FillAsync\\(', label: 'Types with FillAsync()' },
      ],
    },
  },

  'error-states': {
    content: R`
<p>Good test suites check the <strong>unhappy paths</strong> too. Error messages often use <code>role="alert"</code>, which makes them easy to target.</p>
<pre data-lang="csharp">await Expect(Page.GetByRole(AriaRole.Alert)).ToHaveTextAsync("Email is required");

// .Not flips any assertion
await Expect(Page).Not.ToHaveURLAsync(new Regex("dashboard"));
await Expect(Page.GetByRole(AriaRole.Alert)).Not.ToBeVisibleAsync();   // same as ToBeHiddenAsync()</pre>
<p>Hidden elements (<code>hidden</code>, <code>display: none</code>, <code>aria-hidden</code>) are ignored by <code>GetByRole</code>, so the alert can only be found once it is shown.</p>`,
    task: [
      'Open <code>/login.html</code>',
      'Sign in as <code>ada@pixel.dev</code> with the <em>wrong</em> password <code>hunter2</code>',
      'Assert the alert says <code>"Invalid email or password"</code>',
      'Assert you are still on <code>/login.html</code>',
      '<em>Bonus:</em> add a second test: submitting with an empty email shows <code>"Email is required"</code>',
    ],
    hints: [
      '<code>Page.GetByRole(AriaRole.Alert)</code> finds the error banner.',
    ],
    starter: USINGS + pageClass('LoginTests', R`    [Test]
    public async Task WrongPasswordShowsAnError()
    {
        await Page.GotoAsync("/login.html");

        // Try to sign in with a wrong password and check the error
    }
`),
    solution: USINGS + pageClass('LoginTests', R`    [Test]
    public async Task WrongPasswordShowsAnError()
    {
        await Page.GotoAsync("/login.html");

        await Page.GetByLabel("Email").FillAsync("ada@pixel.dev");
        await Page.GetByLabel("Password").FillAsync("hunter2");
        await Page.GetByRole(AriaRole.Button, new() { Name = "Sign in" }).ClickAsync();

        await Expect(Page.GetByRole(AriaRole.Alert)).ToHaveTextAsync("Invalid email or password");
        await Expect(Page).ToHaveURLAsync(new Regex(@"login\.html"));
    }

    [Test]
    public async Task EmptyEmailIsRejected()
    {
        await Page.GotoAsync("/login.html");
        await Page.GetByRole(AriaRole.Button, new() { Name = "Sign in" }).ClickAsync();
        await Expect(Page.GetByRole(AriaRole.Alert)).ToHaveTextAsync("Email is required");
    }
`),
    checks: {
      mustUse: [
        { pattern: 'GetByRole\\(\\s*AriaRole\\.Alert', label: 'Finds the error with GetByRole(AriaRole.Alert)' },
      ],
    },
  },

  'checkboxes-selects': {
    content: R`
<pre data-lang="csharp">var remember = Page.GetByLabel("Remember me");
await remember.CheckAsync();                 // or UncheckAsync(), or SetCheckedAsync(true)
await Expect(remember).ToBeCheckedAsync();

var sort = Page.GetByLabel("Sort by");
await sort.SelectOptionAsync("price-desc");                                          // by value…
await sort.SelectOptionAsync(new SelectOptionValue { Label = "Price: high to low" }); // …or by visible label
await Expect(sort).ToHaveValueAsync("price-desc");</pre>
<p><code>ToHaveTextAsync</code> also accepts an <strong>array</strong> when the locator matches several elements. It checks the count, the order and every text in one assertion:</p>
<pre data-lang="csharp">var names = Page.GetByRole(AriaRole.List, new() { Name = "Products" }).GetByRole(AriaRole.Heading);
await Expect(names).ToHaveTextAsync(new[] { "Mechanical Keyboard", "Wireless Mouse", "…" });</pre>`,
    task: [
      'Open <code>/shop.html</code>',
      'Tick <code>"In stock only"</code> and assert it is checked',
      'Sort by <code>"Price: low to high"</code>',
      'Assert the result count says <code>"Showing 4 products"</code> (test id <code>result-count</code>)',
      'Assert the product headings are, in order: <code>USB-C Cable</code>, <code>Wireless Mouse</code>, <code>Mechanical Keyboard</code>, <code>Noise-cancelling Headphones</code>',
    ],
    hints: [
      '<code>Page.GetByTestId("result-count")</code> finds <code>data-testid="result-count"</code>.',
      'Scope the headings to the products list: <code>Page.GetByRole(AriaRole.List, new() { Name = "Products" }).GetByRole(AriaRole.Heading)</code>.',
    ],
    starter: USINGS + pageClass('ShopTests', R`    [Test]
    public async Task FilterAndSortProducts()
    {
        await Page.GotoAsync("/shop.html");

    }
`),
    solution: USINGS + pageClass('ShopTests', R`    [Test]
    public async Task FilterAndSortProducts()
    {
        await Page.GotoAsync("/shop.html");

        var inStock = Page.GetByLabel("In stock only");
        await inStock.CheckAsync();
        await Expect(inStock).ToBeCheckedAsync();

        await Page.GetByLabel("Sort by").SelectOptionAsync(new SelectOptionValue { Label = "Price: low to high" });

        await Expect(Page.GetByTestId("result-count")).ToHaveTextAsync("Showing 4 products");
        await Expect(Page.GetByRole(AriaRole.List, new() { Name = "Products" }).GetByRole(AriaRole.Heading)).ToHaveTextAsync(new[]
        {
            "USB-C Cable",
            "Wireless Mouse",
            "Mechanical Keyboard",
            "Noise-cancelling Headphones",
        });
    }
`),
    checks: {
      mustUse: [
        { pattern: 'CheckAsync\\(', label: 'Ticks a checkbox with CheckAsync()' },
        { pattern: 'SelectOptionAsync\\(', label: 'Picks an option with SelectOptionAsync()' },
      ],
    },
  },

  // ───────────────────────────── Working with many elements ─────────────────────────────
  'lists-count': {
    content: R`
<p>A locator can match many elements. Acting on it would break strictness, but you can still <em>assert</em> on the whole set:</p>
<pre data-lang="csharp">var items = Page.GetByRole(AriaRole.Listitem);
await Expect(items).ToHaveCountAsync(2);
await Expect(items).ToHaveTextAsync(new[] { "Buy milk", "Walk the dog" });</pre>
<p>Tests are plain C#, so loops are fine:</p>
<pre data-lang="csharp">var newTodo = Page.GetByPlaceholder("What needs to be done?");
foreach (var todo in new[] { "Buy milk", "Walk the dog" })
{
    await newTodo.FillAsync(todo);
    await newTodo.PressAsync("Enter");
}</pre>`,
    task: [
      'Open <code>/todo.html</code>',
      'Add three todos by pressing <kbd>Enter</kbd>: <code>Buy milk</code>, <code>Walk the dog</code>, <code>Write tests</code>',
      'Assert there are exactly 3 list items',
      'Assert the counter (test id <code>todo-count</code>) says <code>"3 items left"</code>',
    ],
    hints: [
      'Use <code>PressAsync("Enter")</code> on the input after filling it.',
    ],
    starter: USINGS + pageClass('TodoTests', R`    [Test]
    public async Task CanAddSeveralTodos()
    {
        await Page.GotoAsync("/todo.html");

    }
`),
    solution: USINGS + pageClass('TodoTests', R`    [Test]
    public async Task CanAddSeveralTodos()
    {
        await Page.GotoAsync("/todo.html");

` + ADD_TODOS(['Buy milk', 'Walk the dog', 'Write tests']) + R`
        await Expect(Page.GetByRole(AriaRole.Listitem)).ToHaveCountAsync(3);
        await Expect(Page.GetByTestId("todo-count")).ToHaveTextAsync("3 items left");
    }
`),
    checks: {
      mustUse: [
        { pattern: 'ToHaveCountAsync\\(', label: 'Asserts with ToHaveCountAsync()' },
        { pattern: 'PressAsync\\(', label: 'Presses a key with PressAsync()' },
      ],
    },
  },

  'filter-locators': {
    content: R`
<p>Real pages repeat the same button many times, like an <em>"Add to cart"</em> on every product. Narrow things down by <strong>chaining</strong> and <strong>filtering</strong>:</p>
<pre data-lang="csharp">// chain: search inside another locator
var cart = Page.GetByRole(AriaRole.List, new() { Name = "Cart items" });
await Expect(cart.GetByRole(AriaRole.Listitem)).ToHaveCountAsync(0);

// filter: keep only the items that contain some text…
var mouse = Page.GetByRole(AriaRole.Listitem).Filter(new() { HasText = "Wireless Mouse" });
await mouse.GetByRole(AriaRole.Button, new() { Name = "Add to cart" }).ClickAsync();

// …or that contain another locator
Page.GetByRole(AriaRole.Listitem).Filter(new() { Has = Page.GetByRole(AriaRole.Heading, new() { Name = "USB-C Cable" }) });
Page.GetByRole(AriaRole.Listitem).Filter(new() { HasNotText = "Sold out" });</pre>`,
    task: [
      'Open <code>/shop.html</code>',
      'Add <strong>Noise-cancelling Headphones</strong> to the cart, using <code>Filter()</code> to pick the right product',
      'Assert the cart count (test id <code>cart-count</code>) is <code>"1"</code>',
      'Assert the <code>"Cart items"</code> list contains <code>"Noise-cancelling Headphones"</code>',
      'Assert the cart total (test id <code>cart-total</code>) is <code>"Total: $199.00"</code>',
    ],
    hints: [
      'There are six "Add to cart" buttons, so clicking <code>GetByRole(AriaRole.Button, new() { Name = "Add to cart" })</code> on its own fails strict mode.',
      '<code>ToContainTextAsync</code> is handy because cart rows also show the price.',
    ],
    starter: USINGS + pageClass('ShopTests', R`    [Test]
    public async Task AddHeadphonesToTheCart()
    {
        await Page.GotoAsync("/shop.html");

    }
`),
    solution: USINGS + pageClass('ShopTests', R`    [Test]
    public async Task AddHeadphonesToTheCart()
    {
        await Page.GotoAsync("/shop.html");

        var product = Page.GetByRole(AriaRole.Listitem).Filter(new() { HasText = "Noise-cancelling Headphones" });
        await product.GetByRole(AriaRole.Button, new() { Name = "Add to cart" }).ClickAsync();

        await Expect(Page.GetByTestId("cart-count")).ToHaveTextAsync("1");
        await Expect(Page.GetByRole(AriaRole.List, new() { Name = "Cart items" })).ToContainTextAsync("Noise-cancelling Headphones");
        await Expect(Page.GetByTestId("cart-total")).ToHaveTextAsync("Total: $199.00");
    }
`),
    checks: {
      mustUse: [{ pattern: '\\.Filter\\(', label: 'Narrows a locator with Filter()' }],
    },
  },

  'nth-first-last': {
    title: 'First, Last & Nth()',
    content: R`
<p>When order is what matters, pick by position. <code>First</code> and <code>Last</code> are <strong>properties</strong>, while <code>Nth()</code> is a method:</p>
<pre data-lang="csharp">var items = Page.GetByRole(AriaRole.Listitem);
await Expect(items.First).ToHaveTextAsync("Buy milk");
await Expect(items.Last).ToHaveTextAsync("Write tests");
await items.Nth(1).GetByRole(AriaRole.Checkbox).CheckAsync();   // Nth is zero-based
await Expect(items.Nth(1)).ToHaveClassAsync(new Regex("completed"));</pre>
<p>Use positions sparingly: they break when the order changes. Text or role is usually better.</p>
<p><strong>Substring trap:</strong> on this page <code>GetByRole(AriaRole.Button, new() { Name = "Completed" })</code> matches both <em>"Completed"</em> and <em>"Clear completed"</em>, so strict mode throws. Fix it with <code>new() { Name = "Completed", Exact = true }</code>.</p>`,
    task: [
      'Open <code>/todo.html</code> and add <code>Buy milk</code>, <code>Walk the dog</code>, <code>Write tests</code>',
      'Complete the <strong>second</strong> todo using <code>Nth(1)</code> and assert it has the class <code>completed</code>',
      'Assert the counter says <code>"2 items left"</code>',
      'Click the <code>"Active"</code> filter',
      'Assert the <code>First</code> item is <code>Buy milk</code> and the <code>Last</code> is <code>Write tests</code>',
    ],
    hints: [
      'Each todo has a checkbox inside it: <code>items.Nth(1).GetByRole(AriaRole.Checkbox)</code>.',
    ],
    starter: USINGS + pageClass('TodoTests', R`    [Test]
    public async Task CompleteTheSecondTodo()
    {
        await Page.GotoAsync("/todo.html");

` + ADD_TODOS(['Buy milk', 'Walk the dog', 'Write tests']) + R`
        var items = Page.GetByRole(AriaRole.Listitem);
        // your code here
    }
`),
    solution: USINGS + pageClass('TodoTests', R`    [Test]
    public async Task CompleteTheSecondTodo()
    {
        await Page.GotoAsync("/todo.html");

` + ADD_TODOS(['Buy milk', 'Walk the dog', 'Write tests']) + R`
        var items = Page.GetByRole(AriaRole.Listitem);
        await items.Nth(1).GetByRole(AriaRole.Checkbox).CheckAsync();
        await Expect(items.Nth(1)).ToHaveClassAsync(new Regex("completed"));
        await Expect(Page.GetByTestId("todo-count")).ToHaveTextAsync("2 items left");

        await Page.GetByRole(AriaRole.Button, new() { Name = "Active" }).ClickAsync();
        await Expect(items.First).ToHaveTextAsync("Buy milk");
        await Expect(items.Last).ToHaveTextAsync("Write tests");
    }
`),
    checks: {
      mustUse: [
        { pattern: '\\.Nth\\(', label: 'Picks by index with Nth()' },
        { pattern: '\\.(First|Last)\\b', label: 'Uses First or Last' },
      ],
    },
  },

  // ───────────────────────────── Waiting & events ─────────────────────────────
  'auto-waiting': {
    content: R`
<p>Web-first assertions such as <code>ToBeVisibleAsync</code> and <code>ToHaveTextAsync</code> <strong>retry automatically</strong> until they pass or time out (5 seconds by default). So you can assert on something that hasn't happened <em>yet</em>:</p>
<pre data-lang="csharp">await Page.GetByRole(AriaRole.Button, new() { Name = "Save" }).ClickAsync();
await Expect(Page.GetByText("Saved!")).ToBeVisibleAsync();             // waits for it
await Expect(Page.GetByTestId("spinner")).ToBeHiddenAsync();           // waits for it to go away
await Expect(Page.GetByText("Done")).ToBeVisibleAsync(new() { Timeout = 10_000 }); // custom timeout</pre>
<p><strong>Never use <code>Page.WaitForTimeoutAsync()</code>, <code>Task.Delay()</code> or <code>Thread.Sleep()</code></strong> to wait for the app. A fixed sleep is either too short, which makes the test flaky, or too long, which makes it slow. Assert on the state you expect and let Playwright wait.</p>`,
    task: [
      'Open <code>/report.html</code> and click <code>"Generate report"</code>',
      'Assert the spinner (test id <code>spinner</code>) is visible',
      'Assert the status message (<code>AriaRole.Status</code>) becomes <code>"Report ready: 42 rows"</code>',
      'Assert the spinner is hidden again',
      'Do <strong>not</strong> use fixed sleeps',
    ],
    hints: [
      'The report takes about 1.5 seconds. A plain <code>ToHaveTextAsync</code> waits long enough.',
    ],
    starter: USINGS + pageClass('ReportTests', R`    [Test]
    public async Task GeneratesAReport()
    {
        await Page.GotoAsync("/report.html");

    }
`),
    solution: USINGS + pageClass('ReportTests', R`    [Test]
    public async Task GeneratesAReport()
    {
        await Page.GotoAsync("/report.html");

        await Page.GetByRole(AriaRole.Button, new() { Name = "Generate report" }).ClickAsync();
        await Expect(Page.GetByTestId("spinner")).ToBeVisibleAsync();
        await Expect(Page.GetByRole(AriaRole.Status)).ToHaveTextAsync("Report ready: 42 rows");
        await Expect(Page.GetByTestId("spinner")).ToBeHiddenAsync();
    }
`),
    checks: {
      mustUse: [{ pattern: 'ToBeHiddenAsync\\(|Not\\.ToBeVisibleAsync\\(', label: 'Waits for the spinner to disappear' }],
      mustNotUse: [{ pattern: 'WaitForTimeoutAsync\\(|Thread\\.Sleep\\(|Task\\.Delay\\(', label: 'No fixed sleeps (WaitForTimeoutAsync / Task.Delay / Thread.Sleep)' }],
    },
  },

  dialogs: {
    content: R`
<p><code>alert()</code>, <code>confirm()</code> and <code>prompt()</code> open native dialogs. <strong>Playwright dismisses them automatically</strong>, so a <code>confirm()</code> returns <code>false</code> unless you handle it.</p>
<p>Subscribe to the <code>Dialog</code> event <em>before</em> you trigger it:</p>
<pre data-lang="csharp">string message = null;
Page.Dialog += async (_, dialog) =&gt;
{
    message = dialog.Message;
    await dialog.AcceptAsync();          // or dialog.DismissAsync()
};
await Page.GetByRole(AriaRole.Button, new() { Name = "Delete account" }).ClickAsync();

Assert.That(message, Is.EqualTo("Are you sure?"));</pre>
<ul>
  <li>Make your assertions about the dialog <em>after</em> the action, in the test itself: an exception thrown inside an event handler doesn't fail the test.</li>
  <li><code>+=</code> keeps handling every dialog until you unsubscribe with <code>-=</code> (which needs a named handler method instead of a lambda).</li>
  <li>Other useful events: <code>Page.Console</code>, <code>Page.Request</code>, <code>Page.Response</code>, <code>Page.Popup</code>.</li>
</ul>`,
    task: [
      'Open <code>/todo.html</code> and add <code>Buy milk</code> and <code>Walk the dog</code>',
      'Complete <code>Buy milk</code> (its checkbox is labelled <code>"Toggle Buy milk"</code>)',
      'Click <code>"Clear completed"</code> and <strong>accept</strong> the confirm dialog',
      'Assert the only remaining item is <code>Walk the dog</code>',
    ],
    hints: [
      'Without a dialog handler the confirm is dismissed and nothing is cleared. Try it and see!',
      '<code>await Page.GetByLabel("Toggle Buy milk").CheckAsync();</code>',
    ],
    starter: USINGS + pageClass('TodoTests', R`    [Test]
    public async Task ClearCompletedTodos()
    {
        await Page.GotoAsync("/todo.html");

` + ADD_TODOS(['Buy milk', 'Walk the dog']) + R`
        // complete "Buy milk", clear completed, handle the dialog, check the result
    }
`),
    solution: USINGS + pageClass('TodoTests', R`    [Test]
    public async Task ClearCompletedTodos()
    {
        await Page.GotoAsync("/todo.html");

` + ADD_TODOS(['Buy milk', 'Walk the dog']) + R`
        await Page.GetByLabel("Toggle Buy milk").CheckAsync();

        string message = null;
        Page.Dialog += async (_, dialog) =>
        {
            message = dialog.Message;
            await dialog.AcceptAsync();
        };
        await Page.GetByRole(AriaRole.Button, new() { Name = "Clear completed" }).ClickAsync();

        await Expect(Page.GetByRole(AriaRole.Listitem)).ToHaveTextAsync(new[] { "Walk the dog" });
        Assert.That(message, Is.EqualTo("Remove all completed todos?"));
    }
`),
    checks: {
      mustUse: [{ pattern: '\\.Dialog\\s*\\+=', label: 'Handles the Dialog event' }],
    },
  },

  // ───────────────────────────── Organising tests ─────────────────────────────
  'hooks-describe': {
    title: 'Test classes & [SetUp]',
    content: R`
<p>NUnit groups related tests in a <strong>test class</strong> marked <code>[TestFixture]</code>. Shared setup goes in methods marked with <strong>attributes</strong>:</p>
<pre data-lang="csharp">[TestFixture]
public class LoginTests : PageTest
{
    [SetUp]
    public async Task OpenLoginPage()
    {
        await Page.GotoAsync("/login.html");
    }

    [Test]
    public async Task ShowsTheForm() { /* … */ }

    [Test]
    public async Task RejectsBadPasswords() { /* … */ }
}</pre>
<ul>
  <li><code>[SetUp]</code> / <code>[TearDown]</code> run around <em>every</em> test. <code>[OneTimeSetUp]</code> / <code>[OneTimeTearDown]</code> run once for the whole class.</li>
  <li><code>PageTest</code> has its own <code>[SetUp]</code> that creates the page. NUnit runs base-class setup first, so <code>Page</code> is ready in yours.</li>
  <li>Every test gets a <strong>fresh browser context</strong>: new cookies, new storage, new page. Tests never leak state into each other.</li>
  <li><code>dotnet test --filter "Name~Empty"</code> runs matching tests, <code>[Ignore("reason")]</code> skips one, and <code>[Explicit]</code> only runs it when asked for by name.</li>
</ul>`,
    task: [
      'Write a <code>[TestFixture]</code> class <code>TodoAppTests</code>',
      'Give it a <code>[SetUp]</code> method that opens <code>/todo.html</code>',
      'Test 1, <code>StartsEmpty</code>: there are 0 list items and the counter says <code>"0 items left"</code>',
      'Test 2, <code>AddsATodo</code>: add <code>Learn Playwright</code> and assert it is the only item',
    ],
    hints: [
      'Both tests get their own fresh page, so the todo from test 2 never shows up in test 1.',
    ],
    starter: USINGS + pageClass('TodoAppTests', R`    // Add a [SetUp] method that opens /todo.html, then two [Test] methods
`),
    solution: USINGS + pageClass('TodoAppTests', R`    [SetUp]
    public async Task OpenTodoPage()
    {
        await Page.GotoAsync("/todo.html");
    }

    [Test]
    public async Task StartsEmpty()
    {
        await Expect(Page.GetByRole(AriaRole.Listitem)).ToHaveCountAsync(0);
        await Expect(Page.GetByTestId("todo-count")).ToHaveTextAsync("0 items left");
    }

    [Test]
    public async Task AddsATodo()
    {
        var newTodo = Page.GetByPlaceholder("What needs to be done?");
        await newTodo.FillAsync("Learn Playwright");
        await newTodo.PressAsync("Enter");
        await Expect(Page.GetByRole(AriaRole.Listitem)).ToHaveTextAsync(new[] { "Learn Playwright" });
    }
`),
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: '\\[TestFixture\\]', label: 'Groups tests in a [TestFixture] class' },
        { pattern: '\\[SetUp\\]', label: 'Shares setup with a [SetUp] method' },
      ],
    },
  },

  'page-objects': {
    content: R`
<p>As a suite grows, wrap each page's locators and actions in a class. That's the <strong>Page Object Model</strong>. Tests then read like user stories, and when the page changes you fix one place.</p>
<pre data-lang="csharp">public class LoginPage
{
    private readonly IPage page;

    public LoginPage(IPage page)
    {
        this.page = page;
        Email = page.GetByLabel("Email");
        Password = page.GetByLabel("Password");
    }

    public ILocator Email { get; }
    public ILocator Password { get; }

    public async Task GotoAsync() =&gt; await page.GotoAsync("/login.html");

    public async Task SignInAsync(string email, string password)
    {
        await Email.FillAsync(email);
        await Password.FillAsync(password);
        await page.GetByRole(AriaRole.Button, new() { Name = "Sign in" }).ClickAsync();
    }
}

[Test]
public async Task SignInViaPageObject()
{
    var login = new LoginPage(Page);
    await login.GotoAsync();
    await login.SignInAsync("ada@pixel.dev", "pixel123");
    await Expect(Page.GetByRole(AriaRole.Heading, new() { Name = "Hello, Ada" })).ToBeVisibleAsync();
}</pre>
<p>In a real project the class lives in its own file, for example <code>Pages/LoginPage.cs</code>.</p>`,
    task: [
      'Write a <code>TodoPage</code> class whose constructor takes an <code>IPage</code>',
      'Give it a <code>GotoAsync()</code> method, an <code>AddTodoAsync(text)</code> method and an <code>Items</code> locator',
      'In a test: add <code>First</code> then <code>Second</code>, and assert <code>Items</code> has the text <code>{ "First", "Second" }</code> in that order',
    ],
    hints: [
      'Locators are lazy, so it is fine to create them in the constructor before the page has loaded.',
    ],
    starter: USINGS + R`public class TodoPage
{
    private readonly IPage page;

    public TodoPage(IPage page)
    {
        this.page = page;
        // create the Input and Items locators here
    }

    // add Input and Items properties, GotoAsync() and AddTodoAsync(text)
}

` + pageClass('TodoTests', R`    [Test]
    public async Task AddsTodosInOrder()
    {
        var todos = new TodoPage(Page);
        // use it!
    }
`),
    solution: USINGS + R`public class TodoPage
{
    private readonly IPage page;

    public TodoPage(IPage page)
    {
        this.page = page;
        Input = page.GetByPlaceholder("What needs to be done?");
        Items = page.GetByRole(AriaRole.Listitem);
    }

    public ILocator Input { get; }
    public ILocator Items { get; }

    public async Task GotoAsync() => await page.GotoAsync("/todo.html");

    public async Task AddTodoAsync(string text)
    {
        await Input.FillAsync(text);
        await Input.PressAsync("Enter");
    }
}

` + pageClass('TodoTests', R`    [Test]
    public async Task AddsTodosInOrder()
    {
        var todos = new TodoPage(Page);
        await todos.GotoAsync();
        await todos.AddTodoAsync("First");
        await todos.AddTodoAsync("Second");
        await Expect(todos.Items).ToHaveTextAsync(new[] { "First", "Second" });
    }
`),
    checks: {
      mustUse: [
        { pattern: 'ILocator\\s+Items\\b', label: 'Exposes an Items locator' },
        { pattern: 'AddTodoAsync\\s*\\(', label: 'Adds todos through the page object' },
      ],
    },
  },

  // ───────────────────────────── Fixtures & configuration ─────────────────────────────
  'custom-fixtures': {
    title: 'Shared setup with base classes',
    content: R`
<p>Other test runners call reusable setup "fixtures". In NUnit the idiom is a <strong>base test class</strong>: put the setup in its <code>[SetUp]</code> (and the cleanup in <code>[TearDown]</code>), then inherit from it in every test class that needs it.</p>
<pre data-lang="csharp">public abstract class ShopTest : PageTest
{
    protected ShopPage Shop;

    public override BrowserNewContextOptions ContextOptions() =&gt; new() { BaseURL = TestContext.Parameters["BaseUrl"] };

    [SetUp]
    public async Task OpenShop()
    {
        // ── setup: runs before every test in every subclass ──
        Shop = new ShopPage(Page);
        await Page.GotoAsync("/shop.html");
    }

    [TearDown]
    public async Task CleanUp()
    {
        // ── teardown: runs after each test, even if it failed ──
    }
}

[TestFixture]
public class SearchTests : ShopTest
{
    [Test]
    public async Task Search() { /* Shop is ready to go */ }
}</pre>
<ul>
  <li><strong>Layered.</strong> NUnit runs setups from the base class down: <code>PageTest</code> creates the page, then your base class prepares the page object, then the test runs.</li>
  <li><strong>Teardown always runs</strong>, so clean-up code in <code>[TearDown]</code> is safe from failed tests.</li>
  <li><strong>Reusable.</strong> In real projects the base class (and the page objects) live in their own files, and the BaseURL line is written once, here.</li>
  <li>Mark the base class <code>abstract</code> so NUnit doesn't try to run it as a test class of its own.</li>
</ul>`,
    task: [
      'Create an <code>abstract</code> base class <code>TodoTest : PageTest</code> whose <code>[SetUp]</code> creates a <code>TodoPage</code> and opens <code>/todo.html</code>',
      'In a <code>TodoTests : TodoTest</code> class, test 1: add <code>Buy milk</code> and <code>Walk the dog</code> and assert both items in order',
      'Test 2: add both, then delete <code>Walk the dog</code> and assert only <code>Buy milk</code> remains',
    ],
    hints: [
      'Inside <code>[SetUp]</code>: <code>Todos = new TodoPage(Page); await Page.GotoAsync("/todo.html");</code>',
      'Delete buttons are labelled <code>"Delete &lt;todo text&gt;"</code>, so the <code>TodoPage</code> class below already handles that.',
    ],
    starter: USINGS + TODO_PAGE + R`
public abstract class TodoTest : PageTest
{
    protected TodoPage Todos;

    public override BrowserNewContextOptions ContextOptions() => new() { BaseURL = TestContext.Parameters["BaseUrl"] };

    // add a [SetUp] method that creates Todos and opens /todo.html
}

[TestFixture]
public class TodoTests : TodoTest
{
    [Test]
    public async Task AddsTodos()
    {
    }
}
`,
    solution: USINGS + TODO_PAGE + R`
public abstract class TodoTest : PageTest
{
    protected TodoPage Todos;

    public override BrowserNewContextOptions ContextOptions() => new() { BaseURL = TestContext.Parameters["BaseUrl"] };

    [SetUp]
    public async Task OpenTodoPage()
    {
        Todos = new TodoPage(Page);
        await Page.GotoAsync("/todo.html");
    }
}

[TestFixture]
public class TodoTests : TodoTest
{
    [Test]
    public async Task AddsTodos()
    {
        await Todos.AddTodoAsync("Buy milk");
        await Todos.AddTodoAsync("Walk the dog");
        await Expect(Todos.Items).ToHaveTextAsync(new[] { "Buy milk", "Walk the dog" });
    }

    [Test]
    public async Task DeletesATodo()
    {
        await Todos.AddTodoAsync("Buy milk");
        await Todos.AddTodoAsync("Walk the dog");
        await Todos.DeleteTodoAsync("Walk the dog");
        await Expect(Todos.Items).ToHaveTextAsync(new[] { "Buy milk" });
    }
}
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'abstract\\s+class\\s+\\w+\\s*:\\s*PageTest', label: 'Defines an abstract base class on top of PageTest' },
        { pattern: '\\[SetUp\\]', label: 'Prepares the page object in [SetUp]' },
      ],
    },
  },

  'auth-fixture': {
    title: 'Log in via API in [SetUp]',
    content: R`
<p>Logging in through the UI at the start of every test is slow, and it makes every test depend on the login form. The professional pattern is to <strong>log in through the API</strong> and only test the login UI in its own tests.</p>
<p>The key is <code>Page.APIRequest</code>: an API client that <strong>shares cookies with the page's browser context</strong>. If the login response sets a session cookie, the page is now signed in:</p>
<pre data-lang="csharp">[SetUp]
public async Task SignIn()
{
    var res = await Page.APIRequest.PostAsync("/api/login", new()
    {
        DataObject = new { email = "admin@pixel.dev", password = "pixel123" },
    });
    Assert.That(res.Ok, Is.True);
}

[TearDown]
public async Task SignOut() =&gt; await Page.APIRequest.PostAsync("/api/logout");</pre>
<p><code>DataObject</code> is serialised to a JSON body. A client made with <code>Playwright.APIRequest.NewContextAsync()</code> is different: it has its <strong>own</strong> cookie jar, separate from any page. Use <code>Page.APIRequest</code> when the browser should share the session.</p>
<p>Tests that must <em>not</em> be signed in belong in a separate class without that setup. Several classes in one file is fine.</p>
<p><code>/orders.html</code> is protected. Without a session the server redirects to <code>/login.html</code>.</p>
${API_REFERENCE}`,
    task: [
      'In a <code>SignedInTests</code> class, add a <code>[SetUp]</code> that logs in as <code>ada@pixel.dev</code> via <code>Page.APIRequest.PostAsync("/api/login", …)</code>, and a <code>[TearDown]</code> that logs out',
      'Test 1: open <code>/orders.html</code>, assert the heading <code>"My orders"</code> and that test id <code>signed-in-as</code> reads <code>"Signed in as ada@pixel.dev"</code>',
      'Test 2, in an <code>AnonymousTests</code> class without that setup: opening <code>/orders.html</code> lands on <code>/login.html</code>',
    ],
    hints: [
      'The password for every account is <code>pixel123</code>.',
    ],
    starter: USINGS + pageClass('SignedInTests', R`    // [SetUp]: log in with Page.APIRequest.PostAsync(...)
    // [TearDown]: log out

    [Test]
    public async Task SignedInUsersSeeTheirOrdersPage()
    {
    }
`),
    solution: USINGS + pageClass('SignedInTests', R`    [SetUp]
    public async Task SignIn()
    {
        var res = await Page.APIRequest.PostAsync("/api/login", ${LOGIN});
        Assert.That(res.Ok, Is.True);
    }

    [TearDown]
    public async Task SignOut() => await Page.APIRequest.PostAsync("/api/logout");

    [Test]
    public async Task SignedInUsersSeeTheirOrdersPage()
    {
        await Page.GotoAsync("/orders.html");
        await Expect(Page.GetByRole(AriaRole.Heading, new() { Name = "My orders" })).ToBeVisibleAsync();
        await Expect(Page.GetByTestId("signed-in-as")).ToHaveTextAsync("Signed in as ada@pixel.dev");
    }
`) + '\n' + pageClass('AnonymousTests', R`    [Test]
    public async Task AnonymousUsersAreSentToTheLoginPage()
    {
        await Page.GotoAsync("/orders.html");
        await Expect(Page).ToHaveURLAsync(new Regex(@"login\.html"));
    }
`),
    checks: {
      mustUse: [
        { pattern: '\\[SetUp\\]', label: 'Signs in from a [SetUp] method' },
        { pattern: 'Page\\.APIRequest\\.PostAsync\\(', label: 'Logs in with Page.APIRequest' },
        { pattern: '\\[TearDown\\]', label: 'Logs out in [TearDown]' },
      ],
    },
  },

  'storage-state': {
    content: R`
<p><strong>Storage state</strong> is a snapshot of a browser's <strong>cookies and localStorage</strong>, as JSON. Load it into a new context and the user is already signed in.</p>
<p>The standard setup is to log in <strong>once</strong>, then start every browser context from that state. Capture it in <code>[OneTimeSetUp]</code> and hand it to <code>ContextOptions()</code>:</p>
<pre data-lang="csharp">private static string storageState;

[OneTimeSetUp]
public async Task LogInOnce()
{
    // The Playwright property isn't ready yet in [OneTimeSetUp], so start a short-lived instance.
    using var playwright = await Microsoft.Playwright.Playwright.CreateAsync();
    var api = await playwright.APIRequest.NewContextAsync(new() { BaseURL = TestContext.Parameters["BaseUrl"] });
    await api.PostAsync("/api/login", new() { DataObject = new { email = "ada@pixel.dev", password = "pixel123" } });
    storageState = await api.StorageStateAsync();   // pass new() { Path = "auth.json" } to save a file instead
    await api.DisposeAsync();
}

public override BrowserNewContextOptions ContextOptions() =&gt; new()
{
    BaseURL = TestContext.Parameters["BaseUrl"],
    StorageState = storageState,          // or StorageStatePath = "auth.json"
};</pre>
<p>In bigger suites a <code>[SetUpFixture]</code> class does the login once for a whole namespace and saves the state to a file. Keep that file out of git: it contains real session tokens.</p>
<p>Now <em>every</em> test in the class starts signed in, without a single line of login code in the tests.</p>
${API_REFERENCE}`,
    task: [
      'In <code>[OneTimeSetUp]</code>, log in as <code>ada@pixel.dev</code> through a new request context and keep <code>StorageStateAsync()</code>',
      'Override <code>ContextOptions()</code> so contexts start from that <code>StorageState</code>',
      'Test 1: open <code>/orders.html</code>. Assert the heading <code>"My orders"</code> and the text <code>"You have no orders yet."</code>',
      'Test 2: assert <code>Context.CookiesAsync()</code> includes a cookie named <code>pm_session</code>',
    ],
    hints: [
      '<code>Assert.That(cookies.Select(c =&gt; c.Name), Does.Contain("pm_session"));</code>',
    ],
    starter: USINGS + R`[TestFixture]
public class SignedInOrdersTests : PageTest
{
    private static string storageState;

    // [OneTimeSetUp]: log in once and capture the storage state

    public override BrowserNewContextOptions ContextOptions() => new() { BaseURL = TestContext.Parameters["BaseUrl"] };

    [Test]
    public async Task OrdersPageWorksWithoutAUiLogin()
    {
    }
}
`,
    solution: USINGS + R`[TestFixture]
public class SignedInOrdersTests : PageTest
{
    private static string storageState;

    [OneTimeSetUp]
    public async Task LogInOnce()
    {
        using var playwright = await Microsoft.Playwright.Playwright.CreateAsync();
        var api = await playwright.APIRequest.NewContextAsync(new() { BaseURL = TestContext.Parameters["BaseUrl"] });
        await api.PostAsync("/api/login", ${LOGIN});
        storageState = await api.StorageStateAsync();
        await api.DisposeAsync();
    }

    public override BrowserNewContextOptions ContextOptions() => new()
    {
        BaseURL = TestContext.Parameters["BaseUrl"],
        StorageState = storageState,
    };

    [Test]
    public async Task OrdersPageWorksWithoutAUiLogin()
    {
        await Page.GotoAsync("/orders.html");
        await Expect(Page.GetByRole(AriaRole.Heading, new() { Name = "My orders" })).ToBeVisibleAsync();
        await Expect(Page.GetByText("You have no orders yet.")).ToBeVisibleAsync();
    }

    [Test]
    public async Task TheSessionCookieIsLoadedIntoTheContext()
    {
        var cookies = await Context.CookiesAsync();
        Assert.That(cookies.Select(c => c.Name), Does.Contain("pm_session"));
    }
}
`,
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'StorageState\\s*=', label: 'Starts contexts from a StorageState' },
        { pattern: 'StorageStateAsync\\(', label: 'Captures state with StorageStateAsync()' },
      ],
    },
  },

  'test-use-options': {
    title: 'Context options: devices & viewports',
    content: R`
<p><code>ContextOptions()</code> does more than set the base URL. Every browser context can be created with options like <code>ViewportSize</code>, <code>Locale</code>, <code>ColorScheme</code> and <code>TimezoneId</code>. Give each class the options its tests need:</p>
<pre data-lang="csharp">[TestFixture]
public class MobileTests : PageTest
{
    public override BrowserNewContextOptions ContextOptions() =&gt; new()
    {
        BaseURL = TestContext.Parameters["BaseUrl"],
        ViewportSize = new() { Width = 390, Height = 844 },
        IsMobile = true,
        HasTouch = true,
    };
}

// Or start from a built-in device profile:
public override BrowserNewContextOptions ContextOptions() =&gt;
    new(Playwright.Devices["Pixel 7"]) { BaseURL = TestContext.Parameters["BaseUrl"] };

new() { Locale = "de-DE", TimezoneId = "Europe/Berlin" }
new() { ColorScheme = ColorScheme.Dark }
new() { ExtraHTTPHeaders = new Dictionary&lt;string, string&gt; { ["x-feature-flag"] = "new-checkout" } }</pre>
<p>For cross-browser runs, set the browser in a <code>.runsettings</code> file (<code>&lt;BrowserName&gt;webkit&lt;/BrowserName&gt;</code>) or on the command line: <code>dotnet test -- Playwright.BrowserName=firefox</code>.</p>
<p>Pixel Market's top navigation collapses into a <strong>Menu</strong> button below 640px wide.</p>`,
    task: [
      'In a <code>PhoneTests</code> class, return a <code>ViewportSize</code> of <code>375 × 740</code> from <code>ContextOptions()</code>',
      'Mobile test: on <code>/welcome.html</code>, the <code>"Shop"</code> link inside the <code>Main</code> navigation is hidden and the <code>"Menu"</code> button is visible',
      'Click <code>"Menu"</code>: it gets <code>aria-expanded="true"</code> and the <code>"Shop"</code> link becomes visible',
      'Desktop test, in a <code>DesktopTests</code> class with the default size: the <code>"Menu"</code> button is hidden and <code>"Shop"</code> is visible',
    ],
    hints: [
      'Scope the link to the nav, because "Shop" is also a substring of "Start shopping": <code>Page.GetByRole(AriaRole.Navigation, new() { Name = "Main" }).GetByRole(AriaRole.Link, new() { Name = "Shop" })</code>',
      '<code>await Expect(menu).ToHaveAttributeAsync("aria-expanded", "true");</code>',
    ],
    starter: USINGS + R`[TestFixture]
public class PhoneTests : PageTest
{
    // add a ViewportSize to these options
    public override BrowserNewContextOptions ContextOptions() => new() { BaseURL = TestContext.Parameters["BaseUrl"] };

    [Test]
    public async Task NavigationCollapsesIntoAMenu()
    {
        await Page.GotoAsync("/welcome.html");
    }
}

` + pageClass('DesktopTests', R`    [Test]
    public async Task DesktopShowsTheFullNavigation()
    {
        await Page.GotoAsync("/welcome.html");
    }
`),
    solution: USINGS + R`[TestFixture]
public class PhoneTests : PageTest
{
    public override BrowserNewContextOptions ContextOptions() => new()
    {
        BaseURL = TestContext.Parameters["BaseUrl"],
        ViewportSize = new() { Width = 375, Height = 740 },
    };

    [Test]
    public async Task NavigationCollapsesIntoAMenu()
    {
        await Page.GotoAsync("/welcome.html");
        var nav = Page.GetByRole(AriaRole.Navigation, new() { Name = "Main" });
        var menu = nav.GetByRole(AriaRole.Button, new() { Name = "Menu" });
        var shop = nav.GetByRole(AriaRole.Link, new() { Name = "Shop" });

        await Expect(shop).ToBeHiddenAsync();
        await Expect(menu).ToBeVisibleAsync();

        await menu.ClickAsync();
        await Expect(menu).ToHaveAttributeAsync("aria-expanded", "true");
        await Expect(shop).ToBeVisibleAsync();
    }
}

` + pageClass('DesktopTests', R`    [Test]
    public async Task DesktopShowsTheFullNavigation()
    {
        await Page.GotoAsync("/welcome.html");
        var nav = Page.GetByRole(AriaRole.Navigation, new() { Name = "Main" });
        await Expect(nav.GetByRole(AriaRole.Button, new() { Name = "Menu" })).ToBeHiddenAsync();
        await Expect(nav.GetByRole(AriaRole.Link, new() { Name = "Shop" })).ToBeVisibleAsync();
    }
`),
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'ViewportSize\\s*=', label: 'Sets a ViewportSize' },
        { pattern: 'ContextOptions\\s*\\(\\s*\\)', label: 'Configures the context in ContextOptions()' },
      ],
    },
  },

  // ───────────────────────────── API testing ─────────────────────────────
  'api-testing': {
    title: 'API testing with APIRequestContext',
    content: R`
<p>Playwright can test HTTP APIs directly, with no browser involved. Inherit from <code>PlaywrightTest</code> (no page needed) and create an <strong>API client</strong> with <code>Playwright.APIRequest.NewContextAsync()</code> for every test:</p>
<pre data-lang="csharp">using System.Text.Json;

[TestFixture]
public class HealthTests : PlaywrightTest
{
    private IAPIRequestContext Api;

    [SetUp]
    public async Task CreateApiClient() =&gt;
        Api = await Playwright.APIRequest.NewContextAsync(new() { BaseURL = TestContext.Parameters["BaseUrl"] });

    [TearDown]
    public async Task DisposeApiClient() =&gt; await Api.DisposeAsync();

    [Test]
    public async Task HealthCheck()
    {
        var res = await Api.GetAsync("/api/health");
        Assert.That(res.Ok, Is.True);           // 2xx status
        Assert.That(res.Status, Is.EqualTo(200));

        JsonElement body = (await res.JsonAsync()).Value;
        Assert.That(body.GetProperty("status").GetString(), Is.EqualTo("up"));
    }
}

var created = await Api.PostAsync("/api/things", new() { DataObject = new { name = "x" } });  // JSON body</pre>
<p><code>JsonAsync()</code> gives you a <code>JsonElement</code>: read it with <code>GetProperty("name")</code>, <code>GetString()</code>, <code>GetInt32()</code>, <code>GetArrayLength()</code> and <code>[index]</code>. For API checks you use NUnit's <code>Assert.That(actual, Is.EqualTo(expected))</code>, which checks a value once, with no retrying.</p>
<p>The API: <code>GET /api/users</code> returns 3 users. <code>POST /api/users</code> with <code>{ name }</code> returns <strong>201</strong> and the new user, which has an <code>id</code>.</p>`,
    task: [
      'Test 1: <code>GET /api/users</code> returns status <code>200</code>, 3 users, and the first is named <code>Ada Lovelace</code>',
      'Test 2: <code>POST /api/users</code> with <code>new { name = "Grace Hopper" }</code> returns <code>201</code> and a body with that name and an <code>id</code>',
    ],
    hints: [
      '<code>Assert.That(users.GetArrayLength(), Is.EqualTo(3));</code> and <code>users[0].GetProperty("name").GetString()</code>.',
      '<code>user.TryGetProperty("id", out _)</code> tells you whether a property exists.',
    ],
    starter: USINGS_JSON + apiClass('UsersApiTests', R`    [Test]
    public async Task GetUsersListsTheTeam()
    {
    }

    [Test]
    public async Task PostUsersCreatesAUser()
    {
    }
`),
    solution: USINGS_JSON + apiClass('UsersApiTests', R`    [Test]
    public async Task GetUsersListsTheTeam()
    {
        var res = await Api.GetAsync("/api/users");
        Assert.That(res.Status, Is.EqualTo(200));

        var users = (await res.JsonAsync()).Value;
        Assert.That(users.GetArrayLength(), Is.EqualTo(3));
        Assert.That(users[0].GetProperty("name").GetString(), Is.EqualTo("Ada Lovelace"));
    }

    [Test]
    public async Task PostUsersCreatesAUser()
    {
        var res = await Api.PostAsync("/api/users", new() { DataObject = new { name = "Grace Hopper" } });
        Assert.That(res.Status, Is.EqualTo(201));

        var user = (await res.JsonAsync()).Value;
        Assert.That(user.GetProperty("name").GetString(), Is.EqualTo("Grace Hopper"));
        Assert.That(user.TryGetProperty("id", out _), Is.True);
    }
`),
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'GetAsync\\(\\s*"/api/users', label: 'Calls GET /api/users' },
        { pattern: 'PostAsync\\(\\s*"/api/users', label: 'Calls POST /api/users' },
      ],
    },
  },

  'api-auth': {
    content: R`
<p>Most APIs need authentication, and a large part of API testing is <strong>negative testing</strong>: checking that the API refuses what it should refuse. A typical token flow:</p>
<pre data-lang="csharp">var login = await Api.PostAsync("/api/login", new() { DataObject = new { email, password } });
var token = (await login.JsonAsync()).Value.GetProperty("token").GetString();

var res = await Api.GetAsync("/api/me", new()
{
    Headers = new Dictionary&lt;string, string&gt; { ["Authorization"] = "Bearer " + token },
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
<p><strong>Gotcha:</strong> an API request context <strong>keeps cookies</strong>, like a browser. After a successful <code>/api/login</code>, later calls with the same context are signed in through the cookie even without the header. Do "no auth" checks in their own test: the <code>[SetUp]</code> gives each test a fresh client.</p>
${API_REFERENCE}`,
    task: [
      'Test 1: <code>GET /api/orders</code> without any auth returns <code>401</code> and a body whose <code>error</code> is <code>"Unauthorized"</code>',
      'Test 2: logging in with the wrong password returns <code>401</code>',
      'Test 3: log in as <code>ada@pixel.dev</code>, read the <code>token</code>, then <code>GET /api/orders</code> with an <code>Authorization: Bearer …</code> header returns <code>200</code> and an empty array',
    ],
    hints: [
      '<code>body.GetProperty("error").GetString()</code> reads the error message.',
    ],
    starter: USINGS_JSON + apiClass('OrdersAuthTests', R`    [Test]
    public async Task OrdersRequireAuthentication()
    {
    }

    [Test]
    public async Task AWrongPasswordIsRejected()
    {
    }

    [Test]
    public async Task AValidTokenCanListOrders()
    {
    }
`),
    solution: USINGS_JSON + apiClass('OrdersAuthTests', R`    [Test]
    public async Task OrdersRequireAuthentication()
    {
        var res = await Api.GetAsync("/api/orders");
        Assert.That(res.Status, Is.EqualTo(401));
        var body = (await res.JsonAsync()).Value;
        Assert.That(body.GetProperty("error").GetString(), Is.EqualTo("Unauthorized"));
    }

    [Test]
    public async Task AWrongPasswordIsRejected()
    {
        var res = await Api.PostAsync("/api/login", new() { DataObject = new { email = "ada@pixel.dev", password = "wrong" } });
        Assert.That(res.Status, Is.EqualTo(401));
    }

    [Test]
    public async Task AValidTokenCanListOrders()
    {
        var login = await Api.PostAsync("/api/login", ${LOGIN});
        Assert.That(login.Ok, Is.True);
        var token = (await login.JsonAsync()).Value.GetProperty("token").GetString();

        var res = await Api.GetAsync("/api/orders", new()
        {
            Headers = new Dictionary<string, string> { ["Authorization"] = "Bearer " + token },
        });
        Assert.That(res.Status, Is.EqualTo(200));
        var orders = (await res.JsonAsync()).Value;
        Assert.That(orders.ValueKind, Is.EqualTo(JsonValueKind.Array));
        Assert.That(orders.GetArrayLength(), Is.EqualTo(0));
    }
`),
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
<p>For a suite of authenticated API tests, build a dedicated <strong>API client</strong> in <code>[SetUp]</code> with <code>Playwright.APIRequest.NewContextAsync()</code>. It carries the base URL and auth headers for every call:</p>
<pre data-lang="csharp">[SetUp]
public async Task CreateApiClient()
{
    var anonymous = await Playwright.APIRequest.NewContextAsync(new() { BaseURL = baseUrl });
    var login = await anonymous.PostAsync("/api/login", new() { DataObject = credentials });
    var token = (await login.JsonAsync()).Value.GetProperty("token").GetString();
    await anonymous.DisposeAsync();

    Api = await Playwright.APIRequest.NewContextAsync(new()
    {
        BaseURL = baseUrl,
        ExtraHTTPHeaders = new Dictionary&lt;string, string&gt; { ["Authorization"] = "Bearer " + token },
    });
}

[TearDown]
public async Task DisposeApiClient() =&gt; await Api.DisposeAsync();</pre>
<p>Then test a resource through its whole <strong>lifecycle</strong>, checking the status code <em>and</em> the body at each step:</p>
<pre data-lang="csharp">var created = await Api.PostAsync("/api/things", new() { DataObject = new { name = "x" } });   // C
var read    = await Api.GetAsync("/api/things/" + id);                                      // R
var updated = await Api.PatchAsync("/api/things/" + id, new() { DataObject = … });          // U  (or PutAsync)
var removed = await Api.DeleteAsync("/api/things/" + id);                                   // D</pre>
<p>Always prove a delete really worked by reading the resource again and expecting a <code>404</code>.</p>
${API_REFERENCE}`,
    task: [
      'In <code>[SetUp]</code>, log in and create an authenticated API client; dispose of it in <code>[TearDown]</code>',
      'Lifecycle test: <code>POST /api/orders</code> with 2 × USB-C Cable (<code>productId = 3</code>) → <code>201</code>, <code>status</code> <code>"processing"</code>, <code>total</code> <code>18</code>',
      '<code>GET</code> it by id → <code>200</code> with the same id',
      '<code>PATCH</code> it to <code>new { status = "cancelled" }</code> → <code>200</code>, and the body\'s status is <code>cancelled</code>',
      '<code>DELETE</code> it → <code>204</code>, then <code>GET</code> it again → <code>404</code>',
      '<em>Bonus:</em> a second test where an empty <code>items</code> array is rejected with <code>400</code>',
    ],
    hints: [
      'Order ids are strings like <code>"ORD-1001"</code>: <code>order.GetProperty("id").GetString()</code>.',
      'An anonymous array of items: <code>new { items = new[] { new { productId = 3, quantity = 2 } } }</code>. An empty one: <code>Array.Empty&lt;object&gt;()</code>.',
    ],
    starter: USINGS_JSON + apiClass('OrderLifecycleTests', R`    [Test]
    public async Task OrderLifecycle()
    {
    }
`, R`    [SetUp]
    public async Task CreateApiClient()
    {
        // log in, then create an API client with an Authorization header
    }

    [TearDown]
    public async Task DisposeApiClient()
    {
        if (Api != null) await Api.DisposeAsync();
    }
`),
    solution: USINGS_JSON + apiClass('OrderLifecycleTests', R`    [Test]
    public async Task OrderLifecycle()
    {
        var created = await Api.PostAsync("/api/orders", new()
        {
            DataObject = new { items = new[] { new { productId = 3, quantity = 2 } } },
        });
        Assert.That(created.Status, Is.EqualTo(201));
        var order = (await created.JsonAsync()).Value;
        Assert.That(order.GetProperty("status").GetString(), Is.EqualTo("processing"));
        Assert.That(order.GetProperty("total").GetDouble(), Is.EqualTo(18));
        var url = "/api/orders/" + order.GetProperty("id").GetString();

        var read = await Api.GetAsync(url);
        Assert.That(read.Status, Is.EqualTo(200));
        Assert.That((await read.JsonAsync()).Value.GetProperty("id").GetString(), Is.EqualTo(order.GetProperty("id").GetString()));

        var cancelled = await Api.PatchAsync(url, new() { DataObject = new { status = "cancelled" } });
        Assert.That(cancelled.Status, Is.EqualTo(200));
        Assert.That((await cancelled.JsonAsync()).Value.GetProperty("status").GetString(), Is.EqualTo("cancelled"));

        var removed = await Api.DeleteAsync(url);
        Assert.That(removed.Status, Is.EqualTo(204));

        var gone = await Api.GetAsync(url);
        Assert.That(gone.Status, Is.EqualTo(404));
    }

    [Test]
    public async Task AnOrderNeedsAtLeastOneItem()
    {
        var res = await Api.PostAsync("/api/orders", new() { DataObject = new { items = Array.Empty<object>() } });
        Assert.That(res.Status, Is.EqualTo(400));
        Assert.That((await res.JsonAsync()).Value.GetProperty("error").GetString(), Is.EqualTo("items must be a non-empty array"));
    }
`, R`    [SetUp]
    public async Task CreateApiClient()
    {
        var baseUrl = TestContext.Parameters["BaseUrl"];
        var anonymous = await Playwright.APIRequest.NewContextAsync(new() { BaseURL = baseUrl });
        var login = await anonymous.PostAsync("/api/login", ${LOGIN});
        var token = (await login.JsonAsync()).Value.GetProperty("token").GetString();
        await anonymous.DisposeAsync();

        Api = await Playwright.APIRequest.NewContextAsync(new()
        {
            BaseURL = baseUrl,
            ExtraHTTPHeaders = new Dictionary<string, string> { ["Authorization"] = "Bearer " + token },
        });
    }

    [TearDown]
    public async Task DisposeApiClient()
    {
        if (Api != null) await Api.DisposeAsync();
    }
`),
    checks: {
      mustUse: [
        { pattern: 'APIRequest\\.NewContextAsync\\(', label: 'Builds a client with APIRequest.NewContextAsync()' },
        { pattern: 'PatchAsync\\(', label: 'Updates with PATCH' },
        { pattern: 'DeleteAsync\\(', label: 'Deletes with DELETE' },
        { pattern: '404', label: 'Verifies the delete with a 404' },
      ],
    },
  },

  'api-schema': {
    content: R`
<p>Checking a couple of fields isn't enough when other teams consume your API. <strong>Contract tests</strong> check the shape of every object: field names and types. A <code>JsonElement</code>'s <code>ValueKind</code> tells you what JSON type a value has:</p>
<pre data-lang="csharp">var names = user.EnumerateObject().Select(p =&gt; p.Name);
Assert.That(names, Is.EquivalentTo(new[] { "id", "email", "name" }));   // exactly these, any order

Assert.That(user.GetProperty("id").ValueKind, Is.EqualTo(JsonValueKind.Number));
Assert.That(user.GetProperty("email").GetString(), Does.Contain("@"));
Assert.That(user.GetProperty("active").ValueKind, Is.AnyOf(JsonValueKind.True, JsonValueKind.False));

Assert.That(res.Headers["content-type"], Does.Contain("application/json"));</pre>
<p>Pass query-string parameters with <code>Params</code> instead of building URLs by hand:</p>
<pre data-lang="csharp">await Api.GetAsync("/api/products", new()
{
    Params = new Dictionary&lt;string, object&gt; { ["q"] = "cable", ["inStock"] = "true" },
});</pre>
<p>In bigger projects, teams often deserialise into typed records with <code>JsonSerializer</code>, or validate against a JSON Schema. The idea is the same.</p>`,
    task: [
      'Test 1: <code>GET /api/products</code> returns JSON, at least one product, and <strong>every</strong> product has exactly the properties <code>id</code>, <code>name</code>, <code>price</code>, <code>inStock</code> with the JSON types number, string, number and boolean',
      'Test 2: with <code>Params</code> <code>inStock = "true"</code>, there are 4 products and every one has <code>inStock</code> set to <code>true</code>',
    ],
    hints: [
      'Loop with <code>foreach (var product in products.EnumerateArray())</code>.',
    ],
    starter: USINGS_JSON + apiClass('ProductContractTests', R`    [Test]
    public async Task ProductsMatchTheContract()
    {
    }

    [Test]
    public async Task TheInStockFilterWorks()
    {
    }
`),
    solution: USINGS_JSON + apiClass('ProductContractTests', R`    [Test]
    public async Task ProductsMatchTheContract()
    {
        var res = await Api.GetAsync("/api/products");
        Assert.That(res.Ok, Is.True);
        Assert.That(res.Headers["content-type"], Does.Contain("application/json"));

        var products = (await res.JsonAsync()).Value;
        Assert.That(products.GetArrayLength(), Is.GreaterThan(0));
        foreach (var product in products.EnumerateArray())
        {
            Assert.That(product.EnumerateObject().Select(p => p.Name), Is.EquivalentTo(new[] { "id", "name", "price", "inStock" }));
            Assert.That(product.GetProperty("id").ValueKind, Is.EqualTo(JsonValueKind.Number));
            Assert.That(product.GetProperty("name").ValueKind, Is.EqualTo(JsonValueKind.String));
            Assert.That(product.GetProperty("price").ValueKind, Is.EqualTo(JsonValueKind.Number));
            Assert.That(product.GetProperty("inStock").ValueKind, Is.AnyOf(JsonValueKind.True, JsonValueKind.False));
        }
    }

    [Test]
    public async Task TheInStockFilterWorks()
    {
        var res = await Api.GetAsync("/api/products", new()
        {
            Params = new Dictionary<string, object> { ["inStock"] = "true" },
        });
        var products = (await res.JsonAsync()).Value;
        Assert.That(products.GetArrayLength(), Is.EqualTo(4));
        foreach (var product in products.EnumerateArray())
            Assert.That(product.GetProperty("inStock").GetBoolean(), Is.True);
    }
`),
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'ValueKind', label: 'Checks value types with ValueKind' },
        { pattern: 'Params\\s*=', label: 'Sends query params with Params' },
      ],
    },
  },

  'api-polling': {
    title: 'Eventual consistency: polling',
    content: R`
<p>Real backends are asynchronous. Orders get processed by queues and emails go out later. Don't add one long sleep. <strong>Poll</strong>: check repeatedly until the expected state appears, or give up after a deadline:</p>
<pre data-lang="csharp">var deadline = DateTime.UtcNow.AddSeconds(10);    // give up after 10 seconds
string state = null;
while (DateTime.UtcNow &lt; deadline)
{
    var res = await Api.GetAsync("/api/jobs/" + id);
    state = (await res.JsonAsync()).Value.GetProperty("state").GetString();
    if (state == "done") break;
    await Task.Delay(250);                         // a short pause between checks
}
Assert.That(state, Is.EqualTo("done"), "the job never finished");</pre>
<p>The short pause inside the loop is fine: the test moves on as soon as the state is right. What you must avoid is a fixed wait such as <code>Page.WaitForTimeoutAsync(3000)</code> or <code>Thread.Sleep(3000)</code> that <em>hopes</em> the work is finished. In a real suite you'd put this loop in a small helper method.</p>
<p>This test also uses the API client's <strong>cookie jar</strong>: after <code>POST /api/login</code>, later calls with the same client are signed in automatically.</p>
${API_REFERENCE}`,
    task: [
      'Log in with <code>Api.PostAsync("/api/login", …)</code>',
      'Create an <strong>express</strong> order for a Mechanical Keyboard (<code>productId = 1</code>) and assert its status is <code>processing</code>',
      'Poll <code>GET /api/orders/:id</code> until the status is <code>shipped</code> (it takes about 2s), with a deadline of a few seconds',
      'Do <strong>not</strong> use <code>WaitForTimeoutAsync</code> or <code>Thread.Sleep</code>',
    ],
    hints: [
      'Give the deadline plenty of room above 2 seconds, for example 10 seconds.',
    ],
    starter: USINGS_JSON + apiClass('ShippingTests', R`    [Test]
    public async Task ExpressOrdersShipAutomatically()
    {
    }
`),
    solution: USINGS_JSON + apiClass('ShippingTests', R`    [Test]
    public async Task ExpressOrdersShipAutomatically()
    {
        await Api.PostAsync("/api/login", ${LOGIN});

        var res = await Api.PostAsync("/api/orders", new()
        {
            DataObject = new { items = new[] { new { productId = 1, quantity = 1 } }, shipping = "express" },
        });
        Assert.That(res.Status, Is.EqualTo(201));
        var order = (await res.JsonAsync()).Value;
        Assert.That(order.GetProperty("status").GetString(), Is.EqualTo("processing"));
        var url = "/api/orders/" + order.GetProperty("id").GetString();

        var deadline = DateTime.UtcNow.AddSeconds(10);
        string status = null;
        while (DateTime.UtcNow < deadline)
        {
            var latest = await Api.GetAsync(url);
            status = (await latest.JsonAsync()).Value.GetProperty("status").GetString();
            if (status == "shipped") break;
            await Task.Delay(250);
        }
        Assert.That(status, Is.EqualTo("shipped"));
    }
`),
    checks: {
      mustUse: [{ pattern: '\\bwhile\\s*\\(|\\bfor\\s*\\(', label: 'Polls in a loop until the status changes' }],
      mustNotUse: [{ pattern: 'WaitForTimeoutAsync\\(|Thread\\.Sleep\\(', label: 'No fixed sleeps (WaitForTimeoutAsync / Thread.Sleep)' }],
    },
  },

  // ───────────────────────────── Network mocking ─────────────────────────────
  'network-mocking': {
    content: R`
<p>The Team page loads its data from <code>GET /api/users</code>. With <code>Page.RouteAsync()</code> you can intercept that request and answer it yourself. This lets you test edge cases without touching the backend:</p>
<pre data-lang="csharp">await Page.RouteAsync("**/api/users", async route =&gt;
{
    await route.FulfillAsync(new() { Json = new[] { new { id = 1, name = "Test User" } } });
});
await Page.GotoAsync("/users.html");   // register the route BEFORE the page makes the request

// simulate a server error
await Page.RouteAsync("**/api/users", route =&gt; route.FulfillAsync(new() { Status = 500 }));

// or kill it, or let it through
await Page.RouteAsync("**/*.png", route =&gt; route.AbortAsync());
await Page.RouteAsync("**/api/**", route =&gt; route.ContinueAsync());</pre>
<p><code>Json</code> takes any object and serialises it, and sets the JSON content-type for you. Anonymous objects (<code>new { … }</code>) are perfect for test data.</p>
<p>The real API returns <em>Ada Lovelace, Alan Turing and Katherine Johnson</em>. Your test should only pass when your mock is used.</p>`,
    task: [
      'Mock <code>**/api/users</code> to return two users: <code>Grace Hopper</code> and <code>Margaret Hamilton</code>',
      'Open <code>/users.html</code>',
      'Assert the list items are exactly those two names, in that order',
      'Assert the member count (test id <code>member-count</code>) says <code>"2 members"</code>',
      '<em>Bonus:</em> second test: mock a <code>500</code> and assert the alert <code>"Could not load the team"</code>',
    ],
    hints: [
      'Users need <code>id</code> and <code>name</code> fields: <code>new[] { new { id = 1, name = "Grace Hopper" }, … }</code>.',
    ],
    starter: USINGS + pageClass('TeamTests', R`    [Test]
    public async Task ShowsTheTeamFromTheApi()
    {
        // 1. mock the API
        // 2. open the page
        // 3. assert on what is rendered
    }
`),
    solution: USINGS + pageClass('TeamTests', R`    [Test]
    public async Task ShowsTheTeamFromTheApi()
    {
        await Page.RouteAsync("**/api/users", async route =>
        {
            await route.FulfillAsync(new()
            {
                Json = new[]
                {
                    new { id = 1, name = "Grace Hopper" },
                    new { id = 2, name = "Margaret Hamilton" },
                },
            });
        });

        await Page.GotoAsync("/users.html");

        await Expect(Page.GetByRole(AriaRole.Listitem)).ToHaveTextAsync(new[] { "Grace Hopper", "Margaret Hamilton" });
        await Expect(Page.GetByTestId("member-count")).ToHaveTextAsync("2 members");
    }

    [Test]
    public async Task ShowsAnErrorWhenTheApiFails()
    {
        await Page.RouteAsync("**/api/users", route => route.FulfillAsync(new() { Status = 500 }));
        await Page.GotoAsync("/users.html");
        await Expect(Page.GetByRole(AriaRole.Alert)).ToHaveTextAsync("Could not load the team");
    }
`),
    checks: {
      mustUse: [
        { pattern: 'RouteAsync\\(', label: 'Intercepts with Page.RouteAsync()' },
        { pattern: 'FulfillAsync\\(', label: 'Responds with route.FulfillAsync()' },
      ],
    },
  },

  'modify-responses': {
    content: R`
<p>Sometimes you want the <em>real</em> backend response with one small change, for example to add an edge case or flip a feature flag. <code>route.FetchAsync()</code> performs the real request, then you fulfill with a modified copy. <code>JsonNode</code> (from <code>System.Text.Json.Nodes</code>) is handy for editing JSON:</p>
<pre data-lang="csharp">await Page.RouteAsync("**/api/settings", async route =&gt;
{
    var response = await route.FetchAsync();                      // real network call
    var json = JsonNode.Parse(await response.TextAsync());
    json["featureFlags"]["newCheckout"] = true;                   // tweak it
    await route.FulfillAsync(new() { Response = response, Json = json });  // keep status + headers, swap the body
});</pre>
<p>Related tools:</p>
<ul>
  <li><code>Page.RouteFromHARAsync("api.har", new() { Url = "**/api/**" })</code> replays a recorded HAR file, a whole recorded backend.</li>
  <li><code>Page.UnrouteAsync(url)</code> removes a handler. <code>Context.RouteAsync()</code> intercepts for every page in the context.</li>
  <li><code>route.ContinueAsync(new() { Headers = …, PostData = … })</code> modifies the <em>request</em> instead of the response.</li>
</ul>`,
    task: [
      'Intercept <code>**/api/users</code>, fetch the real response, and append <code>{ id: 99, name: "Test Engineer" }</code>',
      'Open <code>/users.html</code>',
      'Assert the list shows the 3 real members followed by <code>Test Engineer</code>',
      'Assert the member count says <code>"4 members"</code>',
    ],
    hints: [
      'The real members are Ada Lovelace, Alan Turing and Katherine Johnson.',
      '<code>JsonNode.Parse(text).AsArray()</code> gives you a list you can <code>Add(new JsonObject { ["id"] = 99, ["name"] = "Test Engineer" })</code> to.',
    ],
    starter: 'using System.Text.Json.Nodes;\n' + USINGS + pageClass('TeamTests', R`    [Test]
    public async Task AnExtraTeamMemberIsShown()
    {
    }
`),
    solution: 'using System.Text.Json.Nodes;\n' + USINGS + pageClass('TeamTests', R`    [Test]
    public async Task AnExtraTeamMemberIsShown()
    {
        await Page.RouteAsync("**/api/users", async route =>
        {
            var response = await route.FetchAsync();
            var users = JsonNode.Parse(await response.TextAsync()).AsArray();
            users.Add(new JsonObject { ["id"] = 99, ["name"] = "Test Engineer" });
            await route.FulfillAsync(new() { Response = response, Json = users });
        });

        await Page.GotoAsync("/users.html");

        await Expect(Page.GetByRole(AriaRole.Listitem)).ToHaveTextAsync(new[]
        {
            "Ada Lovelace",
            "Alan Turing",
            "Katherine Johnson",
            "Test Engineer",
        });
        await Expect(Page.GetByTestId("member-count")).ToHaveTextAsync("4 members");
    }
`),
    checks: {
      mustUse: [
        { pattern: 'FetchAsync\\(', label: 'Fetches the real response with route.FetchAsync()' },
        { pattern: 'FulfillAsync\\(', label: 'Responds with route.FulfillAsync()' },
      ],
    },
  },

  'wait-for-request': {
    content: R`
<p>A form can <em>look</em> fine and still send the wrong data to the backend. Catch that by inspecting the request the page sends. <code>RunAndWaitForRequestAsync</code> starts listening, runs your action, and returns the matching request:</p>
<pre data-lang="csharp">var request = await Page.RunAndWaitForRequestAsync(async () =&gt;
{
    await Page.GetByRole(AriaRole.Button, new() { Name = "Subscribe" }).ClickAsync();
}, "**/api/subscribe");

Assert.That(request.Method, Is.EqualTo("POST"));
var body = request.PostDataJSON().Value.Deserialize&lt;Dictionary&lt;string, string&gt;&gt;();
Assert.That(body, Is.EqualTo(new Dictionary&lt;string, string&gt; { ["email"] = "ada@pixel.dev" }));
Assert.That(request.Headers["content-type"], Does.Contain("application/json"));

var response = await request.ResponseAsync();
Assert.That(response.Status, Is.EqualTo(201));</pre>
<ul>
  <li>Listening starts <em>before</em> the click, so the request can't slip past.</li>
  <li><code>RunAndWaitForResponseAsync</code> works the same way. Both also accept a predicate: <code>r =&gt; r.Url.Contains("/api/subscribe") &amp;&amp; r.Status == 201</code>.</li>
  <li>NUnit compares dictionaries by their contents, so <code>Is.EqualTo</code> checks every field and catches extra ones.</li>
</ul>
<p>To watch all traffic, use <code>Page.Request += (_, r) =&gt; Console.WriteLine(r.Method + " " + r.Url);</code>. The output appears in the Results panel.</p>`,
    task: [
      'On <code>/contact.html</code>, fill in Name <code>Ada Lovelace</code>, Email <code>ada@pixel.dev</code>, Topic <code>Returns &amp; refunds</code> (value <code>returns</code>), Message <code>My keyboard arrived broken.</code>',
      'Wait for the request to <code>**/api/contact</code> while clicking <code>"Send message"</code>',
      'Assert it is a <code>POST</code> whose JSON body is exactly <code>name</code>, <code>email</code>, <code>topic = "returns"</code> and <code>message</code>',
      'Assert the response status is <code>201</code>',
      'Assert the status message reads <code>"Thanks, Ada Lovelace! We will reply within 24 hours."</code>',
    ],
    hints: [
      'The confirmation has <code>AriaRole.Status</code>.',
      '<code>Deserialize</code> is an extension method from <code>using System.Text.Json;</code>.',
    ],
    starter: USINGS_JSON + pageClass('ContactTests', R`    [Test]
    public async Task TheContactFormSendsTheRightData()
    {
        await Page.GotoAsync("/contact.html");

    }
`),
    solution: USINGS_JSON + pageClass('ContactTests', R`    [Test]
    public async Task TheContactFormSendsTheRightData()
    {
        await Page.GotoAsync("/contact.html");
        await Page.GetByLabel("Name").FillAsync("Ada Lovelace");
        await Page.GetByLabel("Email").FillAsync("ada@pixel.dev");
        await Page.GetByLabel("Topic").SelectOptionAsync("returns");
        await Page.GetByLabel("Message").FillAsync("My keyboard arrived broken.");

        var request = await Page.RunAndWaitForRequestAsync(async () =>
        {
            await Page.GetByRole(AriaRole.Button, new() { Name = "Send message" }).ClickAsync();
        }, "**/api/contact");

        Assert.That(request.Method, Is.EqualTo("POST"));
        var body = request.PostDataJSON().Value.Deserialize<Dictionary<string, string>>();
        Assert.That(body, Is.EqualTo(new Dictionary<string, string>
        {
            ["name"] = "Ada Lovelace",
            ["email"] = "ada@pixel.dev",
            ["topic"] = "returns",
            ["message"] = "My keyboard arrived broken.",
        }));

        var response = await request.ResponseAsync();
        Assert.That(response.Status, Is.EqualTo(201));

        await Expect(Page.GetByRole(AriaRole.Status)).ToHaveTextAsync("Thanks, Ada Lovelace! We will reply within 24 hours.");
    }
`),
    checks: {
      mustUse: [
        { pattern: 'WaitForRequestAsync\\(|WaitForResponseAsync\\(', label: 'Waits for the network call' },
        { pattern: 'PostDataJSON\\(', label: 'Inspects the body with PostDataJSON()' },
      ],
    },
  },

  'mock-errors-latency': {
    content: R`
<p>Error handling is where real bugs hide, and it's hard to trigger against a healthy backend. With routing you can make the network fail on demand:</p>
<pre data-lang="csharp">// server errors
await Page.RouteAsync("**/api/save", route =&gt; route.FulfillAsync(new() { Status = 500, Json = new { error = "boom" } }));
await Page.RouteAsync("**/api/save", route =&gt; route.FulfillAsync(new() { Status = 503, Body = "Service Unavailable" }));

// network failures (no response at all)
await Page.RouteAsync("**/api/save", route =&gt; route.AbortAsync("failed"));   // or "timedout", "connectionrefused"

// slow network: delay inside the handler, then let it through
await Page.RouteAsync("**/api/save", async route =&gt;
{
    await Task.Delay(1500);
    await route.ContinueAsync();
});

// go fully offline
await Context.SetOfflineAsync(true);</pre>
<p>A delay <em>inside a route handler</em> simulates the server being slow. That's fine, and different from a <code>Task.Delay</code> in your test, which only makes the test slow.</p>`,
    task: [
      'Fill in the contact form with any valid values (a helper method keeps this short)',
      'Test 1: mock <code>**/api/contact</code> with a <code>500</code> → the alert reads <code>"Something went wrong. Please try again."</code> and <code>"Send message"</code> is enabled again',
      'Test 2: <code>AbortAsync</code> the request → the same alert appears',
      '<em>Bonus:</em> delay the request by 1.5s and assert the button reads <code>"Sending..."</code> and is disabled while waiting',
    ],
    hints: [
      'The helper can be a private method in the test class: <code>private async Task FillFormAsync() { … }</code>.',
    ],
    starter: USINGS + pageClass('ContactErrorTests', R`    private async Task FillFormAsync()
    {
        await Page.GotoAsync("/contact.html");
        await Page.GetByLabel("Name").FillAsync("Ada Lovelace");
        await Page.GetByLabel("Email").FillAsync("ada@pixel.dev");
        await Page.GetByLabel("Message").FillAsync("Hello!");
    }

    [Test]
    public async Task ShowsAnErrorWhenTheServerFails()
    {
    }
`),
    solution: USINGS + pageClass('ContactErrorTests', R`    private async Task FillFormAsync()
    {
        await Page.GotoAsync("/contact.html");
        await Page.GetByLabel("Name").FillAsync("Ada Lovelace");
        await Page.GetByLabel("Email").FillAsync("ada@pixel.dev");
        await Page.GetByLabel("Message").FillAsync("Hello!");
    }

    [Test]
    public async Task ShowsAnErrorWhenTheServerFails()
    {
        await Page.RouteAsync("**/api/contact", route => route.FulfillAsync(new() { Status = 500, Json = new { error = "boom" } }));
        await FillFormAsync();
        await Page.GetByRole(AriaRole.Button, new() { Name = "Send message" }).ClickAsync();

        await Expect(Page.GetByRole(AriaRole.Alert)).ToHaveTextAsync("Something went wrong. Please try again.");
        await Expect(Page.GetByRole(AriaRole.Button, new() { Name = "Send message" })).ToBeEnabledAsync();
    }

    [Test]
    public async Task ShowsAnErrorWhenTheNetworkIsDown()
    {
        await Page.RouteAsync("**/api/contact", route => route.AbortAsync("failed"));
        await FillFormAsync();
        await Page.GetByRole(AriaRole.Button, new() { Name = "Send message" }).ClickAsync();

        await Expect(Page.GetByRole(AriaRole.Alert)).ToHaveTextAsync("Something went wrong. Please try again.");
    }

    [Test]
    public async Task ShowsASendingStateOnASlowNetwork()
    {
        await Page.RouteAsync("**/api/contact", async route =>
        {
            await Task.Delay(1500);
            await route.ContinueAsync();
        });
        await FillFormAsync();
        await Page.GetByRole(AriaRole.Button, new() { Name = "Send message" }).ClickAsync();

        await Expect(Page.GetByRole(AriaRole.Button, new() { Name = "Sending..." })).ToBeDisabledAsync();
        await Expect(Page.GetByRole(AriaRole.Status)).ToContainTextAsync("Thanks, Ada Lovelace");
    }
`),
    checks: {
      minTests: 2,
      mustUse: [
        { pattern: 'Status\\s*=\\s*5\\d\\d', label: 'Mocks a 5xx server error' },
        { pattern: 'AbortAsync\\(', label: 'Simulates a network failure with route.AbortAsync()' },
      ],
    },
  },

  // ───────────────────────────── Real-world patterns ─────────────────────────────
  'data-driven': {
    content: R`
<p>QA suites often run the same flow with many inputs. NUnit's <code>[TestCase]</code> attribute turns one test method into <strong>one test per case</strong>, each with its own result. The attribute's arguments become the method's parameters:</p>
<pre data-lang="csharp">[TestCase("cable", 1)]
[TestCase("mouse", 1)]
[TestCase("zzz", 0, TestName = "SearchWithNoMatches")]
public async Task Search(string query, int expected)
{
    await Page.GotoAsync("/shop.html");
    await Page.GetByPlaceholder("Search products").FillAsync(query);
    await Expect(Page.GetByRole(AriaRole.List, new() { Name = "Products" }).GetByRole(AriaRole.Listitem)).ToHaveCountAsync(expected);
}</pre>
<ul>
  <li>Without <code>TestName</code>, a case is named after its arguments, like <code>Search("cable",1)</code>. Set <code>TestName</code> for a readable report.</li>
  <li>Attribute arguments must be constants. For data built at run time (a JSON or CSV file, a factory method) use <code>[TestCaseSource(nameof(Cases))]</code> with a static method that returns the cases.</li>
</ul>`,
    task: [
      'Generate <strong>one test per case</strong> for the login form on <code>/login.html</code>',
      'Empty email + <code>pixel123</code> → alert <code>"Email is required"</code>',
      'Email <code>ada</code> (no @) + <code>pixel123</code> → alert <code>"Invalid email or password"</code>',
      'Email <code>ada@pixel.dev</code> + password <code>nope</code> → alert <code>"Invalid email or password"</code>',
    ],
    hints: [
      'Each case needs an email, a password and the expected error: <code>[TestCase("", "pixel123", "Email is required")]</code>.',
    ],
    starter: USINGS + pageClass('LoginValidationTests', R`    // [TestCase(...)] for each case
    public async Task LoginRejects(string email, string password, string error)
    {
    }
`),
    solution: USINGS + pageClass('LoginValidationTests', R`    [TestCase("", "pixel123", "Email is required", TestName = "LoginRejectsAnEmptyEmail")]
    [TestCase("ada", "pixel123", "Invalid email or password", TestName = "LoginRejectsAnEmailWithoutAt")]
    [TestCase("ada@pixel.dev", "nope", "Invalid email or password", TestName = "LoginRejectsAWrongPassword")]
    public async Task LoginRejects(string email, string password, string error)
    {
        await Page.GotoAsync("/login.html");
        await Page.GetByLabel("Email").FillAsync(email);
        await Page.GetByLabel("Password").FillAsync(password);
        await Page.GetByRole(AriaRole.Button, new() { Name = "Sign in" }).ClickAsync();
        await Expect(Page.GetByRole(AriaRole.Alert)).ToHaveTextAsync(error);
    }
`),
    checks: {
      minTests: 3,
      mustUse: [{ pattern: '\\[TestCase\\(|\\[TestCaseSource\\(', label: 'Generates tests with [TestCase]' }],
    },
  },

  'steps-tags': {
    title: 'Categories & soft assertions',
    content: R`
<p>When a long end-to-end test fails in CI, the report should say <em>where</em> and <em>why</em>. NUnit gives you these tools for that:</p>
<pre data-lang="csharp">[Test]
[Category("smoke")]
[Property("Issue", "PM-42")]
public async Task CheckoutWorks()
{
    // …
    // Web-first: wait until the page has settled
    await Expect(Page.GetByTestId("cart-count")).ToHaveTextAsync("1");

    // Then check several values and report every mismatch at once
    var total = await Page.GetByTestId("cart-total").InnerTextAsync();
    var items = await Page.GetByRole(AriaRole.List, new() { Name = "Cart items" }).InnerTextAsync();
    Assert.Multiple(() =&gt;
    {
        Assert.That(total, Is.EqualTo("Total: $9.00"), "cart total");
        Assert.That(items, Does.Contain("USB-C Cable"), "cart contents");
    });
}</pre>
<ul>
  <li><strong>Categories</strong> let you run slices of the suite: <code>dotnet test --filter TestCategory=smoke</code>, or skip some with <code>TestCategory!=slow</code>.</li>
  <li><code>[Property]</code> attaches metadata, such as a linked issue or an owner, to the test report.</li>
  <li><code>Assert.Multiple</code> is a <strong>soft assertion</strong> block: it runs every check inside, then fails once listing <em>all</em> the problems. The last argument of <code>Assert.That</code> is a message that tells you which check failed.</li>
  <li><code>Expect(…)</code> assertions retry and throw straight away, so use them to wait for the page, then read values for the soft checks.</li>
</ul>`,
    task: [
      'Write a test with <code>[Category("smoke")]</code>',
      'Go to <code>/shop.html</code> and add <strong>Mechanical Keyboard</strong> and <strong>Wireless Mouse</strong> to the cart',
      'Wait with <code>Expect</code> until the cart count is <code>"2"</code>',
      'In an <code>Assert.Multiple</code> block, check the total is <code>"Total: $118.00"</code> and the <code>"Cart items"</code> list mentions both products',
    ],
    hints: [
      '<code>InnerTextAsync()</code> reads an element\'s text once; <code>Does.Contain("…")</code> checks for a substring.',
    ],
    starter: USINGS + pageClass('CartTests', R`    [Test]
    public async Task CartTotalsAddUp()
    {
        // Add a smoke category, and check the cart with Assert.Multiple
    }
`),
    solution: USINGS + pageClass('CartTests', R`    [Test]
    [Category("smoke")]
    public async Task CartTotalsAddUp()
    {
        await Page.GotoAsync("/shop.html");

        var products = Page.GetByRole(AriaRole.List, new() { Name = "Products" }).GetByRole(AriaRole.Listitem);
        await products.Filter(new() { HasText = "Mechanical Keyboard" }).GetByRole(AriaRole.Button, new() { Name = "Add to cart" }).ClickAsync();
        await products.Filter(new() { HasText = "Wireless Mouse" }).GetByRole(AriaRole.Button, new() { Name = "Add to cart" }).ClickAsync();

        await Expect(Page.GetByTestId("cart-count")).ToHaveTextAsync("2");

        var total = await Page.GetByTestId("cart-total").InnerTextAsync();
        var items = await Page.GetByRole(AriaRole.List, new() { Name = "Cart items" }).InnerTextAsync();
        Assert.Multiple(() =>
        {
            Assert.That(total.Trim(), Is.EqualTo("Total: $118.00"), "cart total");
            Assert.That(items, Does.Contain("Mechanical Keyboard"), "cart contents");
            Assert.That(items, Does.Contain("Wireless Mouse"), "cart contents");
        });
    }
`),
    checks: {
      mustUse: [
        { pattern: '\\[Category\\(\\s*"smoke"\\s*\\)\\]', label: 'Puts the test in the smoke category' },
        { pattern: 'Assert\\.Multiple|Assert\\.EnterMultipleScope', label: 'Uses soft assertions (Assert.Multiple)' },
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
<pre data-lang="csharp">// arrange
await Page.APIRequest.PostAsync("/api/login", new() { DataObject = credentials });
var created = await Page.APIRequest.PostAsync("/api/orders", new() { DataObject = new { items = new[] { new { productId = 2 } } } });
var orderId = (await created.JsonAsync()).Value.GetProperty("id").GetString();

// act
await Page.GotoAsync("/orders.html");
var row = Page.GetByRole(AriaRole.Row).Filter(new() { HasText = orderId });
await row.GetByRole(AriaRole.Button, new() { Name = "Cancel" }).ClickAsync();

// assert: UI…
await Expect(row).ToContainTextAsync("Cancelled");
// …and the source of truth
var fresh = await Page.APIRequest.GetAsync("/api/orders/" + orderId);
Assert.That((await fresh.JsonAsync()).Value.GetProperty("status").GetString(), Is.EqualTo("cancelled"));</pre>
<p>Why check the API too? A UI can show <em>"Cancelled"</em> while the request to the server failed or never went out. Only the backend knows the truth.</p>
${API_REFERENCE}`,
    task: [
      'Log in and create a <strong>standard</strong> order for 1 × Mechanical Keyboard (<code>productId = 1</code>) using <code>Page.APIRequest</code>',
      'Open <code>/orders.html</code> and find the table <strong>row</strong> containing that order\'s id',
      'Assert the row shows <code>Processing</code> and <code>$89.00</code>',
      'Click the row\'s <code>"Cancel"</code> button and assert the row shows <code>Cancelled</code>',
      'Assert via the API that the order\'s status is now <code>cancelled</code>',
    ],
    hints: [
      'Use <code>Page.APIRequest</code>, not a separate API client, so the browser shares the login cookie.',
    ],
    starter: USINGS + pageClass('OrderCancellationTests', R`    [Test]
    public async Task CancellingInTheUiCancelsOnTheServer()
    {
        // Arrange (API)

        // Act (UI)

        // Assert (UI + API)
    }
`),
    solution: USINGS + pageClass('OrderCancellationTests', R`    [Test]
    public async Task CancellingInTheUiCancelsOnTheServer()
    {
        // Arrange (API)
        await Page.APIRequest.PostAsync("/api/login", ${LOGIN});
        var created = await Page.APIRequest.PostAsync("/api/orders", new()
        {
            DataObject = new { items = new[] { new { productId = 1, quantity = 1 } } },
        });
        Assert.That(created.Status, Is.EqualTo(201));
        var orderId = (await created.JsonAsync()).Value.GetProperty("id").GetString();

        // Act (UI)
        await Page.GotoAsync("/orders.html");
        var row = Page.GetByRole(AriaRole.Row).Filter(new() { HasText = orderId });
        await Expect(row).ToContainTextAsync("Processing");
        await Expect(row).ToContainTextAsync("$89.00");
        await row.GetByRole(AriaRole.Button, new() { Name = "Cancel" }).ClickAsync();

        // Assert (UI + API)
        await Expect(row).ToContainTextAsync("Cancelled");
        var fresh = await Page.APIRequest.GetAsync("/api/orders/" + orderId);
        Assert.That((await fresh.JsonAsync()).Value.GetProperty("status").GetString(), Is.EqualTo("cancelled"));
    }
`),
    checks: {
      mustUse: [
        { pattern: 'Page\\.APIRequest\\.PostAsync\\(', label: 'Seeds data with Page.APIRequest' },
        { pattern: 'Page\\.GotoAsync\\(', label: 'Exercises the UI' },
        { pattern: 'APIRequest\\.GetAsync\\(', label: 'Verifies the backend through the API' },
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
  <li>Scope repeated buttons with <code>Filter()</code></li>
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
    starter: USINGS + pageClass('CheckoutTests', R`    [Test]
    public async Task CustomerCanCompleteAPurchase()
    {
        await Page.GotoAsync("/shop.html");

    }
`),
    solution: USINGS + pageClass('CheckoutTests', R`    [Test]
    public async Task CustomerCanCompleteAPurchase()
    {
        await Page.GotoAsync("/shop.html");

        var products = Page.GetByRole(AriaRole.List, new() { Name = "Products" }).GetByRole(AriaRole.Listitem);
        foreach (var name in new[] { "Mechanical Keyboard", "Wireless Mouse" })
        {
            await products.Filter(new() { HasText = name }).GetByRole(AriaRole.Button, new() { Name = "Add to cart" }).ClickAsync();
        }
        await Expect(Page.GetByTestId("cart-count")).ToHaveTextAsync("2");
        await Expect(Page.GetByTestId("cart-total")).ToHaveTextAsync("Total: $118.00");

        await Page.GetByRole(AriaRole.Link, new() { Name = "Checkout" }).ClickAsync();
        await Page.GetByLabel("Full name").FillAsync("Ada Lovelace");
        await Page.GetByLabel("Email").FillAsync("ada@pixel.dev");
        await Page.GetByLabel("Shipping").SelectOptionAsync("express");
        await Expect(Page.GetByTestId("order-total")).ToHaveTextAsync("Total: $133.00");

        await Page.GetByLabel("I agree to the terms").CheckAsync();
        await Page.GetByRole(AriaRole.Button, new() { Name = "Place order" }).ClickAsync();

        await Expect(Page.GetByRole(AriaRole.Heading, new() { Name = "Order confirmed" })).ToBeVisibleAsync();
        await Expect(Page.GetByTestId("charged")).ToHaveTextAsync("Total charged: $133.00");
    }
`),
    checks: {},
  },

  // ───────────────────────────── Free practice ─────────────────────────────
  playground: {
    content: R`
<p>A free-form editor with no grading. Write any tests you like against the Pixel Market site. Every <code>[Test]</code> method in the file runs, and you can have as many classes as you like.</p>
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
<p>Ideas: test the shop search box, delete a todo, test the "Completed" filter (watch the substring trap!), try cancelling a shipped order (expect a <code>409</code>), build a base class that seeds orders, or try <code>Page.ScreenshotAsync(new() { Path = "shot.png" })</code>.</p>`,
    task: [],
    hints: [],
    starter: USINGS + pageClass('PlaygroundTests', R`    [Test]
    public async Task MyExperiment()
    {
        await Page.GotoAsync("/shop.html");
        await Page.GetByPlaceholder("Search products").FillAsync("cable");
        await Expect(Page.GetByTestId("result-count")).ToHaveTextAsync("Showing 1 product");
    }
`),
    solution: null,
    checks: {},
  },
};
