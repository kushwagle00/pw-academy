/* PW Academy — front end. Plain JS, no build step. */
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const store = {
    get(key) { try { return localStorage.getItem('pwa:' + key); } catch { return null; } },
    set(key, val) { try { localStorage.setItem('pwa:' + key, val); } catch {} },
    del(key) { try { localStorage.removeItem('pwa:' + key); } catch {} },
  };

  const LANG_IDS = ['ts', 'python', 'csharp'];
  const savedLang = store.get('lang');

  const state = {
    chapters: [],
    lessons: [],
    sandboxUrl: '',
    progress: { completed: {} },
    current: null,
    editor: null,
    model: null,
    models: {}, // lang -> Monaco model
    monaco: null,
    running: false,
    lastResult: {}, // "lang:lessonId" -> result
    decorations: null,
    lang: LANG_IDS.includes(savedLang) ? savedLang : 'ts',
    langs: [], // [{ id, label, file, monaco, runner }]
  };

  // Everything learner-specific is kept per language. TypeScript keeps the original unprefixed
  // keys, so progress and drafts from before languages existed still count.
  const langInfo = (lang = state.lang) => state.langs.find((l) => l.id === lang) || { id: lang, label: lang, file: 'lesson.spec.ts', monaco: 'typescript', runner: 'Playwright Test' };
  const keyFor = (id, lang = state.lang) => (lang === 'ts' ? id : `${lang}:${id}`);
  const draftKey = (id, lang = state.lang) => 'draft:' + keyFor(id, lang);

  // ───────────────────────────── boot ─────────────────────────────

  async function boot() {
    const [data, progress] = await Promise.all([
      fetch('/api/lessons?lang=' + state.lang).then((r) => r.json()),
      fetch('/api/progress').then((r) => r.json()),
    ]);
    state.chapters = data.chapters;
    state.lessons = data.lessons;
    state.langs = data.langs;
    state.lang = data.lang;
    state.sandboxUrl = data.sandboxUrl;
    state.sandboxOrigin = new URL(data.sandboxUrl).origin;
    state.progress = progress;

    $('#url-origin').textContent = state.sandboxUrl;
    await initMonaco();
    wireUi();
    renderLangSwitch();

    const fromHash = location.hash.slice(1);
    const first = state.lessons.find((l) => l.id === fromHash)
      || state.lessons.find((l) => l.id === store.get('last'))
      || state.lessons.find((l) => !l.free && !isDone(l.id))
      || state.lessons[0];
    openLesson(first.id, { replaceHash: true });
  }

  function initMonaco() {
    return new Promise((resolve) => {
      window.require.config({ paths: { vs: '/vs' } });
      window.require(['vs/editor/editor.main'], () => {
        const monaco = window.monaco;
        state.monaco = monaco;
        const ts = monaco.typescript || monaco.languages.typescript;

        ts.typescriptDefaults.setCompilerOptions({
          target: ts.ScriptTarget.ES2020,
          module: ts.ModuleKind.ESNext,
          moduleResolution: ts.ModuleResolutionKind.NodeJs,
          allowNonTsExtensions: true,
          esModuleInterop: true,
          strict: false,
          noEmit: true,
          lib: ['es2022', 'dom'],
        });
        ts.typescriptDefaults.setDiagnosticsOptions({ noSemanticValidation: false, noSyntaxValidation: false });

        monaco.editor.defineTheme('academy', {
          base: 'vs-dark',
          inherit: true,
          rules: [],
          colors: {
            'editor.background': '#0f1115',
            'editor.lineHighlightBackground': '#161922',
            'editorLineNumber.foreground': '#4a5163',
            'editorGutter.background': '#0f1115',
            // Popups (autocomplete, hovers, parameter hints) matched to the app's palette, with readable contrast.
            'editorWidget.background': '#1c202b',
            'editorWidget.border': '#39404f',
            'editorSuggestWidget.background': '#1c202b',
            'editorSuggestWidget.border': '#39404f',
            'editorSuggestWidget.foreground': '#d6dae3',
            'editorSuggestWidget.selectedBackground': '#2b3345',
            'editorSuggestWidget.selectedForeground': '#ffffff',
            'editorSuggestWidget.selectedIconForeground': '#ffffff',
            'editorSuggestWidget.highlightForeground': '#6fd174',
            'editorSuggestWidget.focusHighlightForeground': '#8fe093',
            'editorHoverWidget.background': '#1c202b',
            'editorHoverWidget.border': '#39404f',
            'list.hoverBackground': '#242a38',
            'menu.background': '#1c202b',
            'menu.foreground': '#e6e8ee',
            'menu.border': '#39404f',
            'menu.selectionBackground': '#2b3345',
            'menu.selectionForeground': '#ffffff',
            'menu.separatorBackground': '#39404f',
          },
        });

        registerApiCompletions(monaco);
        state.model = modelFor(state.lang);
        state.editor = monaco.editor.create($('#editor'), {
          model: state.model,
          theme: 'academy',
          fontSize: 13.5,
          fontFamily: 'ui-monospace, "Cascadia Code", "SF Mono", Consolas, monospace',
          minimap: { enabled: false },
          automaticLayout: true,
          scrollBeyondLastLine: false,
          glyphMargin: true,
          padding: { top: 12 },
          renderLineHighlight: 'line',
          fixedOverflowWidgets: true,
          // Roomier autocomplete rows; the full type signature goes in the details pane
          // (Ctrl+Space or the › arrow) instead of being squeezed onto each row.
          suggestFontSize: 13,
          suggestLineHeight: 24,
          suggest: { showInlineDetails: false, insertMode: 'replace' },
          wordBasedSuggestions: 'currentDocument',
          hover: { delay: 250 },
        });
        state.decorations = state.editor.createDecorationsCollection([]);
        state.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => run());

        // Load Playwright types in the background for autocomplete + type checking.
        fetch('/api/types').then((r) => r.json()).then((libs) => {
          for (const lib of libs) ts.typescriptDefaults.addExtraLib(lib.content, lib.path);
        }).catch(() => {});

        resolve();
      });
    });
  }

  // TypeScript gets full IntelliSense from Playwright's type definitions. Python and C# have no
  // language service in the browser, so offer the Playwright API names used in the lessons.
  const API_WORDS = {
    python: {
      method: 'goto reload go_back get_by_role get_by_text get_by_label get_by_placeholder get_by_test_id get_by_alt_text get_by_title locator filter nth and_ or_ click dblclick fill press press_sequentially check uncheck set_checked select_option hover focus clear text_content inner_text input_value get_attribute count all is_visible wait_for route unroute fulfill fetch abort continue_ route_from_har expect_request expect_response expect_popup wait_for_url screenshot set_default_timeout new_context new_page get post put patch delete dispose json text storage_state cookies add_cookies set_offline on once accept dismiss response to_have_title to_have_url to_be_visible to_be_hidden to_have_text to_contain_text to_have_count to_have_value to_be_checked to_be_enabled to_be_disabled to_be_editable to_be_focused to_have_attribute to_have_class to_have_css to_have_id not_to_be_visible not_to_have_url not_to_have_text not_to_be_checked',
      property: 'first last request status ok headers url method post_data_json message value page context browser playwright',
      keyword: 'expect pytest fixture parametrize mark smoke yield autouse scope',
    },
    csharp: {
      method: 'GotoAsync ReloadAsync GetByRole GetByText GetByLabel GetByPlaceholder GetByTestId GetByAltText GetByTitle Locator Filter Nth And Or ClickAsync DblClickAsync FillAsync PressAsync PressSequentiallyAsync CheckAsync UncheckAsync SetCheckedAsync SelectOptionAsync HoverAsync FocusAsync ClearAsync TextContentAsync InnerTextAsync InputValueAsync GetAttributeAsync CountAsync AllAsync IsVisibleAsync WaitForAsync RouteAsync UnrouteAsync FulfillAsync FetchAsync AbortAsync ContinueAsync RouteFromHARAsync RunAndWaitForRequestAsync RunAndWaitForResponseAsync WaitForRequestAsync WaitForResponseAsync WaitForURLAsync ScreenshotAsync NewContextAsync GetAsync PostAsync PutAsync PatchAsync DeleteAsync DisposeAsync JsonAsync TextAsync StorageStateAsync CookiesAsync AddCookiesAsync SetOfflineAsync AcceptAsync DismissAsync ResponseAsync PostDataJSON ToHaveTitleAsync ToHaveURLAsync ToBeVisibleAsync ToBeHiddenAsync ToHaveTextAsync ToContainTextAsync ToHaveCountAsync ToHaveValueAsync ToBeCheckedAsync ToBeEnabledAsync ToBeDisabledAsync ToBeEditableAsync ToBeFocusedAsync ToHaveAttributeAsync ToHaveClassAsync ToHaveCSSAsync ToHaveIdAsync Expect GetProperty TryGetProperty GetString GetInt32 GetDouble GetBoolean GetArrayLength EnumerateArray EnumerateObject Deserialize That EqualTo Contain Multiple',
      property: 'First Last Not Page Context Browser Playwright APIRequest Status Ok Headers Url Method Message ValueKind Name HasText HasNotText Has Exact BaseURL ViewportSize StorageState DataObject Params ExtraHTTPHeaders Json Body Response Dialog Timeout',
      keyword: 'AriaRole Button Link Heading Textbox Checkbox List Listitem Alert Navigation Row Combobox Is Does Assert True JsonValueKind TestContext Parameters PageTest PlaywrightTest TestFixture Test SetUp TearDown OneTimeSetUp TestCase Category',
    },
  };

  function registerApiCompletions(monaco) {
    const K = monaco.languages.CompletionItemKind;
    for (const [lang, groups] of Object.entries(API_WORDS)) {
      const words = [
        ...groups.method.split(' ').map((w) => [w, K.Method]),
        ...groups.property.split(' ').map((w) => [w, K.Property]),
        ...groups.keyword.split(' ').map((w) => [w, K.Keyword]),
      ];
      monaco.languages.registerCompletionItemProvider(lang, {
        triggerCharacters: ['.'],
        provideCompletionItems(model, position) {
          const word = model.getWordUntilPosition(position);
          const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
          return {
            suggestions: words.map(([label, kind]) => ({
              label,
              kind,
              detail: 'Playwright',
              insertText: label,
              range,
            })),
          };
        },
      });
    }
  }

  /** One editor model per language, so each keeps its own syntax highlighting, undo history and file name. */
  function modelFor(lang) {
    if (state.models[lang]) return state.models[lang];
    const info = langInfo(lang);
    const monaco = state.monaco;
    const model = monaco.editor.createModel('', info.monaco, monaco.Uri.parse('file:///' + info.file));
    model.updateOptions({ tabSize: lang === 'ts' ? 2 : 4, insertSpaces: true });
    let timer;
    model.onDidChangeContent(() => {
      if (state.model !== model || !state.current) return;
      const id = state.current.id;
      clearTimeout(timer);
      timer = setTimeout(() => {
        // Skip if the learner has since moved to another lesson or language (that switch saved the draft).
        if (state.model === model && state.current?.id === id && state.lang === lang) store.set(draftKey(id, lang), model.getValue());
      }, 300);
    });
    state.models[lang] = model;
    return model;
  }

  const PLACEHOLDERS = {
    ts: "page.getByRole('button', { name: 'Sign in' })",
    python: 'page.get_by_role("button", name="Sign in")',
    csharp: 'Page.GetByRole(AriaRole.Button, new() { Name = "Sign in" })',
  };

  function renderLangSwitch() {
    document.querySelectorAll('.lang-opt').forEach((b) => {
      const on = b.dataset.lang === state.lang;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    const info = langInfo();
    $('#file-name').textContent = info.file;
    $('.file-tab .dot').style.background = { ts: '#3178c6', python: '#ffd43b', csharp: '#a179dc' }[state.lang];
    document.title = `PW Academy · ${info.label}`;
    $('#insp-insert').title = `Insert at the cursor in ${info.file}`;
    $('#insp-expr').placeholder = PLACEHOLDERS[state.lang];
  }

  async function switchLang(lang) {
    if (lang === state.lang || !LANG_IDS.includes(lang)) return;
    const id = state.current?.id;
    let data;
    try {
      data = await fetch('/api/lessons?lang=' + lang).then((r) => r.json());
    } catch {
      return;
    }
    if (state.current) store.set(draftKey(state.current.id), state.model.getValue());
    state.lang = data.lang;
    state.lessons = data.lessons;
    store.set('lang', state.lang);
    state.decorations.clear();
    state.model = modelFor(state.lang);
    state.editor.setModel(state.model);
    renderLangSwitch();
    // The inspector's expression is shown in the selected language, so convert what's there.
    if (insp.expr.trim()) setExpr(toLangCode(insp.expr));
    if (insp.picked) insp.picked.alternatives.forEach((a) => { a.code = toLangCode(a.code); });
    renderDetails();
    renderStatus();
    state.current = null; // the draft for the old language was saved above
    const target = state.lessons.find((l) => l.id === id) || state.lessons[0];
    openLesson(target.id, { replaceHash: true, keepInspector: true });
  }

  function wireUi() {
    $('#btn-run').addEventListener('click', run);
    $('#btn-reset').addEventListener('click', () => {
      if (!state.current) return;
      if (!confirm('Reset the editor to the starter code? Your current code will be lost.')) return;
      state.model.setValue(state.current.starter);
      store.del(draftKey(state.current.id));
    });

    const langSwitch = $('#lang-switch');
    langSwitch.addEventListener('click', (e) => {
      const b = e.target.closest('.lang-opt');
      if (b) switchLang(b.dataset.lang);
    });
    langSwitch.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const i = LANG_IDS.indexOf(state.lang);
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? LANG_IDS.length - 1
        : (i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + LANG_IDS.length) % LANG_IDS.length;
      switchLang(LANG_IDS[n]).then(() => langSwitch.querySelector(`[data-lang="${LANG_IDS[n]}"]`)?.focus());
    });
    $('#btn-solution').addEventListener('click', () => {
      const l = state.current;
      if (!l?.solution) return;
      if (!confirm('Replace your code with the reference solution?\n\nTip: give it a real try first. You learn far more from a failing test than from a copied one.')) return;
      state.model.setValue(l.solution);
    });

    document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

    $('#url-go').addEventListener('click', () => loadPreview($('#url-path').value));
    $('#url-reload').addEventListener('click', () => loadPreview($('#url-path').value));
    initSplit();
    initInspector();
    $('#url-path').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadPreview(e.target.value); });

    $('#toggle-sidebar').addEventListener('click', () => {
      if (matchMedia('(max-width: 1100px)').matches) document.body.classList.toggle('sidebar-open');
      else document.body.classList.toggle('sidebar-hidden');
    });

    $('#reset-progress').addEventListener('click', async () => {
      if (!confirm('Reset all lesson progress and saved drafts, in every language? This cannot be undone.')) return;
      state.progress = await fetch('/api/progress/reset', { method: 'POST' }).then((r) => r.json());
      for (const l of state.lessons) for (const lang of LANG_IDS) store.del(draftKey(l.id, lang));
      state.lastResult = {};
      state.current = null; // don't save the editor's contents back as a draft
      openLesson(state.lessons[0].id);
    });

    window.addEventListener('hashchange', () => {
      const id = location.hash.slice(1);
      if (id && id !== state.current?.id && state.lessons.some((l) => l.id === id)) openLesson(id, { fromHash: true });
    });

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    });
  }

  // ───────────────────────────── rendering ─────────────────────────────

  const gradedLessons = () => state.lessons.filter((l) => !l.free);
  const isDone = (id) => !!state.progress.completed[keyFor(id)];

  function renderProgress() {
    const graded = gradedLessons();
    const done = graded.filter((l) => isDone(l.id)).length;
    $('#progress-text').textContent = `${done} / ${graded.length} complete`;
    $('#progress-fill').style.width = `${(done / graded.length) * 100}%`;
  }

  function renderNav() {
    let n = 0;
    const html = state.chapters.map((ch) => {
      const items = state.lessons.filter((l) => l.chapter === ch.id);
      if (!items.length) return '';
      return `<div class="chapter-title">${esc(ch.title)}</div>` + items.map((l) => {
        const num = l.free ? '∞' : String(++n);
        const cls = ['lesson-link', isDone(l.id) ? 'done' : '', state.current?.id === l.id ? 'active' : ''].join(' ');
        return `<button class="${cls}" data-id="${l.id}" ${state.current?.id === l.id ? 'aria-current="page"' : ''}>
          <span class="num">${isDone(l.id) ? '✓' : num}</span><span>${esc(l.title)}</span></button>`;
      }).join('');
    }).join('');
    $('#lesson-nav').innerHTML = html;
    $('#lesson-nav').querySelectorAll('.lesson-link').forEach((b) => b.addEventListener('click', () => {
      openLesson(b.dataset.id);
      document.body.classList.remove('sidebar-open');
    }));
  }

  function lessonNumber(lesson) {
    return gradedLessons().findIndex((l) => l.id === lesson.id) + 1;
  }

  function renderLesson() {
    const l = state.current;
    const chapter = state.chapters.find((c) => c.id === l.chapter);
    const idx = state.lessons.indexOf(l);
    const prev = state.lessons[idx - 1];
    const next = state.lessons[idx + 1];
    const reqs = l.free ? [] : [
      l.minTests > 1 ? `${l.minTests}+ passing tests` : 'Tests pass',
      ...l.requirements,
      ...(l.hasMutation ? ['Catches a hidden bug'] : []),
    ];

    $('#lesson').innerHTML = `
      <div class="eyebrow">${l.free ? esc(chapter.title) : `Lesson ${lessonNumber(l)} · ${esc(chapter.title)}`}
        ${isDone(l.id) ? '<span class="done-badge">✓ Completed</span>' : ''}</div>
      <h1>${esc(l.title)}</h1>
      <div class="content">${l.content}</div>
      ${l.task.length ? `
      <div class="task">
        <h2>Your task</h2>
        <ol>${l.task.map((t) => `<li>${t}</li>`).join('')}</ol>
        <div class="page-under-test">Page under test: <a href="#" data-preview="${esc(l.page)}"><code>${esc(l.page)}</code></a></div>
        <div class="reqs">${reqs.map((r) => `<span class="req">${esc(r)}</span>`).join('')}</div>
      </div>` : ''}
      ${l.hints.map((h, i) => `<details class="hint"><summary>Hint ${i + 1}</summary>${h}</details>`).join('')}
      <div class="lesson-nav-btns">
        ${prev ? `<button class="btn ghost" data-go="${prev.id}">← ${esc(prev.title)}</button>` : '<span></span>'}
        ${next ? `<button class="btn ${isDone(l.id) ? 'primary' : 'ghost'}" data-go="${next.id}">${esc(next.title)} →</button>` : ''}
      </div>`;

    $('#lesson').querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => openLesson(b.dataset.go)));
    $('#lesson').querySelectorAll('[data-preview]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      loadPreview(a.dataset.preview);
      showTab('page');
    }));
    $('#lesson').scrollTop = 0;

    // Syntax-highlight code samples with Monaco's colorizer.
    $('#lesson').querySelectorAll('pre[data-lang]').forEach(async (pre) => {
      const lang = pre.dataset.lang || 'typescript';
      const html = await state.monaco.editor.colorize(pre.textContent, lang, { tabSize: lang === 'typescript' ? 2 : 4 });
      pre.innerHTML = `<code>${html}</code>`;
    });
  }

  function openLesson(id, { replaceHash = false, fromHash = false, keepInspector = false } = {}) {
    const lesson = state.lessons.find((l) => l.id === id);
    if (!lesson) return;
    const sameLesson = state.current?.id === id;
    if (state.current && !sameLesson) store.set(draftKey(state.current.id), state.model.getValue());
    const pageChanged = !keepInspector; // a language switch keeps the preview and inspector as they are
    state.current = lesson;
    store.set('last', id);
    if (!fromHash) {
      if (replaceHash) history.replaceState(null, '', '#' + id);
      else history.pushState(null, '', '#' + id);
    }

    const draft = store.get(draftKey(id));
    const saved = state.progress.completed[keyFor(id)]?.code;
    state.model.setValue(draft ?? saved ?? lesson.starter);
    state.decorations.clear();
    $('#btn-solution').hidden = !lesson.solution;

    renderNav();
    renderLesson();
    renderProgress();
    if (pageChanged) {
      resetInspector();
      loadPreview(lesson.page);
    }

    const last = state.lastResult[keyFor(id)];
    if (last) renderResult(last);
    else renderIdle();
    showTab('page');
  }

  /** Draggable divider between the page preview (top) and the editor (bottom). */
  function initSplit() {
    const panel = $('#top-panel');
    const handle = $('#split-handle');
    const work = $('.work');
    const clamp = (px) => Math.max(120, Math.min(px, work.clientHeight - 180));
    const apply = (px) => { panel.style.flexBasis = clamp(px) + 'px'; };

    const saved = Number(store.get('split'));
    if (saved > 0) requestAnimationFrame(() => apply(saved * work.clientHeight));
    const save = () => store.set('split', String(panel.getBoundingClientRect().height / work.clientHeight));

    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      document.body.classList.add('resizing');
      const top = work.getBoundingClientRect().top;
      const move = (ev) => apply(ev.clientY - top);
      const up = () => {
        document.body.classList.remove('resizing');
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        save();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
    });
    handle.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      apply(panel.getBoundingClientRect().height + (e.key === 'ArrowUp' ? -40 : 40));
      save();
    });
    handle.addEventListener('dblclick', () => { panel.style.flexBasis = ''; store.del('split'); });
  }

  function renderIdle() {
    $('#result-dot').hidden = true;
    const l = state.current;
    $('#tab-results').innerHTML = `
      <div class="empty-state">
        Write your test, then press <strong>Run</strong> or <kbd>Ctrl</kbd>+<kbd>Enter</kbd>.<br>
        ${l.free ? 'Playground runs are not graded.' : `Your code runs in a real Chromium browser with ${esc(langInfo().runner)}.`}
      </div>`;
    $('#tab-shots').innerHTML = state.lang === 'csharp'
      ? '<div class="empty-state">Screenshots are captured for TypeScript and Python runs. C# runs report results only.</div>'
      : '<div class="empty-state">Screenshots of each test\'s final page appear here after a run.</div>';
    $('#shot-count').textContent = '';
  }

  function renderRunning() {
    const l = state.current;
    $('#tab-results').innerHTML = `
      <div class="running"><div class="spinner"></div>
        <div>${state.lang === 'csharp' ? 'Compiling, then running' : 'Running'} your tests in Chromium…${l.hasMutation ? '<br><span class="detail" style="color:var(--faint);font-size:12.5px">Also running them against a secretly broken copy of the page.</span>' : ''}</div>
      </div>`;
  }

  function renderResult(r) {
    const l = state.current;
    const idx = state.lessons.indexOf(l);
    const next = state.lessons[idx + 1];
    const secs = (r.durationMs / 1000).toFixed(1);
    $('#result-dot').hidden = false;
    $('#result-dot').classList.toggle('pass', !!r.passed);

    let verdict;
    if (r.error) {
      verdict = `<div class="verdict fail">Something went wrong <span class="meta">${esc(r.error)}</span></div>`;
    } else if (r.free) {
      verdict = r.passed
        ? `<div class="verdict pass">All tests passed <span class="meta">${secs}s</span></div>`
        : `<div class="verdict fail">Tests failed <span class="meta">${secs}s</span></div>`;
    } else if (r.passed) {
      verdict = `<div class="verdict pass"><span>🎉 Lesson complete!</span>
        ${next ? `<button class="btn primary small" data-go="${next.id}">Next: ${esc(next.title)} →</button>` : '<span class="meta">You finished the course!</span>'}</div>`;
    } else {
      verdict = `<div class="verdict fail">Not quite yet <span class="meta">${secs}s</span></div>`;
    }

    const checks = r.free || !r.checks ? '' : `<ul class="checks">${r.checks.map((c) => {
      const cls = c.ok ? 'ok' : c.pending ? 'pending' : 'bad';
      const icon = c.ok ? '✓' : c.pending ? '·' : '✕';
      return `<li class="${cls}"><span class="icon">${icon}</span><div><div>${esc(c.label)}</div>${c.detail ? `<div class="detail">${esc(c.detail)}</div>` : ''}</div></li>`;
    }).join('')}</ul>`;

    // Errors that stop the whole file from running: a compile error, a Python syntax error…
    // Each is a string, or { message, line } when we know where it is.
    const gErrors = (r.globalErrors || []).map((e) => (typeof e === 'string' ? { message: e } : e));
    const globalErrors = gErrors.length
      ? `<div class="section-title">${gErrors.length > 1 ? `Errors (${gErrors.length})` : 'Error'}</div><div class="global-error">${gErrors.map((e) => `
          <div class="gerr">
            ${e.line ? `<button class="btn ghost small goto-line" data-line="${e.line}">Go to line ${e.line}</button>` : ''}
            <pre>${esc(e.message)}</pre>
          </div>`).join('')}</div>`
      : '';

    const tests = (r.tests || []).length ? `<div class="section-title">Tests</div>` + r.tests.map((t) => `
      <div class="test">
        <div class="test-head">
          <span class="st ${t.ok ? 'ok' : t.skipped ? '' : 'bad'}">${t.ok ? '✓' : t.skipped ? '–' : '✕'}</span>
          <span>${esc(t.title)}</span>
          ${(t.tags || []).map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}
          <span class="dur">${t.skipped ? 'skipped' : (t.duration / 1000).toFixed(1) + 's'}</span>
        </div>
        ${(t.annotations || []).length ? `<div class="annotations">${t.annotations.map((a) => `<span><strong>${esc(a.type)}</strong> ${esc(a.description)}</span>`).join('')}</div>` : ''}
        ${(t.steps || []).length ? `<ul class="steps">${renderSteps(t.steps)}</ul>` : ''}
        ${t.errors.map((e) => `
          <div class="err">
            ${e.line ? `<button class="btn ghost small goto-line" data-line="${e.line}">Go to line ${e.line}</button>` : ''}
            <pre>${esc(e.message)}</pre>
            ${e.snippet ? `<pre class="snippet">${esc(e.snippet)}</pre>` : ''}
          </div>`).join('')}
        ${t.logs.trim() ? `<div class="logs"><pre>${esc(t.logs)}</pre></div>` : ''}
      </div>`).join('') : '';

    $('#tab-results').innerHTML = verdict + checks + globalErrors + tests;
    $('#tab-results').querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => openLesson(b.dataset.go)));
    $('#tab-results').querySelectorAll('[data-line]').forEach((b) => b.addEventListener('click', () => gotoLine(Number(b.dataset.line))));

    // Screenshots
    const shots = (r.tests || []).filter((t) => t.screenshot);
    $('#shot-count').textContent = shots.length ? `(${shots.length})` : '';
    $('#tab-shots').innerHTML = shots.length
      ? shots.map((t) => `<div class="shot"><figure><figcaption>${t.ok ? '✓' : '✕'} ${esc(t.title)}: final page</figcaption><img src="${t.screenshot}" alt="Screenshot at the end of ${esc(t.title)}" loading="lazy"></figure></div>`).join('')
      : r.lang === 'csharp'
        ? '<div class="empty-state">Screenshots are captured for TypeScript and Python runs. C# runs report results only.</div>'
        : '<div class="empty-state">No screenshots. Tests that only call the API don\'t open a page.</div>';

    // Highlight failing lines in the editor
    const lines = [...new Set([
      ...(r.tests || []).flatMap((t) => t.errors.map((e) => e.line)),
      ...gErrors.map((e) => e.line),
    ].filter(Boolean))];
    state.decorations.set(lines.map((line) => ({
      range: new state.monaco.Range(line, 1, line, 1),
      options: { isWholeLine: true, className: 'monaco-error-line', glyphMarginClassName: 'monaco-error-glyph' },
    })));
  }

  function renderSteps(steps) {
    return steps.map((s) => `
      <li class="${s.ok ? 'ok' : 'bad'}">
        <span class="step-icon">${s.ok ? '✓' : '✕'}</span>
        <span>${esc(s.title)}</span>
        <span class="dur">${(s.duration / 1000).toFixed(1)}s</span>
      </li>
      ${s.steps?.length ? `<ul class="steps">${renderSteps(s.steps)}</ul>` : ''}`).join('');
  }

  function gotoLine(line) {
    state.editor.revealLineInCenter(line);
    state.editor.setPosition({ lineNumber: line, column: 1 });
    state.editor.focus();
  }

  function showTab(name) {
    document.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    for (const id of ['results', 'page', 'shots']) $('#tab-' + id).hidden = id !== name;
  }

  function loadPreview(p) {
    let pathPart = (p || '/').trim();
    if (!pathPart.startsWith('/')) pathPart = '/' + pathPart;
    $('#url-path').value = pathPart;
    const url = state.sandboxUrl + pathPart;
    $('#url-open').href = url;
    // Only (re)load the iframe if the Page tab could be seen; cheap enough either way.
    $('#page-frame').src = url;
  }

  // ───────────────────────────── inspector ─────────────────────────────
  // The practice page runs on another origin, so an agent script inside it does the DOM work
  // (server/inspector-agent.js) and we talk to it with postMessage.

  const insp = {
    open: store.get('inspector') === '1',
    picking: false,
    expr: '',
    tree: null,
    expanded: new Set(),
    selected: null,
    picked: null,
    lastEval: null,
    itab: 'elements',
    evalTimer: 0,
    hoverId: null,
  };
  const VOID_TAGS = new Set(['input', 'img', 'br', 'hr', 'meta', 'link', 'area', 'source', 'wbr', 'col', 'embed', 'track']);

  function toAgent(cmd, extra = {}) {
    const win = $('#page-frame').contentWindow;
    if (win && state.sandboxOrigin) win.postMessage({ target: 'pwa-inspector', cmd, ...extra }, state.sandboxOrigin);
  }

  function initInspector() {
    $('#page-frame').addEventListener('load', () => {
      insp.tree = null;
      insp.expanded.clear();
      insp.selected = null;
      insp.hoverId = null;
      toAgent('hello');
      syncAgent();
      renderTree();
    });
    window.addEventListener('message', onAgentMessage);

    $('#btn-pick').addEventListener('click', () => setPicking(!insp.picking));
    $('#btn-inspector').addEventListener('click', () => setInspector(!insp.open));
    $('#insp-close').addEventListener('click', () => setInspector(false));
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && insp.picking) setPicking(false); });

    const expr = $('#insp-expr');
    expr.addEventListener('input', () => {
      insp.expr = expr.value;
      clearTimeout(insp.evalTimer);
      insp.evalTimer = setTimeout(evalExpr, 200);
    });
    expr.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        evalExpr();
      }
    });
    $('#insp-copy').addEventListener('click', copyExpr);
    $('#insp-insert').addEventListener('click', insertExpr);

    document.querySelectorAll('.insp-tab').forEach((t) => t.addEventListener('click', () => showInspTab(t.dataset.itab)));

    const tree = $('#insp-elements');
    tree.addEventListener('click', (e) => {
      const row = e.target.closest('.tn[data-id]');
      if (!row) return;
      const id = Number(row.dataset.id);
      if (e.target.closest('.tw')) {
        if (insp.expanded.has(id)) insp.expanded.delete(id); else insp.expanded.add(id);
        renderTree();
        return;
      }
      insp.selected = id;
      toAgent('selectNode', { id });
    });
    tree.addEventListener('dblclick', (e) => {
      const row = e.target.closest('.tn[data-id]');
      if (!row?.querySelector('.tw')) return;
      const id = Number(row.dataset.id);
      if (insp.expanded.has(id)) insp.expanded.delete(id); else insp.expanded.add(id);
      renderTree();
    });
    const hoverFrom = (e) => {
      const id = Number(e.target.closest('[data-id]')?.dataset.id) || null;
      if (id !== insp.hoverId) { insp.hoverId = id; toAgent('hoverNode', { id }); }
    };
    const unhover = () => { if (insp.hoverId) { insp.hoverId = null; toAgent('hoverNode', { id: null }); } };
    tree.addEventListener('mouseover', hoverFrom);
    tree.addEventListener('mouseleave', unhover);

    const det = $('#insp-details');
    det.addEventListener('click', (e) => {
      const alt = e.target.closest('[data-code]');
      if (alt) return setExpr(alt.dataset.code);
      const m = e.target.closest('[data-id]');
      if (m) toAgent('selectNode', { id: Number(m.dataset.id) });
    });
    det.addEventListener('mouseover', (e) => { if (e.target.closest('.match-list')) hoverFrom(e); else unhover(); });
    det.addEventListener('mouseleave', unhover);

    // Side by side with a draggable divider; stacked only when there's really no room.
    const area = $('#page-area');
    const aside = $('#inspector');
    const handle = $('#insp-handle');
    const clampW = (px) => Math.max(240, Math.min(px, area.clientWidth - 220));
    const applyW = (px) => { aside.style.flexBasis = clampW(px) + 'px'; };
    const savedW = Number(store.get('insp-w'));
    new ResizeObserver(() => {
      area.classList.toggle('stack', area.clientWidth < 540);
      area.classList.toggle('narrow', aside.clientWidth < 330);
      if (!area.classList.contains('stack') && aside.style.flexBasis) applyW(parseFloat(aside.style.flexBasis));
    }).observe(area);
    requestAnimationFrame(() => applyW(savedW > 0 ? savedW : Math.min(360, area.clientWidth * 0.45)));
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      document.body.classList.add('resizing-x');
      const right = area.getBoundingClientRect().right;
      const move = (ev) => applyW(right - ev.clientX);
      const up = () => {
        document.body.classList.remove('resizing-x');
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        store.set('insp-w', String(Math.round(aside.getBoundingClientRect().width)));
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
    });
    handle.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      applyW(aside.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 40 : -40));
      store.set('insp-w', String(Math.round(aside.getBoundingClientRect().width)));
    });
    handle.addEventListener('dblclick', () => { store.del('insp-w'); applyW(Math.min(360, area.clientWidth * 0.45)); });

    setInspector(insp.open, { quiet: true });
    renderStatus();
    renderDetails();
  }

  function syncAgent() {
    if (!insp.open) return toAgent('off');
    toAgent('tree', { on: true });
    toAgent('pick', { on: insp.picking });
    evalExpr();
  }

  // The agent in the page speaks JavaScript. Locators are shown (and typed) in the learner's
  // language and converted on the way in and out.
  const NO_REPLY = '\u0000';

  function toLangCode(code) {
    if (state.lang === 'ts' || !code) return code;
    try { return window.LocatorLang.convert(code, state.lang); } catch { return code; }
  }

  function evalExpr() {
    clearTimeout(insp.evalTimer);
    let js = insp.expr;
    if (state.lang !== 'ts' && js.trim()) {
      try {
        js = window.LocatorLang.convert(js, 'ts');
      } catch (err) {
        insp.sentExpr = NO_REPLY;
        toAgent('eval', { expr: '' }); // clear the highlights; its reply is ignored
        insp.lastEval = { ok: false, error: `${err.message} Try something like ${PLACEHOLDERS[state.lang]}` };
        renderStatus();
        renderDetails();
        return;
      }
    }
    insp.sentExpr = js;
    toAgent('eval', { expr: js });
  }

  function setInspector(on, { quiet = false } = {}) {
    insp.open = on;
    store.set('inspector', on ? '1' : '0');
    $('#inspector').hidden = !on;
    $('#insp-handle').hidden = !on;
    $('#btn-inspector').setAttribute('aria-pressed', String(on));
    if (!on) insp.picking = false;
    renderPickButton();
    if (!quiet) syncAgent();
  }

  function setPicking(on) {
    if (on) {
      showTab('page');
      if (!insp.open) setInspector(true);
    }
    insp.picking = on;
    renderPickButton();
    toAgent('pick', { on });
  }

  function renderPickButton() {
    $('#btn-pick').setAttribute('aria-pressed', String(insp.picking));
  }

  function showInspTab(name) {
    insp.itab = name;
    document.querySelectorAll('.insp-tab').forEach((t) => {
      const on = t.dataset.itab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    $('#insp-elements').hidden = name !== 'elements';
    $('#insp-details').hidden = name !== 'details';
  }

  function resetInspector() {
    insp.expr = '';
    insp.picked = null;
    insp.selected = null;
    insp.lastEval = null;
    insp.picking = false;
    $('#insp-expr').value = '';
    renderPickButton();
    renderStatus();
    renderDetails();
  }

  function setExpr(code) {
    insp.expr = code;
    $('#insp-expr').value = code;
    evalExpr();
  }

  function onAgentMessage(e) {
    if (e.source !== $('#page-frame').contentWindow || e.origin !== state.sandboxOrigin) return;
    const d = e.data;
    if (!d || d.source !== 'pwa-inspector') return;
    switch (d.type) {
      case 'ready':
        $('#url-path').value = d.path;
        $('#url-open').href = state.sandboxUrl + d.path;
        break;
      case 'pickMode':
        insp.picking = d.on;
        renderPickButton();
        break;
      case 'picked':
        insp.picked = { ...d, alternatives: d.alternatives.map((a) => ({ ...a, code: toLangCode(a.code) })) };
        insp.selected = d.id;
        for (const id of d.path) insp.expanded.add(id);
        setExpr(toLangCode(d.locator));
        renderTree({ reveal: true });
        renderDetails();
        break;
      case 'eval':
        if (d.expr !== insp.sentExpr) return; // stale
        insp.lastEval = d.empty ? null : d;
        renderStatus();
        renderDetails();
        break;
      case 'tree':
        if (!insp.tree) {
          // First tree for this page: open <body> and its direct children, like browser devtools.
          insp.expanded.add(d.root.id);
          for (const k of d.root.k) if (k.id) insp.expanded.add(k.id);
        }
        insp.tree = d.root;
        renderTree();
        break;
    }
  }

  function renderStatus() {
    const el = $('#insp-status');
    const r = insp.lastEval;
    let cls = '';
    let html;
    if (!insp.expr.trim() || !r) {
      html = 'Click <strong>Pick</strong>, then click anything on the page. Or type a locator above.';
    } else if (!r.ok) {
      cls = 'bad';
      html = '✗ ' + esc(r.error);
    } else if (r.count === 0) {
      cls = 'bad';
      html = '✗ No elements match.';
    } else if (r.count === 1) {
      cls = 'ok';
      html = r.visible ? '✓ 1 element: unique, ready to use.' : '✓ 1 element (currently hidden).';
    } else {
      cls = 'warn';
      const n = {
        ts: ['toHaveCount()', 'filter()', 'exact: true', 'nth()'],
        python: ['to_have_count()', 'filter()', 'exact=True', 'nth()'],
        csharp: ['ToHaveCountAsync()', 'Filter()', 'Exact = true', 'Nth()'],
      }[state.lang];
      html = `⚠ ${r.count} matches${r.visible !== r.count ? ` (${r.visible} visible)` : ''}. OK for <code>${n[0]}</code>; actions need exactly one, so narrow it with <code>${n[1]}</code>, <code>${n[2]}</code> or <code>${n[3]}</code>.`;
    }
    el.className = 'insp-status ' + cls;
    el.innerHTML = html;
    $('#insp-match-count').textContent = r?.ok && r.count > 1 ? String(r.count) : '';
  }

  function renderDetails() {
    const parts = [];
    const r = insp.lastEval;
    if (r?.ok && r.count > 1) {
      parts.push(`<div class="insp-section"><h4>Matches (${r.count})</h4><ul class="match-list">${r.matches.map((m, i) =>
        `<li><button data-id="${m.id}"><span class="i">${i}</span><span>${esc(m.label)}</span></button></li>`).join('')}</ul></div>`);
    }
    const p = insp.picked;
    if (p) {
      if (p.alternatives.length) {
        parts.push(`<div class="insp-section"><h4>Other ways to locate it</h4><ul class="alt-list">${p.alternatives.map((a) =>
          `<li><button data-code="${esc(a.code)}" title="Use this locator"><code>${esc(a.code)}</code><span class="n ${a.count === 1 ? 'one' : ''}">${a.count === 1 ? 'unique' : a.count + ' matches'}</span></button></li>`).join('')}</ul></div>`);
      }
      const d = p.details;
      const rows = [
        ['tag', `<${d.tag}>`],
        ['role', d.role || '(none)'],
        ['name', d.name ? `"${d.name}"` : '(none)'],
        ...(d.text && d.text !== d.name ? [['text', `"${d.text}"`]] : []),
        ['visible', d.visible ? `yes, ${d.size}` : 'no'],
        ...d.attrs.map(([k, v]) => ['@' + k, v === '' ? '(empty)' : v]),
      ];
      parts.push(`<div class="insp-section"><h4>Picked element</h4><dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>`);
    }
    if (!parts.length) {
      parts.push('<div class="insp-empty">Pick an element to see its role, accessible name, attributes and other locators that would find it.</div>');
    }
    parts.push('<div class="insp-note">The inspector mimics Playwright\'s matching rules. Your test run is the final word.</div>');
    $('#insp-details').innerHTML = parts.join('');
  }

  function treeNodeHtml(n, depth) {
    if (n.t !== undefined) return `<div class="tn text" style="--d:${depth}">"${esc(n.t)}"</div>`;
    const kids = n.k;
    const open = insp.expanded.has(n.id);
    const inlineText = kids.length === 1 && kids[0].t !== undefined && kids[0].t.length <= 60;
    const attrs = n.a.map(([k, v]) => ` <span class="an">${esc(k)}</span>${v !== '' ? `=<span class="av">"${esc(v)}"</span>` : ''}`).join('');
    const openTag = `<span class="tg">&lt;${n.tag}</span>${attrs}<span class="tg">&gt;</span>`;
    const closeTag = n.v ? '' : `<span class="tg">&lt;/${n.tag}&gt;</span>`;
    let row;
    if (!kids.length) row = openTag + closeTag;
    else if (inlineText) row = openTag + `<span class="tx">${esc(kids[0].t)}</span>` + closeTag;
    else row = `<span class="tw" aria-hidden="true">${open ? '▾' : '▸'}</span>` + openTag + (open ? '' : `<span class="ell">…</span>${closeTag}`);
    const cls = ['tn', insp.selected === n.id ? 'sel' : '', n.h ? 'dim' : ''].join(' ');
    let html = `<div class="${cls}" data-id="${n.id}" style="--d:${depth}">${row}</div>`;
    if (open && kids.length && !inlineText) {
      html += kids.map((k) => treeNodeHtml(k, depth + 1)).join('');
      html += `<div class="tn close" style="--d:${depth}">${closeTag}</div>`;
    }
    return html;
  }

  function renderTree({ reveal = false } = {}) {
    const el = $('#insp-elements');
    if (!insp.tree) {
      el.innerHTML = '<div class="insp-empty">Loading the page’s elements…</div>';
      return;
    }
    const top = el.scrollTop;
    el.innerHTML = treeNodeHtml(insp.tree, 0);
    el.scrollTop = top;
    if (reveal) el.querySelector('.tn.sel')?.scrollIntoView({ block: 'center' });
  }

  async function copyExpr() {
    const text = insp.expr.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = $('#insp-expr');
      ta.select();
      document.execCommand('copy');
    }
    flashButton($('#insp-copy'), 'Copied ✓');
  }

  function insertExpr() {
    let text = insp.expr.trim().replace(/;+$/, '');
    if (!text || !state.editor) return;
    const ed = state.editor;
    const sel = ed.getSelection();
    const before = state.model.getLineContent(sel.startLineNumber).slice(0, sel.startColumn - 1);
    const root = /^([Pp]age)\./.exec(text)?.[1];
    if (root && new RegExp(`\\b${root}\\.$`).test(before)) text = text.slice(root.length + 1); // already typed "page."
    ed.executeEdits('inspector', [{ range: sel, text, forceMoveMarkers: true }]);
    ed.pushUndoStop();
    ed.focus();
    flashButton($('#insp-insert'), 'Inserted ✓');
  }

  function flashButton(btn, label) {
    const orig = btn.dataset.label || btn.textContent;
    btn.dataset.label = orig;
    btn.textContent = label;
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.textContent = orig; }, 1200);
  }

  // ───────────────────────────── running ─────────────────────────────

  async function run() {
    if (state.running || !state.current) return;
    const lesson = state.current;
    const lang = state.lang;
    state.running = true;
    $('#btn-run').disabled = true;
    state.decorations.clear();
    showTab('results');
    renderRunning();

    let result;
    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lessonId: lesson.id, code: state.model.getValue(), lang }),
      });
      result = await res.json();
      if (!res.ok) result = { error: result.error || 'HTTP ' + res.status, checks: [], tests: [] };
    } catch (err) {
      result = { error: 'Could not reach the server. Is `npm start` still running?', checks: [], tests: [] };
    } finally {
      state.running = false;
      $('#btn-run').disabled = false;
    }

    state.lastResult[keyFor(lesson.id, lang)] = result;
    if (result.progress) state.progress = result.progress;
    if (state.current?.id === lesson.id && state.lang === lang) {
      renderResult(result);
      if (result.passed && !lesson.free) { renderNav(); renderLesson(); }
    }
    renderProgress();
  }

  boot().catch((err) => {
    console.error(err);
    $('#lesson').innerHTML = `<div class="global-error"><pre>Failed to start: ${esc(err.message)}\n\nIs the server running? Try: npm start</pre></div>`;
  });
})();
