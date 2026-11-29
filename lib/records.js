(function () {
  const DROP_PARAMS = /^(utm_.*|fbclid|gclid)$/i;

  function normalizeUrl(url) {
    try {
      const u = new URL(url);
      u.hash = '';
      for (const key of [...u.searchParams.keys()]) {
        if (DROP_PARAMS.test(key)) u.searchParams.delete(key);
      }
      return u.toString();
    } catch (e) {
      return url;
    }
  }

  function newRecord(url, title, now) {
    return {
      url: normalizeUrl(url), title, savedAt: now, updatedAt: now,
      snapshot: null, pageNote: '', highlights: [],
    };
  }

  const touch = (r, now, changes) => ({ ...r, ...changes, updatedAt: now });

  const setSnapshot = (r, snapshot, now) => touch(r, now, { snapshot });
  const setPageNote = (r, note, now) => touch(r, now, { pageNote: note });
  const addHighlight = (r, { quote, text }, now, id, thoughtId) =>
    touch(r, now, {
      highlights: [...r.highlights, {
        id, quote, createdAt: now,
        thoughts: text ? [{ id: thoughtId, text, createdAt: now }] : [],
      }],
    });
  const removeHighlight = (r, id, now) =>
    touch(r, now, { highlights: r.highlights.filter(h => h.id !== id) });

  const mapHighlight = (r, hid, now, fn) =>
    touch(r, now, { highlights: r.highlights.map(h => (h.id === hid ? fn(h) : h)) });
  const addThought = (r, hid, text, now, thoughtId) =>
    mapHighlight(r, hid, now, h => ({ ...h, thoughts: [...h.thoughts, { id: thoughtId, text, createdAt: now }] }));
  const updateThought = (r, hid, thoughtId, text, now) =>
    mapHighlight(r, hid, now, h => ({ ...h, thoughts: h.thoughts.map(t => (t.id === thoughtId ? { ...t, text } : t)) }));
  const removeThought = (r, hid, thoughtId, now) =>
    mapHighlight(r, hid, now, h => ({ ...h, thoughts: h.thoughts.filter(t => t.id !== thoughtId) }));

  const hoverText = h => h.thoughts.map(t => t.text).join('\n\n');

  // Records saved before thoughts existed carry a single `note` per highlight.
  function migrateRecord(r) {
    if (!r.highlights.some(h => !h.thoughts)) return r;
    return {
      ...r,
      highlights: r.highlights.map(h => {
        if (h.thoughts) return h;
        const { note, ...rest } = h;
        return { ...rest, thoughts: note ? [{ id: 'legacy-' + h.id, text: note, createdAt: h.createdAt }] : [] };
      }),
    };
  }

  // Thinkmark is per page. An explicit 'on'/'off' wins; otherwise a page is on only if it already has saved work.
  function pageEnabled(setting, record) {
    if (setting === 'on') return true;
    if (setting === 'off') return false;
    return !!record && (record.highlights.length > 0 || !!record.pageNote);
  }

  function searchRecords(records, query) {
    const q = (query || '').trim().toLowerCase();
    const sorted = [...records].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter(r => {
      const hay = [
        r.title, r.url, r.pageNote, r.snapshot && r.snapshot.text,
        ...r.highlights.flatMap(h => [h.quote.exact, ...h.thoughts.map(t => t.text)]),
      ];
      return hay.some(s => s && s.toLowerCase().includes(q));
    });
  }

  const PN = (globalThis.PN = globalThis.PN || {});
  Object.assign(PN, {
    normalizeUrl, newRecord, setSnapshot, setPageNote, addHighlight, removeHighlight,
    addThought, updateThought, removeThought, hoverText, migrateRecord, pageEnabled, searchRecords,
  });
  if (typeof module !== 'undefined') module.exports = PN;
})();
