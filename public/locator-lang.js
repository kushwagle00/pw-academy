/* Converts Playwright locator expressions between TypeScript, Python and C#.
 *
 * The inspector agent inside the practice page evaluates JavaScript, and it suggests locators in
 * JavaScript. This file reads a locator chain written in any of the three languages, such as
 *
 *   page.getByRole('button', { name: 'Save', exact: true }).filter({ hasText: 'x' }).nth(1)
 *   page.get_by_role("button", name="Save", exact=True).filter(has_text="x").nth(1)
 *   Page.GetByRole(AriaRole.Button, new() { Name = "Save", Exact = true }).Filter(new() { HasText = "x" }).Nth(1)
 *
 * into the same small model, and writes it back out in any of them.
 */
(() => {
  // ───────────────────────────── tokenizer ─────────────────────────────

  function tokenize(src) {
    const toks = [];
    let i = 0;
    const prevAllowsRegex = () => {
      const p = toks[toks.length - 1];
      return !p || (p.t === 'p' && '(,:=[{'.includes(p.v));
    };
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }

      // strings, with Python (r"", f"") and C# (@"", $"") prefixes
      const pre = /^(@|\$@|@\$|\$|[rRfFbBuU]{1,2})?(["'])/.exec(src.slice(i));
      if (pre) {
        const prefix = (pre[1] || '').toLowerCase();
        const q = pre[2];
        const verbatim = prefix.includes('@');
        const raw = prefix.includes('r');
        let j = i + pre[0].length;
        let v = '';
        for (;;) {
          if (j >= src.length) throw new Error('A string is missing its closing quote.');
          const ch = src[j];
          if (verbatim) {
            if (ch === '"' && src[j + 1] === '"') { v += '"'; j += 2; continue; }
            if (ch === '"') { j++; break; }
            v += ch; j++; continue;
          }
          if (ch === '\\') {
            const n = src[j + 1];
            if (raw) { v += ch + (n ?? ''); j += 2; continue; }
            // Known escapes become their character; an unknown one (like "\." in a regex) keeps its backslash.
            v += ({ n: '\n', t: '\t', r: '\r', '0': '\0' })[n] ?? (n === '\\' || n === '"' || n === "'" ? n : '\\' + n);
            j += 2;
            continue;
          }
          if (ch === q) { j++; break; }
          v += ch; j++;
        }
        toks.push({ t: 'str', v });
        i = j;
        continue;
      }

      if (c === '/' && prevAllowsRegex()) {
        let j = i + 1;
        let inClass = false;
        while (j < src.length && (src[j] !== '/' || inClass)) {
          if (src[j] === '\\') j++;
          else if (src[j] === '[') inClass = true;
          else if (src[j] === ']') inClass = false;
          j++;
        }
        if (j >= src.length) throw new Error('A regular expression is missing its closing /.');
        const body = src.slice(i + 1, j);
        const flags = /^[a-z]*/.exec(src.slice(j + 1))[0];
        toks.push({ t: 're', src: body, flags });
        i = j + 1 + flags.length;
        continue;
      }

      const num = /^-?\d[\d_]*(\.\d+)?/.exec(src.slice(i));
      if (num) { toks.push({ t: 'num', v: Number(num[0].replace(/_/g, '')) }); i += num[0].length; continue; }

      const id = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
      if (id) { toks.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }

      if ('.(){}[],=:;'.includes(c)) { toks.push({ t: 'p', v: c }); i++; continue; }
      if (c === '|' || c === '?' || c === '!' || c === '<' || c === '>') { toks.push({ t: 'p', v: c }); i++; continue; }
      throw new Error(`Unexpected "${c}".`);
    }
    return toks;
  }

  // ───────────────────────────── parser ─────────────────────────────

  const LOCATOR_METHODS = new Set(['getByRole', 'getByText', 'getByLabel', 'getByPlaceholder', 'getByAltText', 'getByTitle',
    'getByTestId', 'locator', 'filter', 'first', 'last', 'nth', 'and', 'or']);

  /** get_by_role → getByRole, GetByRole → getByRole, ClickAsync → click, and_ → and. */
  function canon(name) {
    let n = name.replace(/_+$/, '');
    if (/^[A-Z]/.test(n)) n = n.replace(/Async$/, '');
    n = n.replace(/_([a-z])/g, (_, ch) => ch.toUpperCase());
    return n[0].toLowerCase() + n.slice(1);
  }
  /** Option keys: has_text / HasText / HasTextRegex → hasText. */
  const canonKey = (k) => canon(k).replace(/(?<=^(name|hasText|hasNotText))Regex$/, '');

  function parse(src) {
    const toks = tokenize(String(src).trim());
    let pos = 0;
    const peek = (o = 0) => toks[pos + o];
    const isP = (v, o = 0) => peek(o)?.t === 'p' && peek(o).v === v;
    const isId = (v, o = 0) => peek(o)?.t === 'id' && (v === undefined || peek(o).v === v);
    const take = () => toks[pos++];
    const expectP = (v) => {
      if (!isP(v)) throw new Error(peek() ? `Expected "${v}" but found "${peek().v ?? peek().src}".` : `Expected "${v}" at the end.`);
      pos++;
    };

    function value() {
      const t = peek();
      if (!t) throw new Error('The locator ends too early.');
      if (t.t === 'str') { pos++; return { k: 'str', v: t.v }; }
      if (t.t === 're') { pos++; return { k: 're', src: t.src, flags: t.flags }; }
      if (t.t === 'num') { pos++; return { k: 'num', v: t.v }; }
      if (t.t === 'p' && t.v === '{') return object(':');
      if (t.t !== 'id') throw new Error(`Unexpected "${t.v}".`);

      if (/^(true|True)$/.test(t.v)) { pos++; return { k: 'bool', v: true }; }
      if (/^(false|False)$/.test(t.v)) { pos++; return { k: 'bool', v: false }; }

      if (t.v === 'new') {
        pos++;
        if (isId('Regex')) {
          pos++;
          const a = args();
          return regexFrom(a.pos);
        }
        // new() { … } or new SomeOptions { … } or new SomeOptions() { … }
        if (isId()) pos++;
        if (isP('(')) { expectP('('); expectP(')'); }
        return isP('{') ? object('=') : { k: 'obj', props: {} };
      }
      if (t.v === 're' && isP('.', 1) && isId('compile', 2)) {
        pos += 3;
        return regexFrom(args().pos);
      }
      if (t.v === 'AriaRole' && isP('.', 1) && isId(undefined, 2)) {
        pos += 3;
        return { k: 'str', v: toks[pos - 1].v.toLowerCase() };
      }
      if ((t.v === 'expect' || t.v === 'Expect') && isP('(', 1)) {
        pos += 2;
        const inner = value();
        while (peek() && !isP(')')) pos++;
        pos = toks.length; // ignore the assertion that follows
        return inner;
      }
      return chain();
    }

    function regexFrom(list) {
      const s = list[0];
      if (!s || s.k !== 'str') throw new Error('A regex needs a pattern string.');
      const flagged = list.slice(1).some((x) => x.k === 'ident' && /IGNORECASE|IgnoreCase|\bI$/.test(x.v));
      return { k: 're', src: s.v, flags: flagged ? 'i' : '' };
    }

    function object(sep) {
      expectP('{');
      const props = {};
      while (!isP('}')) {
        const key = take();
        if (!key || (key.t !== 'id' && key.t !== 'str')) throw new Error('Expected an option name.');
        if (sep === '=' ? !isP('=') : !isP(':')) {
          // { name } shorthand isn't meaningful here
          throw new Error(`Expected "${sep}" after ${key.v}.`);
        }
        pos++;
        props[canonKey(key.v)] = value();
        if (isP(',')) pos++;
        else if (!isP('}')) throw new Error('Expected "," or "}" in the options.');
      }
      expectP('}');
      return { k: 'obj', props };
    }

    /** ( a, b, key=value ) → { pos: [values], kw: { key: value } } */
    function args() {
      expectP('(');
      const out = { pos: [], kw: {} };
      while (!isP(')')) {
        if (isId() && isP('=', 1) && !isP('=', 2)) {
          const k = take().v;
          pos++;
          out.kw[canonKey(k)] = value();
        } else if (isId() && /^(re|RegexOptions)$/.test(peek().v) && isP('.', 1) && !isId('compile', 2)) {
          // a flag like re.IGNORECASE or RegexOptions.IgnoreCase
          pos += 2;
          out.pos.push({ k: 'ident', v: take().v });
          while (isP('|')) { pos++; if (isId()) pos++; if (isP('.')) { pos++; pos++; } }
        } else {
          out.pos.push(value());
        }
        if (isP(',')) pos++;
        else if (!isP(')')) throw new Error(`Expected "," or ")" but found "${peek()?.v ?? 'the end'}".`);
      }
      expectP(')');
      return out;
    }

    function chain() {
      const segs = [];
      for (;;) {
        const t = take();
        if (!t || t.t !== 'id') throw new Error('Expected a name after ".".');
        if (isP('(')) {
          const a = args();
          segs.push({ name: t.v, call: true, args: a });
        } else {
          segs.push({ name: t.v, call: false });
        }
        if (isP('.')) { pos++; continue; }
        break;
      }
      // Receiver (page, self.page, Page, todos.Items…) is everything before the first locator method.
      const steps = [];
      let started = false;
      for (const s of segs) {
        const m = canon(s.name);
        if (!started) {
          if (!LOCATOR_METHODS.has(m) || (!s.call && m !== 'first' && m !== 'last')) continue;
          started = true;
        }
        if (!LOCATOR_METHODS.has(m)) break; // an action such as click() or ToBeVisibleAsync(): stop
        if (!s.call && m !== 'first' && m !== 'last') break;
        const a = s.call ? s.args : { pos: [], kw: {} };
        const positional = [...a.pos];
        let opts = { ...a.kw };
        const lastObj = positional.length && positional[positional.length - 1].k === 'obj' ? positional.pop() : null;
        if (lastObj) opts = { ...lastObj.props, ...opts };
        steps.push({ m, args: positional, opts });
      }
      if (!steps.length) throw new Error("That isn't a locator.");
      return { k: 'chain', steps };
    }

    // tolerate `await` and a trailing `;`
    if (isId('await')) pos++;
    const v = value();
    while (isP(';')) pos++;
    if (pos < toks.length) {
      // trailing calls after the locator (e.g. `.click()`) were already ignored inside chain();
      // anything else is a mistake
      const rest = toks[pos];
      if (!(rest.t === 'p' && (rest.v === '.' || rest.v === ')'))) throw new Error(`Unexpected "${rest.v ?? rest.src}".`);
    }
    if (v.k !== 'chain') throw new Error("That isn't a locator.");
    return v;
  }

  // ───────────────────────────── emitters ─────────────────────────────

  const qJs = (s) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
  const qDq = (s) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
  const snake = (s) => s.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
  const pascal = (s) => s[0].toUpperCase() + s.slice(1);

  const EMIT = {
    ts: {
      root: 'page',
      value(v) {
        if (v.k === 'str') return qJs(v.v);
        if (v.k === 're') return `/${v.src}/${v.flags}`;
        if (v.k === 'bool') return String(v.v);
        if (v.k === 'num') return String(v.v);
        if (v.k === 'chain') return emit(v, 'ts');
        return 'undefined';
      },
      step(s) {
        if (s.m === 'first' || s.m === 'last') return `${s.m}()`;
        const parts = s.args.map((a) => this.value(a));
        const keys = Object.keys(s.opts);
        if (keys.length) parts.push(`{ ${keys.map((k) => `${k}: ${this.value(s.opts[k])}`).join(', ')} }`);
        return `${s.m}(${parts.join(', ')})`;
      },
    },
    python: {
      root: 'page',
      value(v) {
        if (v.k === 'str') return qDq(v.v);
        if (v.k === 're') return `re.compile(r${qDq(v.src).replace(/\\\\/g, '\\')}${v.flags.includes('i') ? ', re.IGNORECASE' : ''})`;
        if (v.k === 'bool') return v.v ? 'True' : 'False';
        if (v.k === 'num') return String(v.v);
        if (v.k === 'chain') return emit(v, 'python');
        return 'None';
      },
      step(s) {
        if (s.m === 'first' || s.m === 'last') return s.m;
        const name = s.m === 'and' || s.m === 'or' ? s.m + '_' : snake(s.m);
        const parts = s.args.map((a) => this.value(a));
        for (const [k, v] of Object.entries(s.opts)) parts.push(`${snake(k)}=${this.value(v)}`);
        return `${name}(${parts.join(', ')})`;
      },
    },
    csharp: {
      root: 'Page',
      value(v) {
        if (v.k === 'str') return v.v.includes('\\') ? '@"' + v.v.replace(/"/g, '""') + '"' : qDq(v.v);
        if (v.k === 're') return `new Regex(${'@"' + v.src.replace(/"/g, '""') + '"'}${v.flags.includes('i') ? ', RegexOptions.IgnoreCase' : ''})`;
        if (v.k === 'bool') return String(v.v);
        if (v.k === 'num') return String(v.v);
        if (v.k === 'chain') return emit(v, 'csharp');
        return 'null';
      },
      step(s) {
        if (s.m === 'first' || s.m === 'last') return pascal(s.m);
        const parts = s.args.map((a, i) => (s.m === 'getByRole' && i === 0 && a.k === 'str'
          ? 'AriaRole.' + pascal(a.v)
          : this.value(a)));
        const entries = Object.entries(s.opts);
        if (entries.length) {
          parts.push(`new() { ${entries.map(([k, v]) => {
            const key = pascal(k) + (v.k === 're' && /^(name|hasText|hasNotText)$/.test(k) ? 'Regex' : '');
            return `${key} = ${this.value(v)}`;
          }).join(', ')} }`);
        }
        return `${pascal(s.m)}(${parts.join(', ')})`;
      },
    },
  };

  function emit(ast, lang) {
    const e = EMIT[lang] || EMIT.ts;
    return e.root + '.' + ast.steps.map((s) => e.step(s)).join('.');
  }

  /** Converts a locator from any supported syntax to `lang`. Throws if it can't be read. */
  function convert(code, lang) {
    return emit(parse(code), lang);
  }

  window.LocatorLang = { parse, emit, convert };
})();
