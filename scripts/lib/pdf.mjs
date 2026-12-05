// Looks up the passages of one source in its PDF and returns them with
// highlight rectangles. Passages that cannot be found are reported, never
// passed on as found.

import fs from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildIndex, locate, rectsFor } from './match.mjs';

// The text items of every page, in the order the PDF stores them.
export async function readPages(pdfPath) {
  const task = getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 });
  const doc = await task.promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) pages.push((await (await doc.getPage(p)).getTextContent()).items);
  await task.destroy();
  return pages;
}

// passages: { id: { page, quote, where?, after? } }
// Returns { pages, located: { id: { page, quote, where, rects } }, missing: [text] }.
export async function locatePassages(pdfPath, passages) {
  const task = getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 });
  const doc = await task.promise;
  const indexes = new Map();
  const pageIndex = async p => {
    if (!indexes.has(p)) indexes.set(p, buildIndex((await (await doc.getPage(p)).getTextContent()).items));
    return indexes.get(p);
  };
  const located = {}, missing = [];
  for (const [id, p] of Object.entries(passages)) {
    if (p.page > doc.numPages) { missing.push(`${id}, p.${p.page} (the PDF has ${doc.numPages} pages): ${p.quote}`); continue; }
    const idx = await pageIndex(p.page);
    const hit = locate(idx, p.quote, p.after ?? []);
    if (!hit) { missing.push(`${id}, p.${p.page}: ${p.quote}`); continue; }
    located[id] = { page: p.page, quote: p.quote, where: p.where ?? `Page ${p.page}`, rects: rectsFor(idx, hit) };
  }
  const pages = doc.numPages;
  await task.destroy();
  return { pages, located, missing };
}
