(function () {
  function makeQuote(text, start, end, ctx = 32) {
    return {
      exact: text.slice(start, end),
      prefix: text.slice(Math.max(0, start - ctx), start),
      suffix: text.slice(end, end + ctx),
    };
  }

  function commonSuffixLen(a, b) {
    let n = 0;
    while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
    return n;
  }

  function commonPrefixLen(a, b) {
    let n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
  }

  function findQuote(text, quote) {
    const { exact, prefix, suffix } = quote;
    if (!exact) return null;
    const starts = [];
    for (let i = text.indexOf(exact); i !== -1; i = text.indexOf(exact, i + 1)) starts.push(i);
    if (starts.length === 0) return null;
    let best = starts[0];
    let bestScore = -1;
    for (const s of starts) {
      const before = text.slice(Math.max(0, s - prefix.length), s);
      const after = text.slice(s + exact.length, s + exact.length + suffix.length);
      const score = commonSuffixLen(prefix, before) + commonPrefixLen(suffix, after);
      if (score > bestScore) { best = s; bestScore = score; }
    }
    return { start: best, end: best + exact.length };
  }

  const PN = (globalThis.PN = globalThis.PN || {});
  Object.assign(PN, { makeQuote, findQuote });
  if (typeof module !== 'undefined') module.exports = PN;
})();
