// Browser script, NOT a Node module. The sandbox server injects it only into practice pages that
// are shown inside the Page preview iframe (Sec-Fetch-Dest: iframe), so tests never see it.
//
// It powers the Inspector: pick an element, get a Playwright locator for it, try out locators
// with live highlighting, and browse the DOM. It talks to the app via postMessage.
//
// The matching rules approximate Playwright's (roles, accessible names, text, labels…). The real
// test run is always the source of truth.
(() => {
  if (window.__pwaInspector || window.parent === window) return;
  window.__pwaInspector = true;

  const SELF = document.currentScript;
  const APP_PORT = SELF?.dataset.appPort;
  const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
  let appOrigin = null;
  const post = (msg) => { if (appOrigin) parent.postMessage({ source: 'pwa-inspector', ...msg }, appOrigin); };

  // ───────────────────────── text & accessibility helpers ─────────────────────────

  const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template', 'head', 'title', 'meta', 'link']);
  const VOID = new Set(['input', 'img', 'br', 'hr', 'meta', 'link', 'area', 'source', 'wbr', 'col', 'embed', 'track']);
  const NAME_FROM_CONTENT = new Set(['button', 'cell', 'checkbox', 'columnheader', 'gridcell', 'heading', 'link',
    'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'radio', 'row', 'rowheader', 'switch', 'tab',
    'tooltip', 'treeitem']);

  // Per-operation cache: role/name/text are computed many times while generating locators.
  let cache = new Map();
  const resetCache = () => { cache = new Map(); };
  function memo(key, el, fn) {
    let m = cache.get(el);
    if (!m) cache.set(el, (m = {}));
    return key in m ? m[key] : (m[key] = fn());
  }

  let host = null; // overlay element, never part of results
  const isOurs = (el) => el === host || el === SELF;

  function hiddenForAria(el) {
    return memo('hidden', el, () => {
      if ((el.localName === 'option' || el.localName === 'optgroup') && el.closest('select, datalist')) {
        return hiddenForAria(el.closest('select, datalist'));
      }
      for (let n = el; n; n = n.parentElement) if (n.getAttribute('aria-hidden') === 'true') return true;
      if (el.checkVisibility) return !el.checkVisibility({ visibilityProperty: true });
      const s = getComputedStyle(el);
      return s.display === 'none' || s.visibility === 'hidden';
    });
  }

  function isVisible(el) {
    if (el.localName === 'option' && el.closest('select')) return isVisible(el.closest('select'));
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  }

  /** Raw text content as Playwright's text engine sees it (input buttons use their value). */
  function elText(el) {
    return memo('text', el, () => {
      if (el.localName === 'input' && /^(button|submit|reset)$/i.test(el.type)) return el.value;
      let out = '';
      for (const c of el.childNodes) {
        if (c.nodeType === 3) out += c.data;
        else if (c.nodeType === 1 && !SKIP_TAGS.has(c.localName) && !isOurs(c)) out += elText(c);
      }
      return out;
    });
  }

  /** Text alternative computed from content (used for accessible names). */
  function accText(node, skip) {
    let out = '';
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { out += c.data; continue; }
      if (c.nodeType !== 1 || c === skip || SKIP_TAGS.has(c.localName) || isOurs(c) || hiddenForAria(c)) continue;
      let t;
      const label = norm(c.getAttribute('aria-label'));
      if (label) t = label;
      else if (c.localName === 'img') t = c.getAttribute('alt') || '';
      else if (/^(input|select|textarea)$/.test(c.localName)) t = c.localName === 'input' && /^(button|submit|reset)$/i.test(c.type) ? c.value : '';
      else t = accText(c, skip);
      out += getComputedStyle(c).display.startsWith('inline') ? t : ` ${t} `;
    }
    return out;
  }

  const byIds = (ids) => ids.split(/\s+/).map((id) => document.getElementById(id)).filter(Boolean);
  const hasExplicitName = (el) => !!(norm(el.getAttribute('aria-label')) || el.getAttribute('aria-labelledby'));

  function roleOf(el) {
    return memo('role', el, () => {
      const explicit = norm(el.getAttribute('role')).split(' ')[0];
      if (explicit) return explicit;
      const tag = el.localName;
      switch (tag) {
        case 'a': case 'area': return el.hasAttribute('href') ? 'link' : null;
        case 'button': return 'button';
        case 'input': {
          const t = (el.getAttribute('type') || 'text').toLowerCase();
          if (t === 'hidden') return null;
          if (['button', 'submit', 'reset', 'image'].includes(t)) return 'button';
          if (t === 'checkbox') return 'checkbox';
          if (t === 'radio') return 'radio';
          if (t === 'range') return 'slider';
          if (t === 'number') return 'spinbutton';
          if (t === 'search') return el.hasAttribute('list') ? 'combobox' : 'searchbox';
          return el.hasAttribute('list') ? 'combobox' : 'textbox';
        }
        case 'textarea': return 'textbox';
        case 'select': return el.multiple || el.size > 1 ? 'listbox' : 'combobox';
        case 'option': return 'option';
        case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': return 'heading';
        case 'img': return el.getAttribute('alt') === '' ? 'presentation' : 'img';
        case 'ul': case 'ol': case 'menu': return 'list';
        case 'li': return 'listitem';
        case 'nav': return 'navigation';
        case 'main': return 'main';
        case 'aside': return 'complementary';
        case 'header': return el.closest('article, aside, main, nav, section') ? null : 'banner';
        case 'footer': return el.closest('article, aside, main, nav, section') ? null : 'contentinfo';
        case 'form': return hasExplicitName(el) ? 'form' : null;
        case 'section': return hasExplicitName(el) ? 'region' : null;
        case 'table': return 'table';
        case 'thead': case 'tbody': case 'tfoot': return 'rowgroup';
        case 'tr': return 'row';
        case 'td': return 'cell';
        case 'th': return el.getAttribute('scope') === 'row' ? 'rowheader' : 'columnheader';
        case 'dialog': return 'dialog';
        case 'article': return 'article';
        case 'p': return 'paragraph';
        case 'hr': return 'separator';
        case 'progress': return 'progressbar';
        case 'output': return 'status';
        case 'fieldset': case 'details': return 'group';
        case 'dl': return 'list';
        case 'strong': return 'strong';
        case 'em': return 'emphasis';
        case 'code': return 'code';
        case 'blockquote': return 'blockquote';
        default: return null;
      }
    });
  }

  function nameOf(el) {
    return memo('name', el, () => {
      const tag = el.localName;
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const t = norm(byIds(labelledBy).map((n) => accText(n)).join(' '));
        if (t) return t;
      }
      const ariaLabel = norm(el.getAttribute('aria-label'));
      if (ariaLabel) return ariaLabel;
      if (tag === 'input' && /^(button|submit|reset)$/i.test(el.type)) {
        return norm(el.value) || (el.type === 'submit' ? 'Submit' : el.type === 'reset' ? 'Reset' : '');
      }
      if (el.labels?.length) {
        const t = norm([...el.labels].map((l) => accText(l, el)).join(' '));
        if (t) return t;
      }
      if (tag === 'img' || tag === 'area' || (tag === 'input' && el.type === 'image')) {
        const alt = norm(el.getAttribute('alt'));
        if (alt) return alt;
      }
      const child = { fieldset: 'legend', table: 'caption', figure: 'figcaption' }[tag];
      if (child) {
        const c = el.querySelector(`:scope > ${child}`);
        const t = c && norm(accText(c));
        if (t) return t;
      }
      if (NAME_FROM_CONTENT.has(roleOf(el))) {
        const t = norm(accText(el));
        if (t) return t;
      }
      const title = norm(el.getAttribute('title'));
      if (title) return title;
      if (tag === 'input' || tag === 'textarea') return norm(el.getAttribute('placeholder'));
      return '';
    });
  }

  function labelTexts(el) {
    return memo('labels', el, () => {
      const out = [];
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) out.push(byIds(labelledBy).map((n) => accText(n)).join(' '));
      if (el.labels) for (const l of el.labels) out.push(accText(l, el));
      const ariaLabel = el.getAttribute('aria-label');
      if (ariaLabel) out.push(ariaLabel);
      return out.map(norm).filter(Boolean);
    });
  }

  const checkedOf = (el) => {
    if (el.localName === 'input' && /^(checkbox|radio)$/.test(el.type)) return el.checked;
    const a = el.getAttribute('aria-checked');
    return a === 'true' ? true : a === 'false' ? false : undefined;
  };
  const levelOf = (el) => Number(el.getAttribute('aria-level')) || Number(/^h([1-6])$/.exec(el.localName)?.[1]) || undefined;

  // ───────────────────────── locator engine ─────────────────────────

  function matcher(value, exact) {
    if (value instanceof RegExp) return (s) => { value.lastIndex = 0; return value.test(norm(s)); };
    const v = norm(value);
    if (exact) return (s) => norm(s) === v;
    const lower = v.toLowerCase();
    return (s) => norm(s).toLowerCase().includes(lower);
  }

  function inDocOrder(arr) {
    const out = [...new Set(arr)].filter((el) => !isOurs(el));
    out.sort((a, b) => (a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return out;
  }

  function descendants(root) {
    if (root.nodeType === 9) return [root.documentElement, ...root.documentElement.querySelectorAll('*')];
    return [...root.querySelectorAll('*')];
  }

  function matchRole(el, role, o) {
    if (roleOf(el) !== role) return false;
    if (!o.includeHidden && hiddenForAria(el)) return false;
    if (o.name !== undefined && !matcher(o.name, o.exact)(nameOf(el))) return false;
    if (o.checked !== undefined && checkedOf(el) !== o.checked) return false;
    if (o.disabled !== undefined && (el.disabled === true || el.getAttribute('aria-disabled') === 'true') !== o.disabled) return false;
    if (o.level !== undefined && levelOf(el) !== o.level) return false;
    if (o.expanded !== undefined && (el.getAttribute('aria-expanded') === 'true') !== o.expanded) return false;
    if (o.pressed !== undefined && (el.getAttribute('aria-pressed') === 'true') !== o.pressed) return false;
    if (o.selected !== undefined && (el.selected === true || el.getAttribute('aria-selected') === 'true') !== o.selected) return false;
    return true;
  }

  // Like Playwright: the smallest element whose text matches (not every ancestor of it).
  function textHit(el, m) {
    if (SKIP_TAGS.has(el.localName) || el.closest('head') || !m(elText(el))) return false;
    for (const c of el.children) if (!SKIP_TAGS.has(c.localName) && m(elText(c))) return false;
    return true;
  }

  function passesFilter(el, o) {
    if (!o) return true;
    if (o.hasText !== undefined && !matcher(o.hasText, false)(elText(el))) return false;
    if (o.hasNotText !== undefined && matcher(o.hasNotText, false)(elText(el))) return false;
    if (o.has && o.has._r([el]).length === 0) return false;
    if (o.hasNot && o.hasNot._r([el]).length > 0) return false;
    if (o.visible !== undefined && isVisible(el) !== o.visible) return false;
    return true;
  }

  function queryPart(root, s) {
    if (s.startsWith('xpath=') || s.startsWith('//') || s.startsWith('..')) {
      const xp = s.startsWith('xpath=') ? s.slice(6) : s;
      const snap = document.evaluate(xp, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      const out = [];
      for (let i = 0; i < snap.snapshotLength; i++) if (snap.snapshotItem(i).nodeType === 1) out.push(snap.snapshotItem(i));
      return out;
    }
    if (s.startsWith('text=')) {
      const raw = s.slice(5);
      const quoted = /^(["']).*\1$/.test(raw);
      const m = matcher(quoted ? raw.slice(1, -1) : raw, quoted);
      return descendants(root).filter((el) => textHit(el, m));
    }
    if (s.startsWith('css=')) s = s.slice(4);
    if (/^(internal:|role=|id=|data-testid=)/.test(s)) throw new Error(`The inspector can't evaluate "${s.split('=')[0]}=" selectors. Use getByRole()/getByTestId() instead.`);
    try {
      return [...root.querySelectorAll(s)];
    } catch {
      throw new Error(`Not a valid CSS selector: ${s}. (Playwright-only pseudo-classes like :has-text() aren't supported here.)`);
    }
  }

  class Loc {
    constructor(resolve) { this._r = resolve; }
    _sub(pred) { return new Loc((roots) => inDocOrder(this._r(roots).flatMap((r) => descendants(r).filter(pred)))); }
    getByRole(role, o) { return this._sub((el) => matchRole(el, String(role), o || {})); }
    getByText(text, o) { const m = matcher(text, o?.exact); return this._sub((el) => textHit(el, m)); }
    getByLabel(text, o) { const m = matcher(text, o?.exact); return this._sub((el) => labelTexts(el).some(m)); }
    getByPlaceholder(text, o) { return this._attr('placeholder', text, o); }
    getByAltText(text, o) { return this._attr('alt', text, o); }
    getByTitle(text, o) { return this._attr('title', text, o); }
    getByTestId(id) {
      const m = id instanceof RegExp ? matcher(id) : (s) => s === String(id);
      return this._sub((el) => el.hasAttribute('data-testid') && m(el.getAttribute('data-testid')));
    }
    _attr(name, text, o) {
      const m = matcher(text, o?.exact);
      return this._sub((el) => el.hasAttribute(name) && m(el.getAttribute(name)));
    }
    locator(sel, o) {
      const loc = sel instanceof Loc
        ? new Loc((roots) => inDocOrder(this._r(roots).flatMap((r) => sel._r([r]))))
        : new Loc((roots) => inDocOrder(this._r(roots).flatMap((r) => {
          let cur = [r];
          for (const part of String(sel).split(/\s+>>\s+/)) cur = inDocOrder(cur.flatMap((x) => queryPart(x, part.trim())));
          return cur;
        })));
      return o ? loc.filter(o) : loc;
    }
    filter(o) { return new Loc((roots) => this._r(roots).filter((el) => passesFilter(el, o))); }
    first() { return this.nth(0); }
    last() { return this.nth(-1); }
    nth(i) {
      return new Loc((roots) => {
        const all = this._r(roots);
        const el = all[i < 0 ? all.length + Number(i) : Number(i)];
        return el ? [el] : [];
      });
    }
    and(other) { return new Loc((roots) => { const b = new Set(other._r(roots)); return this._r(roots).filter((x) => b.has(x)); }); }
    or(other) { return new Loc((roots) => inDocOrder([...this._r(roots), ...other._r(roots)])); }
    frameLocator() { throw new Error('Frames are not supported in the inspector.'); }
  }
  // So pasting a whole line like `await page.getByRole('button').click();` still works.
  for (const action of ['click', 'dblclick', 'fill', 'press', 'pressSequentially', 'type', 'check', 'uncheck', 'setChecked',
    'selectOption', 'hover', 'focus', 'blur', 'clear', 'tap', 'textContent', 'innerText', 'innerHTML', 'inputValue',
    'getAttribute', 'isVisible', 'isHidden', 'isChecked', 'isEnabled', 'isDisabled', 'isEditable', 'count', 'all',
    'allTextContents', 'allInnerTexts', 'waitFor', 'scrollIntoViewIfNeeded', 'boundingBox', 'screenshot', 'evaluate',
    'setInputFiles', 'dragTo', 'highlight', 'dispatchEvent']) {
    Loc.prototype[action] = function () { return this; };
  }

  const PAGE = new Loc((roots) => roots);
  const expectShim = (loc) => {
    const p = new Proxy(function () {}, { get: () => p, apply: () => loc });
    return p;
  };
  const EXPECT = new Proxy(expectShim, { get: () => expectShim });

  const compiled = new Map();
  function compile(expr) {
    let src = expr.trim().replace(/;+\s*$/, '').replace(/^await\s+/, '');
    if (/^(getBy\w+|locator|frameLocator)\s*\(/.test(src)) src = 'page.' + src;
    let fn = compiled.get(src);
    if (!fn) {
      if (compiled.size > 300) compiled.clear();
      fn = new Function('page', 'expect', `"use strict"; return (${src}\n);`);
      compiled.set(src, fn);
    }
    const loc = fn(PAGE, EXPECT);
    if (!(loc instanceof Loc) || loc === PAGE) {
      throw new Error("That isn't a locator. Try something like page.getByRole('button', { name: 'Save' })");
    }
    return loc;
  }
  const resolve = (code, roots = [document]) => { try { return compile(code)._r(roots); } catch { return null; } };

  // ───────────────────────── locator generation ─────────────────────────

  const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";

  function cssPath(el) {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.documentElement; n = n.parentElement) {
      if (n.id && /^[A-Za-z][\w-]*$/.test(n.id)) { parts.unshift('#' + n.id); break; }
      let part = n.localName;
      const sameTag = n.parentElement ? [...n.parentElement.children].filter((c) => c.localName === n.localName) : [];
      if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(n) + 1})`;
      parts.unshift(part);
      if (n.localName === 'body') break;
    }
    return parts.join(' > ');
  }

  /** Ways to find `el` on its own, best first. Codes are relative ("getByRole(...)"). */
  function selfCandidates(el) {
    const out = [];
    const add = (code, score) => out.push({ code, score });
    const short = (s) => s && s.length <= 80;

    const testId = el.getAttribute('data-testid');
    if (testId) add(`getByTestId(${q(testId)})`, 1);

    const role = roleOf(el);
    if (role && !['presentation', 'none', 'generic'].includes(role) && !hiddenForAria(el)) {
      const name = nameOf(el);
      if (short(name)) {
        add(`getByRole(${q(role)}, { name: ${q(name)} })`, 2);
        add(`getByRole(${q(role)}, { name: ${q(name)}, exact: true })`, 2.2);
      } else if (!name) add(`getByRole(${q(role)})`, 8);
    }
    const label = labelTexts(el)[0];
    if (short(label)) { add(`getByLabel(${q(label)})`, 3); add(`getByLabel(${q(label)}, { exact: true })`, 3.2); }
    for (const [attr, method] of [['placeholder', 'getByPlaceholder'], ['alt', 'getByAltText']]) {
      const v = norm(el.getAttribute(attr));
      if (short(v)) { add(`${method}(${q(v)})`, 4); add(`${method}(${q(v)}, { exact: true })`, 4.2); }
    }
    const text = norm(elText(el));
    if (text && text.length <= 60 && !['html', 'body'].includes(el.localName)) {
      add(`getByText(${q(text)})`, 5);
      add(`getByText(${q(text)}, { exact: true })`, 5.2);
    }
    const title = norm(el.getAttribute('title'));
    if (short(title)) add(`getByTitle(${q(title)})`, 6);
    if (el.id && /^[A-Za-z][\w-]*$/.test(el.id)) add(`locator(${q('#' + el.id)})`, 7);
    add(`locator(${q(cssPath(el))})`, 10);
    return out;
  }

  const uniqueIn = (code, el, roots) => { const m = resolve(code, roots); return !!m && m.length === 1 && m[0] === el; };

  function distinctTexts(el) {
    const out = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n && out.length < 6; n = walker.nextNode()) {
      if (SKIP_TAGS.has(n.parentElement?.localName)) continue;
      const t = norm(n.data);
      if (t.length >= 2 && t.length <= 40 && !out.includes(t)) out.push(t);
    }
    return out;
  }

  /** A unique locator for a container, used to scope a locator for something inside it. */
  function scopeFor(a) {
    const own = selfCandidates(a).filter((c) => c.score < 5).find((c) => uniqueIn('page.' + c.code, a));
    if (own) return own;
    const role = roleOf(a);
    let base = null; let score = 3;
    if (role && !['presentation', 'none', 'generic', 'paragraph'].includes(role)) base = `getByRole(${q(role)})`;
    else if (a.classList.length && /^[A-Za-z][\w-]*$/.test(a.classList[0])) { base = `locator(${q(a.localName + '.' + a.classList[0])})`; score = 4.5; }
    if (!base) return null;
    for (const t of distinctTexts(a)) {
      const code = `${base}.filter({ hasText: ${q(t)} })`;
      if (uniqueIn('page.' + code, a)) return { code, score };
    }
    return null;
  }

  function generate(el) {
    const doc = [document];
    const cands = selfCandidates(el).map((c) => ({ ...c, matches: resolve('page.' + c.code, doc) || [] }));
    const hits = cands.filter((c) => c.matches.includes(el)).sort((a, b) => a.score - b.score);
    const unique = hits.filter((c) => c.matches.length === 1);

    // Alternatives shown to the learner: skip the ", exact: true" twin when it changes nothing.
    const alternatives = [];
    for (const c of hits) {
      const code = 'page.' + c.code;
      if (c.code.includes('exact: true')) {
        const loose = hits.find((h) => h.code === c.code.replace(', exact: true', '').replace('{ exact: true }', '').replace(/, \)$/, ')'));
        if (loose && loose.matches.length === c.matches.length) continue;
      }
      if (!alternatives.some((x) => x.code === code)) alternatives.push({ code, count: c.matches.length });
    }

    let best = unique[0] ? { code: 'page.' + unique[0].code, score: unique[0].score } : null;
    if (!best || best.score >= 5) {
      // Scope it inside a uniquely identifiable ancestor, e.g. a list item that contains a product name.
      let a = el.parentElement;
      for (let depth = 0; a && a !== document.body && depth < 6; depth++, a = a.parentElement) {
        const inner = selfCandidates(el).filter((c) => c.score < 7).find((c) => uniqueIn('page.' + c.code, el, [a]));
        if (!inner) continue;
        const scope = scopeFor(a);
        if (!scope) continue;
        const code = `page.${scope.code}.${inner.code}`;
        const score = scope.score + inner.score + depth * 0.1;
        if ((!best || score < best.score) && uniqueIn(code, el)) best = { code, score };
      }
    }
    if (!best && hits[0]) {
      const i = hits[0].matches.indexOf(el);
      best = { code: `page.${hits[0].code}.${i === 0 ? 'first()' : `nth(${i})`}`, score: 99 };
    }
    return { locator: best ? best.code : `page.locator(${q(cssPath(el))})`, alternatives: alternatives.slice(0, 8) };
  }

  function describe(el) {
    const role = roleOf(el);
    const name = role ? nameOf(el) : '';
    const text = norm(elText(el)).slice(0, 50);
    const label = role && name ? `${role} "${name.slice(0, 60)}"` : `<${el.localName}>${text ? ' ' + text : ''}`;
    // Add context so identical matches ("Add to cart" ×6) can be told apart.
    let a = el.parentElement;
    for (let i = 0; a && a !== document.body && i < 4; i++, a = a.parentElement) {
      const t = distinctTexts(a).find((x) => x !== name && x !== text);
      if (t) return `${label}  · in "${t}"`;
    }
    return label;
  }

  function details(el) {
    const r = el.getBoundingClientRect();
    return {
      tag: el.localName,
      role: roleOf(el) || '',
      name: nameOf(el),
      text: norm(elText(el)).slice(0, 200),
      visible: isVisible(el),
      size: `${Math.round(r.width)}×${Math.round(r.height)}`,
      attrs: [...el.attributes].filter((a) => a.name !== 'style').slice(0, 14).map((a) => [a.name, a.value.slice(0, 160)]),
    };
  }

  // ───────────────────────── node ids & DOM tree ─────────────────────────

  const ids = new WeakMap();
  const byId = new Map();
  let nextId = 1;
  function idOf(el) {
    let id = ids.get(el);
    if (!id) { id = nextId++; ids.set(el, id); }
    byId.set(id, el);
    return id;
  }

  function serialize(el) {
    const kids = [];
    for (const c of el.childNodes) {
      if (c.nodeType === 1) {
        if (c.localName === 'script' || c.localName === 'style' || isOurs(c)) continue;
        kids.push(serialize(c));
      } else if (c.nodeType === 3) {
        const t = norm(c.data);
        if (t) kids.push({ t: t.length > 90 ? t.slice(0, 89) + '…' : t });
      }
    }
    const attrs = [...el.attributes].filter((a) => a.name !== 'style')
      .map((a) => [a.name, a.value.length > 60 ? a.value.slice(0, 59) + '…' : a.value]);
    return { id: idOf(el), tag: el.localName, a: attrs, k: kids, v: VOID.has(el.localName) ? 1 : 0, h: hiddenForAria(el) ? 1 : 0 };
  }

  const pathTo = (el) => { const out = []; for (let n = el; n && n !== document.documentElement; n = n.parentElement) out.unshift(idOf(n)); return out; };

  // ───────────────────────── overlay ─────────────────────────

  let layer = null;
  let hoverEl = null;
  let hoverLabel = '';
  let matchEls = [];
  let raf = 0;

  function ensureOverlay() {
    if (host?.isConnected) return;
    host = document.createElement('pwa-inspector-overlay');
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;display:block;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      .b { position: fixed; box-sizing: border-box; pointer-events: none; }
      .m { outline: 2px solid #45ba4b; background: rgba(69,186,75,.16); }
      .m.many { outline-color: #e3b341; background: rgba(227,179,65,.16); }
      .h { background: rgba(111,168,220,.38); outline: 1px solid rgba(70,130,220,.9); }
      .n { position: fixed; font: 600 10px/14px ui-monospace, Consolas, monospace; padding: 0 4px; border-radius: 3px;
           background: #e3b341; color: #1b1500; }
      .tip { position: fixed; max-width: min(560px, calc(100vw - 16px)); font: 12px/1.45 ui-monospace, "Cascadia Code", Consolas, monospace;
             background: #1c202b; color: #e6e8ee; border: 1px solid #39404f; border-radius: 6px; padding: 4px 8px;
             box-shadow: 0 6px 18px rgba(0,0,0,.35); white-space: pre-wrap; word-break: break-word; }
      .tip i { color: #9aa3b2; font-style: normal; }
    </style><div id="layer"></div>`;
    layer = root.getElementById('layer');
    document.documentElement.appendChild(host);
  }

  function box(el, cls) {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    const d = document.createElement('div');
    d.className = 'b ' + cls;
    d.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;`;
    layer.appendChild(d);
    return r;
  }

  function draw() {
    raf = 0;
    if (!hoverEl && !matchEls.length) { if (layer) layer.textContent = ''; return; }
    ensureOverlay();
    layer.textContent = '';
    const many = matchEls.length > 1;
    matchEls.forEach((el, i) => {
      if (!el.isConnected) return;
      const r = box(el, many ? 'm many' : 'm');
      if (r && many) {
        const n = document.createElement('div');
        n.className = 'n';
        n.textContent = String(i);
        n.style.cssText = `left:${Math.max(0, r.left)}px;top:${Math.max(0, r.top - 14)}px;`;
        layer.appendChild(n);
      }
    });
    if (hoverEl?.isConnected) {
      const r = box(hoverEl, 'h') || hoverEl.getBoundingClientRect();
      const tip = document.createElement('div');
      tip.className = 'tip';
      tip.innerHTML = '';
      tip.append(hoverLabel);
      const meta = document.createElement('i');
      meta.textContent = `  ${Math.round(r.width)}×${Math.round(r.height)}`;
      tip.append(meta);
      layer.appendChild(tip);
      const th = tip.offsetHeight;
      const below = r.bottom + 6 + th < innerHeight;
      tip.style.left = Math.max(4, Math.min(r.left, innerWidth - tip.offsetWidth - 4)) + 'px';
      tip.style.top = (below ? r.bottom + 6 : Math.max(4, r.top - th - 6)) + 'px';
    }
    raf = requestAnimationFrame(draw); // keep boxes glued to elements while scrolling/animating
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };

  // ───────────────────────── picking ─────────────────────────

  let picking = false;
  let prevCursor = '';

  function setPicking(on) {
    if (picking === on) return;
    picking = on;
    if (on) { prevCursor = document.documentElement.style.cursor; document.documentElement.style.cursor = 'crosshair'; }
    else { document.documentElement.style.cursor = prevCursor; hoverEl = null; kick(); }
    post({ type: 'pickMode', on });
  }

  function setHover(el) {
    if (el === hoverEl) return;
    hoverEl = el;
    if (el) { resetCache(); hoverLabel = generate(el).locator; }
    kick();
  }

  function select(el) {
    resetCache();
    const g = generate(el);
    hoverEl = null;
    kick();
    post({ type: 'picked', id: idOf(el), path: pathTo(el), locator: g.locator, alternatives: g.alternatives, details: details(el) });
  }

  const block = (e) => { if (!picking) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  const targetOf = (e) => (e.target?.nodeType === 1 ? e.target : e.target?.parentElement);
  window.addEventListener('pointermove', (e) => { if (picking) setHover(targetOf(e)); }, true);
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick', 'contextmenu', 'auxclick', 'submit']) {
    window.addEventListener(type, block, true);
  }
  window.addEventListener('click', (e) => {
    if (!picking) return;
    block(e);
    const el = targetOf(e);
    setPicking(false);
    if (el) select(el);
  }, true);
  window.addEventListener('keydown', (e) => { if (picking && e.key === 'Escape') { block(e); setPicking(false); } }, true);
  document.documentElement.addEventListener('mouseleave', () => { if (picking) setHover(null); });

  // ───────────────────────── evaluate & sync ─────────────────────────

  let lastExpr = '';
  let treeOn = false;

  function evaluate(expr) {
    resetCache();
    if (!expr.trim()) { matchEls = []; kick(); return post({ type: 'eval', expr, empty: true }); }
    try {
      const els = compile(expr)._r([document]);
      matchEls = els;
      kick();
      post({
        type: 'eval', expr, ok: true, count: els.length, visible: els.filter(isVisible).length,
        matches: els.slice(0, 50).map((el) => ({ id: idOf(el), label: describe(el) })),
      });
    } catch (err) {
      matchEls = [];
      kick();
      post({ type: 'eval', expr, ok: false, error: String(err?.message || err) });
    }
  }

  function sendTree() { resetCache(); post({ type: 'tree', root: serialize(document.body) }); }

  let domTimer = 0;
  new MutationObserver(() => {
    if (!treeOn && !lastExpr) return;
    clearTimeout(domTimer);
    domTimer = setTimeout(() => { if (treeOn) sendTree(); if (lastExpr) evaluate(lastExpr); }, 200);
  }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent) return;
    const d = e.data;
    if (!d || d.target !== 'pwa-inspector') return;
    let origin;
    try { origin = new URL(e.origin); } catch { return; }
    if (!LOOPBACK.has(origin.hostname) || origin.port !== String(APP_PORT)) return;
    appOrigin = e.origin;

    switch (d.cmd) {
      case 'hello':
        post({ type: 'ready', path: location.pathname + location.search + location.hash, title: document.title });
        break;
      case 'pick': setPicking(!!d.on); break;
      case 'eval': lastExpr = String(d.expr || ''); evaluate(lastExpr); break;
      case 'tree': treeOn = !!d.on; if (treeOn) sendTree(); break;
      case 'hoverNode': {
        const el = d.id ? byId.get(d.id) : null;
        setHover(el?.isConnected ? el : null);
        break;
      }
      case 'selectNode': {
        const el = byId.get(d.id);
        if (el?.isConnected) { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); select(el); }
        break;
      }
      case 'off':
        setPicking(false);
        treeOn = false;
        lastExpr = '';
        matchEls = [];
        hoverEl = null;
        kick();
        break;
    }
  });
})();
