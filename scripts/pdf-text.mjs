// Prints the text layer of a PDF page by page, in the order the build reads
// it. Use it to copy quotes and to see how table cells are ordered, so that a
// quote and its "after" anchors match what `npm run build-data` will look up.
//
// Run: npm run pdf-text -- papers/name-2020.pdf        all pages
//      npm run pdf-text -- papers/name-2020.pdf 3      page 3
//      npm run pdf-text -- papers/name-2020.pdf 3-5    pages 3 to 5
//
// Exits with status 2 if the PDF has no usable text layer, as a scan has.

import fs from 'node:fs';
import { readPages } from './lib/pdf.mjs';
import { norm } from './lib/match.mjs';

// Fewer letters and digits per page than this, on average, counts as no text layer.
const MIN_CHARS_PER_PAGE = 200;

const [file, range] = process.argv.slice(2);
const m = /^(\d+)(?:-(\d+))?$/.exec(range ?? '');
if (!file || (range && !m)) {
  console.error('Usage: npm run pdf-text -- papers/<file>.pdf [page | first-last]');
  process.exit(1);
}
if (!fs.existsSync(file)) { console.error(`${file} does not exist.`); process.exit(1); }

const pages = await readPages(file);
const chars = pages.map(items => norm(items.map(it => it.str).join('')).length);
const total = chars.reduce((a, b) => a + b, 0);
if (total < MIN_CHARS_PER_PAGE * pages.length) {
  console.error(`${file} has no usable text layer: ${total} letters and digits on ${pages.length} pages.`);
  console.error('It is probably a scan. Quotes cannot be located in it. Run text recognition (OCR) on it first.');
  process.exit(2);
}

const first = m ? Number(m[1]) : 1, last = m ? Number(m[2] ?? m[1]) : pages.length;
if (first < 1 || last > pages.length || first > last) {
  console.error(`The PDF has ${pages.length} pages. "${range}" is outside them.`);
  process.exit(1);
}
for (let p = first; p <= last; p++) {
  console.log(`=== Page ${p} of ${pages.length} ===`);
  if (!chars[p - 1]) console.log('[no text on this page]');
  else console.log(pages[p - 1].map(it => it.str + (it.hasEOL ? '\n' : '')).join('').trimEnd());
  console.log();
}
