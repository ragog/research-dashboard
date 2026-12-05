// Builds data/studies.json from the source files in data/sources/.
//
// Each source file holds the coding of one PDF: values, and for each value the
// page and the passage it was taken from. The build locates every passage in
// the PDF and stores highlight rectangles. It fails, listing the passages, if
// any cannot be found, so no value can ship without verifiable evidence.
//
// Run: npm run build-data

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, readSources, SOURCES_DIR } from './lib/build.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = readSources(root);
if (!sources.length) {
  console.error(`No source files in ${SOURCES_DIR}/. See "Adding to the data" in README.md.`);
  process.exit(1);
}
const { data, stats, problems } = await build(root, sources);
if (problems) {
  for (const p of problems) console.error(`${p.file}: ${p.title}\n  ` + p.lines.join('\n  '));
  console.error('\nNothing was written. Fix the source files and run the build again.');
  process.exit(1);
}
// Only data/studies.json is written. data/example.json, the committed made-up
// example the dashboard shows when there is no data, is never read or written here.
fs.writeFileSync(path.join(root, 'data/studies.json'), JSON.stringify(data, null, 1));
const s = stats;
console.log(`${s.records} records from ${s.papers} papers, coded from ${s.sources} ${s.sources === 1 ? 'source' : 'sources'}`);
console.log(`${s.passages} evidence passages located, 0 missing. They are cited ${s.citations} times`);
console.log(`${s.tests} test statistics, ${s.testsBelow01} with p < .01, ${s.testsNotSig} with p >= .05`);
