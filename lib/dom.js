// DOM helpers shared by the content script and the library page.
// Browser only (needs document, NodeFilter). Not unit-tested: verified manually in Brave.
(function () {
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA']);

  // Concatenated text of all visible-ish text nodes under root, with each node's start offset.
  function pageText(root) {
    const nodes = [];
    let text = '';
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        for (let p = n.parentNode; p; p = p.parentNode) {
          if (p.nodeType === 1 && (SKIP.has(p.nodeName) || p.hasAttribute('data-pn-ui'))) {
            return NodeFilter.FILTER_REJECT;
          }
          if (p === root) break;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      nodes.push({ node: n, start: text.length });
      text += n.data;
    }
    return { text, nodes };
  }

  // Convert a DOM boundary point to an offset in pageText(). null if it cannot be mapped.
  function offsetOf(nodes, container, offset, isEnd) {
    if (container.nodeType === 3) {
      const e = nodes.find(x => x.node === container);
      return e ? e.start + offset : null;
    }
    const pt = container.ownerDocument.createRange();
    pt.setStart(container, offset);
    pt.collapse(true);
    if (!isEnd) {
      const e = nodes.find(x => pt.comparePoint(x.node, 0) >= 0);
      return e ? e.start : null;
    }
    let last = null;
    for (const x of nodes) if (pt.comparePoint(x.node, x.node.length) <= 0) last = x;
    return last ? last.start + last.node.length : null;
  }

  // Wrap the quoted text in <mark class="pn-hl" data-pn-id>. Returns false if it cannot be placed.
  function paintHighlight(root, h) {
    const doc = root.ownerDocument;
    if (root.querySelector('[data-pn-id="' + CSS.escape(h.id) + '"]')) return true;
    const { text, nodes } = pageText(root);
    const hit = globalThis.PN.findQuote(text, h.quote);
    if (!hit) return false;
    const overlaps = nodes.filter(e => e.start < hit.end && e.start + e.node.length > hit.start);
    for (const e of overlaps) {
      const from = Math.max(hit.start, e.start) - e.start;
      const to = Math.min(hit.end, e.start + e.node.length) - e.start;
      if (!e.node.data.slice(from, to).trim()) continue;
      const mid = from > 0 ? e.node.splitText(from) : e.node;
      if (to - from < mid.length) mid.splitText(to - from);
      const mark = doc.createElement('mark');
      mark.className = 'pn-hl';
      mark.dataset.pnId = h.id;
      const hover = globalThis.PN.hoverText(h);
      if (hover) mark.title = hover;
      mid.parentNode.insertBefore(mark, mid);
      mark.appendChild(mid);
    }
    return true;
  }

  function unwrapHighlight(root, id) {
    for (const mark of root.querySelectorAll('mark.pn-hl[data-pn-id="' + CSS.escape(id) + '"]')) {
      const parent = mark.parentNode;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
      parent.normalize();
    }
  }

  const PN = (globalThis.PN = globalThis.PN || {});
  Object.assign(PN, { pageText, offsetOf, paintHighlight, unwrapHighlight });
})();
