// Quote matching against PDF.js text items.
// A quote is located by comparing letters and digits only, so line breaks,
// hyphenation, ligatures and spacing differences do not break the match.

export const norm = s => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

// Build a searchable string for one page plus a map back to the text items.
export function buildIndex(items) {
  let text = '';
  const map = []; // one entry per normalised character: [itemIndex, charIndex]
  items.forEach((it, i) => {
    [...it.str].forEach((ch, ci) => {
      for (const c of norm(ch)) { text += c; map.push([i, ci]); }
    });
  });
  return { text, map, items };
}

// Find `quote` on the page. `after` is an ordered list of anchors that must
// appear first; the search starts after the last one. Returns null if absent.
export function locate(index, quote, after = []) {
  let pos = 0;
  for (const a of after) {
    const i = index.text.indexOf(norm(a), pos);
    if (i < 0) return null;
    pos = i + norm(a).length;
  }
  const q = norm(quote);
  const start = index.text.indexOf(q, pos);
  return start < 0 ? null : { start, end: start + q.length };
}

// Highlight rectangles in PDF points [x, y, w, h], origin bottom-left, one per line.
export function rectsFor(index, { start, end }) {
  const per = new Map(); // item -> [minChar, maxChar]
  for (let k = start; k < end; k++) {
    const [i, ci] = index.map[k];
    const r = per.get(i);
    if (!r) per.set(i, [ci, ci]); else { r[0] = Math.min(r[0], ci); r[1] = Math.max(r[1], ci); }
  }
  const pieces = [];
  for (const [i, [c0, c1]] of per) {
    const it = index.items[i];
    const len = [...it.str].length || 1;
    const h = it.height || Math.hypot(it.transform[2], it.transform[3]);
    const x = it.transform[4] + it.width * (c0 / len);
    const w = it.width * ((c1 + 1 - c0) / len);
    pieces.push({ x, y: it.transform[5], w, h });
  }
  pieces.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const p of pieces) {
    const l = lines.find(l => Math.abs(l.y - p.y) < Math.max(l.h, p.h) * 0.5);
    if (l) { const x2 = Math.max(l.x + l.w, p.x + p.w); l.x = Math.min(l.x, p.x); l.w = x2 - l.x; l.h = Math.max(l.h, p.h); }
    else lines.push({ ...p });
  }
  const r2 = n => Math.round(n * 100) / 100;
  return lines.map(l => [r2(l.x - 1), r2(l.y - l.h * 0.25), r2(l.w + 2), r2(l.h * 1.2)]);
}
