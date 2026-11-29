(function () {
  if (window.top !== window) return;
  const PN = globalThis.PN;
  const MAX_QUOTE = 20000;
  const MIN_SELECTION = 3;
  const store = PN.createStore(chrome.storage.local);

  // ---------- UI (shadow DOM so page CSS cannot touch it) ----------
  const host = document.createElement('div');
  host.setAttribute('data-pn-ui', '');
  host.style.cssText = 'all: initial; position: fixed; z-index: 2147483647; top: 0; left: 0;';
  const ui = host.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet(); // CSSOM, not an inline <style>: page CSP cannot block it
  sheet.replaceSync(`
      * { box-sizing: border-box; font: 13px/1.4 system-ui, sans-serif; }
      button { cursor: pointer; border: 1px solid #ccc; border-radius: 6px; padding: 4px 9px; background: #fff; color: #222; }
      button.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
      button.danger { color: #b91c1c; }
      button.link { border: none; background: none; color: #2563eb; padding: 4px 0; }
      #toggle-btn { position: fixed; right: 14px; bottom: 14px; width: 34px; height: 34px; padding: 0; border-radius: 50%;
                    background: #1f2937; border: 1px solid #1f2937; opacity: .55; box-shadow: 0 1px 4px rgba(0,0,0,.35); }
      #toggle-btn:hover, #toggle-btn.on { opacity: 1; }
      #toggle-btn svg { display: block; width: 22px; height: 22px; margin: auto; }
      #toggle-btn:not(.on) svg { filter: grayscale(1); }
      #toggle-btn.on::after { content: ''; position: absolute; top: -3px; right: -3px; width: 10px; height: 10px;
                              background: #16a34a; border: 2px solid #fff; border-radius: 50%; }
      #page-btn { position: fixed; right: 56px; bottom: 18px; opacity: .6; }
      #page-btn:hover { opacity: 1; }
      #panel { position: fixed; width: 340px; max-height: 80vh; overflow-y: auto; padding: 10px; background: #fff; color: #222;
               border: 1px solid #bbb; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.3); }
      #panel.busy { pointer-events: none; opacity: .7; }
      #panel h4 { margin: 0 0 6px; font-weight: 600; }
      .quote { margin: 0 0 8px; padding-left: 8px; border-left: 3px solid #fcd34d; color: #555; max-height: 4.2em; overflow: hidden; }
      .thought { margin: 6px 0; padding: 6px 8px; background: #f6f8fa; border-radius: 6px; }
      .thought .text { white-space: pre-wrap; }
      .thought .acts { display: flex; gap: 4px; margin-top: 4px; }
      textarea { width: 100%; height: 80px; resize: vertical; padding: 6px; border: 1px solid #ccc; border-radius: 6px; }
      .row { display: flex; gap: 6px; margin-top: 8px; justify-content: flex-end; }
      .row .spacer { flex: 1; }
      #toast { position: fixed; top: 14px; right: 14px; max-width: 340px; padding: 10px 12px;
               background: #b91c1c; color: #fff; border-radius: 8px; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.3); }
  `);
  ui.adoptedStyleSheets = [sheet];
  ui.innerHTML = `
    <button id="toggle-btn" title="Glean" style="display:none">
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <g fill="#fcd34d">
          <ellipse cx="64" cy="27" rx="8" ry="14"/>
          <g transform="translate(64 54)"><rect x="-34" y="-7" width="34" height="14" rx="7" transform="rotate(35)"/><rect x="0" y="-7" width="34" height="14" rx="7" transform="rotate(-35)"/></g>
          <g transform="translate(64 74)"><rect x="-34" y="-7" width="34" height="14" rx="7" transform="rotate(35)"/><rect x="0" y="-7" width="34" height="14" rx="7" transform="rotate(-35)"/></g>
          <g transform="translate(64 94)"><rect x="-34" y="-7" width="34" height="14" rx="7" transform="rotate(35)"/><rect x="0" y="-7" width="34" height="14" rx="7" transform="rotate(-35)"/></g>
        </g>
        <path d="M64 40 V112" stroke="#fde68a" stroke-width="8" stroke-linecap="round"/>
      </svg>
    </button>
    <button id="page-btn" style="display:none">✎ Page note</button>
    <div id="panel" style="display:none"></div>
    <div id="toast" style="display:none"></div>`;
  const $ = id => ui.getElementById(id);
  const toggleBtn = $('toggle-btn'), pageBtn = $('page-btn'), panel = $('panel'), toast = $('toast');
  let enabled = false; // Glean is per page: off until turned on (or the page already has saved work)

  const mk = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  const msgOf = err => (err && err.message ? err.message : String(err));

  function showError(msg) {
    toast.textContent = msg + '  (click to dismiss)';
    toast.style.display = 'block';
  }
  toast.addEventListener('click', () => { toast.style.display = 'none'; });

  // Typing in a note must not trigger the page's own keyboard shortcuts.
  ['keydown', 'keyup', 'keypress', 'input'].forEach(t => ui.addEventListener(t, e => e.stopPropagation()));
  // Buttons must not steal the page selection.
  ui.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('button')) e.preventDefault(); });

  // ---------- Data ----------
  function captureSnapshot() {
    try {
      const clone = document.cloneNode(true);
      clone.querySelectorAll('[data-pn-ui]').forEach(n => n.remove());
      clone.querySelectorAll('mark.pn-hl').forEach(m => m.replaceWith(...m.childNodes));
      const a = new Readability(clone).parse();
      if (!a || !a.content) return null;
      return { title: a.title || document.title, byline: a.byline || null, html: a.content, text: a.textContent || '' };
    } catch (e) {
      return null;
    }
  }

  async function loadOrCreate() {
    let rec = await store.get(location.href);
    if (!rec) rec = PN.newRecord(location.href, document.title, Date.now());
    if (!rec.snapshot) {
      const snap = captureSnapshot();
      if (snap) rec = PN.setSnapshot(rec, snap, Date.now());
    }
    return rec;
  }

  function setMarkTitles(h) {
    const hover = PN.hoverText(h);
    document.querySelectorAll('mark.pn-hl[data-pn-id="' + CSS.escape(h.id) + '"]')
      .forEach(m => { if (hover) m.title = hover; else m.removeAttribute('title'); });
  }

  // ---------- Panel ----------
  // view: {kind:'new', quote} | {kind:'page', initial} | {kind:'highlight', id, quote, thoughts, mode:'list'|'add'|'edit', editId}
  let view = null;
  let anchorRect = null;
  let busy = false;

  const panelOpen = () => panel.style.display !== 'none';

  // An unsaved draft is never discarded by an outside click or a new selection.
  function hasDraft() {
    if (!panelOpen()) return false;
    return [...panel.querySelectorAll('textarea')].some(t => t.value.trim() !== '' && t.value !== t.dataset.initial);
  }

  function closePanel() {
    panel.style.display = 'none';
    panel.replaceChildren();
    view = null;
  }

  // Run a write one at a time; a failure shows an error and leaves the panel (and typed text) untouched.
  async function run(label, fn) {
    if (busy) return;
    busy = true;
    panel.classList.add('busy');
    try {
      await fn();
    } catch (err) {
      showError('Could not ' + label + ': ' + msgOf(err));
    } finally {
      busy = false;
      panel.classList.remove('busy');
    }
  }

  // Other buttons must not rebuild the panel over an unsaved draft.
  function draftBlocks() {
    if (!hasDraft()) return false;
    showError('Save or cancel what you are typing first.');
    return true;
  }

  function editor({ initial = '', placeholder = '', saveLabel = 'Save', onSave, onCancel }) {
    const ta = mk('textarea', { placeholder, value: initial });
    ta.dataset.initial = initial;
    const save = mk('button', { className: 'primary', textContent: saveLabel });
    const cancel = mk('button', { textContent: 'Cancel' });
    save.addEventListener('click', () => onSave(ta.value.trim()));
    cancel.addEventListener('click', onCancel);
    ta.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') save.click(); });
    return { ta, row: mk('div', { className: 'row' }, cancel, save) };
  }

  function render() {
    panel.replaceChildren();
    const v = view;
    panel.append(mk('h4', { textContent: v.kind === 'new' ? 'New highlight' : v.kind === 'page' ? 'Page note' : 'Highlight' }));
    if (v.quote) panel.append(mk('div', { className: 'quote', textContent: v.quote.exact }));
    let focusTa = null;

    if (v.kind === 'new') {
      const e = editor({ placeholder: 'Your thought…', onSave: t => run('save', () => saveNew(t)), onCancel: closePanel });
      panel.append(e.ta, e.row);
      focusTa = e.ta;
    } else if (v.kind === 'page') {
      const e = editor({ initial: v.initial, placeholder: 'Thoughts on this whole page…', onSave: t => run('save', () => savePage(t)), onCancel: closePanel });
      panel.append(e.ta, e.row);
      focusTa = e.ta;
    } else {
      for (const t of v.thoughts) {
        if (v.mode === 'edit' && v.editId === t.id) {
          const e = editor({
            initial: t.text, onSave: text => run('save', () => editThought(t.id, text)),
            onCancel: () => { v.mode = 'list'; v.editId = null; render(); },
          });
          panel.append(e.ta, e.row);
          focusTa = e.ta;
        } else {
          const edit = mk('button', { textContent: 'Edit' });
          const del = mk('button', { className: 'danger', textContent: 'Delete' });
          edit.addEventListener('click', () => { if (draftBlocks()) return; v.mode = 'edit'; v.editId = t.id; render(); });
          del.addEventListener('click', () => { if (draftBlocks()) return; run('delete', () => deleteThought(t.id)); });
          panel.append(mk('div', { className: 'thought' },
            mk('div', { className: 'text', textContent: t.text }), mk('div', { className: 'acts' }, edit, del)));
        }
      }
      const adding = v.thoughts.length === 0 || v.mode === 'add';
      if (adding) {
        const e = editor({
          placeholder: 'Your thought…', saveLabel: v.thoughts.length ? 'Add' : 'Save',
          onSave: text => { if (text) run('save', () => addThought(text)); },
          onCancel: v.thoughts.length ? () => { v.mode = 'list'; render(); } : closePanel,
        });
        panel.append(e.ta, e.row);
        focusTa = e.ta;
      } else if (v.mode !== 'edit') {
        const more = mk('button', { className: 'link', textContent: '+ Add another thought' });
        more.addEventListener('click', () => { if (draftBlocks()) return; v.mode = 'add'; render(); });
        panel.append(more);
      }
      const remove = mk('button', { className: 'danger', textContent: 'Remove highlight' });
      const close = mk('button', { textContent: 'Close' });
      remove.addEventListener('click', () => run('remove', () => removeHighlight()));
      close.addEventListener('click', closePanel);
      panel.append(mk('div', { className: 'row' }, remove, mk('span', { className: 'spacer' }), close));
    }
    position();
    if (focusTa) focusTa.focus({ preventScroll: true });
  }

  function position() {
    const w = 340;
    const r = anchorRect;
    const left = r ? Math.min(Math.max(8, r.left), innerWidth - w - 8) : innerWidth - w - 14;
    let top = r ? r.bottom + 8 : innerHeight - 14;
    panel.style.left = left + 'px';
    panel.style.top = '0px';
    const h = panel.getBoundingClientRect().height;
    if (!r || top + h > innerHeight - 8) top = innerHeight - h - (r ? 8 : 50);
    panel.style.top = Math.max(8, top) + 'px';
  }

  function openPanel(newView, rect) {
    view = newView;
    anchorRect = rect;
    panel.style.display = 'block';
    render();
  }

  // ---------- Panel actions ----------
  async function saveNew(text) {
    const v = view;
    const id = crypto.randomUUID();
    const rec = PN.addHighlight(await loadOrCreate(), { quote: v.quote, text }, Date.now(), id, crypto.randomUUID());
    await store.put(rec);
    // The write succeeded. Painting problems are reported separately so the user never retries a saved note.
    if (view === v) closePanel();
    if (!enabled) return; // turned off meanwhile: saved, and drawn again when the page is switched back on
    try {
      if (!PN.paintHighlight(document.body, rec.highlights.find(h => h.id === id))) {
        showError('Saved, but could not place the highlight on this page.');
      }
      getSelection().removeAllRanges();
    } catch (err) {
      showError('Saved, but could not display the highlight: ' + msgOf(err));
    }
  }

  async function savePage(text) {
    const v = view;
    await store.put(PN.setPageNote(await loadOrCreate(), text, Date.now()));
    if (view === v) closePanel();
  }

  // Read-modify-write on the open highlight from a fresh copy of the record.
  async function changeHighlight(v, op) {
    const rec = await store.get(location.href);
    if (!rec || !rec.highlights.some(h => h.id === v.id)) {
      throw new Error('this highlight no longer exists (removed in another tab?)');
    }
    const next = op(rec, Date.now());
    await store.put(next);
    const h = next.highlights.find(x => x.id === v.id);
    setMarkTitles(h);
    if (view === v) { v.thoughts = h.thoughts; v.mode = 'list'; v.editId = null; render(); }
  }

  // `v` is captured before any await so a write always targets the highlight the user acted on.
  const addThought = text => {
    const v = view;
    return changeHighlight(v, (rec, now) => PN.addThought(rec, v.id, text, now, crypto.randomUUID()));
  };
  const deleteThought = tid => {
    const v = view;
    return changeHighlight(v, (rec, now) => PN.removeThought(rec, v.id, tid, now));
  };
  async function editThought(tid, text) {
    if (!text) throw new Error("a thought can't be empty (use Delete to remove it)");
    const v = view;
    return changeHighlight(v, (rec, now) => PN.updateThought(rec, v.id, tid, text, now));
  }

  async function removeHighlight() {
    const v = view;
    if (v.thoughts.length && !confirm('Remove this highlight and its ' + v.thoughts.length + ' thought(s)?')) return;
    const rec = await store.get(location.href);
    if (rec) await store.put(PN.removeHighlight(rec, v.id, Date.now()));
    PN.unwrapHighlight(document.body, v.id);
    if (view === v) closePanel();
  }

  async function openHighlight(id, rect) {
    try {
      const rec = await store.get(location.href);
      if (!enabled || busy || hasDraft()) return; // something changed while we were reading
      const h = rec && rec.highlights.find(x => x.id === id);
      if (h) openPanel({ kind: 'highlight', id, quote: h.quote, thoughts: h.thoughts, mode: 'list', editId: null }, rect);
    } catch (err) {
      showError('Could not load: ' + msgOf(err));
    }
  }

  // ---------- Page note button ----------
  pageBtn.addEventListener('click', async () => {
    if (hasDraft()) return;
    try {
      const rec = await store.get(location.href);
      if (!enabled || busy || hasDraft()) return;
      openPanel({ kind: 'page', initial: rec ? rec.pageNote : '' }, null);
    } catch (err) {
      showError('Could not load: ' + msgOf(err));
    }
  });

  // ---------- Selecting text opens the panel ----------
  document.addEventListener('mouseup', e => {
    if (!enabled || e.composedPath().includes(host)) return;
    const onMark = !!(e.target.closest && e.target.closest('mark.pn-hl')); // the click handler opens those
    setTimeout(() => {
      if (!enabled) return;
      try {
        const sel = getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount) {
          if (!onMark && panelOpen() && !hasDraft() && !busy) closePanel();
          return;
        }
        if (hasDraft() || busy) return;
        const range = sel.getRangeAt(0);
        const { text, nodes } = PN.pageText(document.body);
        const s = PN.offsetOf(nodes, range.startContainer, range.startOffset, false);
        const en = PN.offsetOf(nodes, range.endContainer, range.endOffset, true);
        if (s == null || en == null || en <= s || text.slice(s, en).trim().length < MIN_SELECTION) return;
        if (en - s > MAX_QUOTE) { showError('Selection too long (max ' + MAX_QUOTE + ' characters).'); return; }
        const rect = range.getBoundingClientRect();
        const mark = [...document.querySelectorAll('mark.pn-hl')].find(m => range.intersectsNode(m));
        if (mark) openHighlight(mark.dataset.pnId, rect);
        else openPanel({ kind: 'new', quote: PN.makeQuote(text, s, en) }, rect);
      } catch (err) {
        showError('Could not read the selection: ' + msgOf(err));
      }
    }, 0);
  });

  // Clicking an existing highlight opens it.
  document.addEventListener('click', e => {
    if (!enabled || e.composedPath().includes(host)) return;
    const mark = e.target.closest && e.target.closest('mark.pn-hl');
    const sel = getSelection();
    if (!mark || (sel && !sel.isCollapsed) || hasDraft() || busy) return;
    openHighlight(mark.dataset.pnId, mark.getBoundingClientRect());
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && panelOpen() && !busy && !hasDraft()) closePanel(); // a draft is never discarded by Esc
  }, true);

  // ---------- Repaint on load ----------
  async function repaint(highlights) {
    return highlights.filter(h => !PN.paintHighlight(document.body, h));
  }

  // `token` is the generation that started this paint; a later on/off makes it stale and it stops.
  let generation = 0;
  async function paintSaved(token) {
    const rec = await store.get(location.href);
    if (token !== generation || !rec || !rec.highlights.length) return;
    let missing = await repaint(rec.highlights);
    for (const delay of [1500, 2500]) { // late-loading content
      if (!missing.length) break;
      await new Promise(r => setTimeout(r, delay));
      if (token !== generation) return;
      missing = await repaint(missing);
    }
  }

  // ---------- Per-page on/off ----------
  function clearMarks() {
    const ids = new Set([...document.querySelectorAll('mark.pn-hl')].map(m => m.dataset.pnId));
    ids.forEach(id => PN.unwrapHighlight(document.body, id));
  }

  async function applyEnabled(on) {
    enabled = on;
    const token = ++generation;
    toggleBtn.classList.toggle('on', on);
    toggleBtn.title = on ? 'Glean is on for this page. Click to turn it off.' : 'Glean is off for this page. Click to turn it on.';
    pageBtn.style.display = on ? 'block' : 'none';
    if (on) {
      try { await paintSaved(token); } catch (err) { showError('Could not load saved highlights: ' + msgOf(err)); }
    } else {
      if (!hasDraft()) closePanel(); // turned off elsewhere: an unsaved draft stays open until saved or cancelled
      clearMarks();
    }
  }

  toggleBtn.addEventListener('click', async () => {
    if (enabled && draftBlocks()) return; // turning off would discard what is being typed
    if (toggleBtn.disabled) return;
    const was = enabled;
    toggleBtn.disabled = true; // a second click while the write is pending would be lost
    try {
      await store.setSetting(location.href, was ? 'off' : 'on');
    } catch (err) {
      showError('Could not save the setting: ' + msgOf(err));
      return;
    } finally {
      toggleBtn.disabled = false;
    }
    if (enabled === was) await applyEnabled(!was); // the storage listener may already have applied it
  });

  // Keep other tabs on the same page in step.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const change = changes['ui:' + PN.normalizeUrl(location.href)];
    if (!change) return;
    const on = change.newValue === 'on';
    if (on !== enabled) applyEnabled(on);
  });

  async function init() {
    document.documentElement.appendChild(host);
    try {
      const [setting, rec] = await Promise.all([store.getSetting(location.href), store.get(location.href)]);
      await applyEnabled(PN.pageEnabled(setting, rec));
    } catch (err) {
      showError('Could not load Glean: ' + msgOf(err));
    } finally {
      toggleBtn.style.display = 'block'; // shown only once the real state is known, so an early click cannot be overwritten
    }
  }
  init();
})();
