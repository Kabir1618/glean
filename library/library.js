(function () {
  const PN = globalThis.PN;
  const store = PN.createStore(chrome.storage.local);
  const $ = id => document.getElementById(id);
  const listEl = $('list'), viewEl = $('view'), countEl = $('count'), searchEl = $('search');
  let records = [];
  let activeUrl = null;

  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  const host = url => { try { return new URL(url).host; } catch (e) { return url; } };
  const fmt = ts => new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

  // Stored HTML came from the open web: strip anything active before showing it.
  function sanitize(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, iframe, object, embed, link, meta, form, base').forEach(n => n.remove());
    for (const n of doc.body.querySelectorAll('*')) {
      for (const attr of [...n.attributes]) {
        const compact = attr.value.replace(/[\u0000-  ]/g, ''); // browsers ignore tabs/newlines inside URLs
        const badUrl = /^(href|src|xlink:href|formaction|action)$/i.test(attr.name) && /^(javascript|data|vbscript):/i.test(compact)
          && !(n.tagName === 'IMG' && /^data:image\//i.test(compact));
        if (/^on/i.test(attr.name) || badUrl || /^(style|srcset)$/i.test(attr.name)) n.removeAttribute(attr.name);
      }
      if (n.tagName === 'A') { n.target = '_blank'; n.rel = 'noopener noreferrer'; }
    }
    return doc.body;
  }

  function renderList() {
    const shown = PN.searchRecords(records, searchEl.value);
    countEl.textContent = shown.length + ' of ' + records.length + ' articles';
    listEl.replaceChildren(...shown.map(r => {
      const li = el('li', { className: r.url === activeUrl ? 'active' : '' },
        el('div', { className: 't', textContent: r.title || r.url }),
        el('div', { className: 'm', textContent: host(r.url) + ' · ' + fmt(r.updatedAt) + ' · ' + r.highlights.length + ' highlights' }));
      li.addEventListener('click', () => { activeUrl = r.url; renderList(); renderArticle(r); });
      return li;
    }));
  }

  function renderArticle(r) {
    const inner = el('div', { className: 'inner' });
    inner.append(
      el('h1', { textContent: r.title || r.url }),
      el('div', { className: 'meta' },
        el('a', { href: r.url, target: '_blank', rel: 'noopener', textContent: r.url }),
        ' · saved ' + fmt(r.savedAt) + (r.snapshot && r.snapshot.byline ? ' · ' + r.snapshot.byline : '')));
    if (r.pageNote) inner.append(el('h2', { textContent: 'Page note' }), el('div', { className: 'pagenote', textContent: r.pageNote }));

    const articleEl = el('div', { id: 'article' });
    const unplaced = new Set();
    if (r.snapshot) {
      articleEl.append(...sanitize(r.snapshot.html).childNodes);
      for (const h of r.highlights) if (!PN.paintHighlight(articleEl, h)) unplaced.add(h.id);
    }

    if (r.highlights.length) {
      const ul = el('ul', { className: 'notes' });
      for (const h of r.highlights) {
        const li = el('li', {}, el('div', { className: 'q', textContent: '“' + h.quote.exact + '”' }));
        for (const t of h.thoughts) li.append(el('div', { className: 'thought', textContent: '• ' + t.text }));
        if (!r.snapshot) li.append(el('div', { className: 'flag', textContent: 'no stored copy' }));
        else if (unplaced.has(h.id)) li.append(el('div', { className: 'flag', textContent: "couldn't re-anchor" }));
        ul.append(li);
      }
      inner.append(el('h2', { textContent: 'Highlights and notes' }), ul);
    }

    if (r.snapshot) inner.append(el('h2', { textContent: 'Stored copy' }), articleEl);
    else inner.append(el('h2', { textContent: 'Stored copy' }), el('p', { className: 'empty', textContent: 'No stored copy (page had no extractable article).' }));

    const del = el('button', { className: 'del', textContent: 'Delete this article' });
    del.addEventListener('click', async () => {
      if (!confirm('Delete "' + (r.title || r.url) + '" and all its notes? This cannot be undone.')) return;
      try {
        await store.remove(r.url);
        await store.setSetting(r.url, 'off'); // open tabs on this page switch off and drop their highlights
        records = records.filter(x => x.url !== r.url);
        activeUrl = null;
        viewEl.replaceChildren(el('p', { className: 'empty', textContent: 'Deleted.' }));
        renderList();
      } catch (err) {
        alert('Could not delete: ' + (err && err.message ? err.message : err));
      }
    });
    inner.append(del);
    viewEl.replaceChildren(inner);
    viewEl.scrollTop = 0;
  }

  async function init() {
    try {
      records = await store.list();
    } catch (err) {
      viewEl.replaceChildren(el('p', { className: 'empty', textContent: 'Could not load library: ' + err.message }));
      return;
    }
    renderList();
  }

  // Keep the list fresh when highlights are saved in other tabs.
  chrome.storage.onChanged.addListener(async (_changes, area) => {
    if (area !== 'local') return;
    try { records = await store.list(); renderList(); } catch (e) { /* keep showing the last list */ }
  });

  searchEl.addEventListener('input', renderList);
  init();
})();
