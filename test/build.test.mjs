// Checks the build and its parts. Run with: npm test
//
// Source files and PDFs are the user's own data and are not in git. The tests
// that need them use whatever is in data/sources/ and papers/, and are skipped
// when there is nothing there, as on a fresh clone. The others run everywhere.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { build, readSources } from '../scripts/lib/build.mjs';
import { validateSource } from '../scripts/lib/validate.mjs';
import { buildIndex, locate } from '../scripts/lib/match.mjs';
import { pFromT, pFromF1 } from '../scripts/lib/stats.mjs';
import { fmtP, fmtStat } from '../shared/format.js';
import { FACETS, ABSENT } from '../shared/vocabulary.js';
import { newFilters, applyFilters, facetOptions } from '../shared/filters.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = readSources(root);
const missingPdf = sources.find(s => !s.json?.source?.pdf || !fs.existsSync(path.join(root, s.json.source.pdf)));
const needsPdfs = { skip: !sources.length ? 'no source files' : missingPdf ? `no PDF for ${missingPdf.file} in papers/` : false };

const clone = v => JSON.parse(JSON.stringify(v));
// A copy of the first local source file, for tests that change one.
const anySource = () => clone(sources[0]);

test('npm run build-data succeeds and writes complete data', needsPdfs, () => {
  const run = spawnSync(process.execPath, ['scripts/build-data.mjs'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const data = JSON.parse(fs.readFileSync(path.join(root, 'data/studies.json'), 'utf8'));

  for (const s of sources) {
    assert.equal(data.experiments.filter(e => e.source === s.id).length, s.json.experiments.length, `every coded experiment of ${s.id} is in the output`);
  }
  assert.equal(new Set(data.experiments.map(e => e.id)).size, data.experiments.length, 'experiment ids are unique');

  const sourceIds = new Set(data.sources.map(s => s.id));
  for (const [id, p] of Object.entries(data.passages)) {
    assert.ok(sourceIds.has(p.source), `${id} names a known source`);
    assert.ok(p.rects.length > 0, `${id} has highlight rectangles`);
    assert.ok(p.quote && Number.isInteger(p.page), `${id} has a page and a quote`);
  }
  const cited = new Set();
  for (const rec of [...data.sources, ...data.experiments]) {
    if (rec.source) assert.ok(sourceIds.has(rec.source), `${rec.id} names a known source`);
    for (const f of rec.fields) {
      for (const id of f.evidence) { assert.ok(data.passages[id], `${rec.id}, ${f.label}: ${id} exists`); cited.add(id); }
      if (!f.evidence.length) assert.ok(ABSENT.includes(f.value), `${rec.id}, ${f.label}: a value without a passage must say it is absent`);
      assert.equal(f.status, 'unreviewed', `${rec.id}, ${f.label}`);
    }
  }
  assert.equal(cited.size, Object.keys(data.passages).length, 'every stored passage is cited');
  for (const e of data.experiments) {
    for (const f of FACETS) assert.ok(f.order.includes(e[f.key]), `${e.id}: ${f.key} "${e[f.key]}" is in the vocabulary`);
    assert.ok(!('maxLookConsecutive' in e));
  }
});

test('the build fails and lists the passage when a quote is not in the PDF', needsPdfs, async () => {
  const s = anySource();
  const [key, passage] = Object.entries(s.json.passages)[0];
  passage.quote = 'A sentence that the paper does not contain';
  const { data, problems } = await build(root, [s]);
  assert.equal(data, undefined);
  assert.equal(problems.length, 1);
  assert.match(problems[0].title, /1 of \d+ passages were not found/);
  assert.ok(problems[0].lines[0].startsWith(`${key}, p.${passage.page}: A sentence that the paper does not contain`), problems[0].lines[0]);
});

test('npm run pdf-text prints the page text the build searches', needsPdfs, () => {
  const run = spawnSync(process.execPath, ['scripts/pdf-text.mjs', sources[0].json.source.pdf, '1'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^=== Page 1 of \d+ ===\n\S/);
  const bad = spawnSync(process.execPath, ['scripts/pdf-text.mjs', 'papers/no-such-file.pdf'], { cwd: root, encoding: 'utf8' });
  assert.equal(bad.status, 1);
});

test('"after" anchors pick the right one of several identical texts', () => {
  const items = ['Table 1', 'Smith (2001)', '1 test 2 30', 'Table 2', 'Smith (2001)', '1 test 2 30'].map(str => ({ str }));
  const idx = buildIndex(items);
  const first = locate(idx, '1 test 2 30'), second = locate(idx, '1 test 2 30', ['Table 2', 'Smith (2001)']);
  assert.ok(first && second && second.start > first.start);
  assert.equal(idx.map[second.start][0], 5);
  assert.equal(locate(idx, '1 test 2 30', ['Table 3']), null);
  assert.ok(locate(idx, 'smith(2001)  1 TEST'), 'only letters and digits are compared');
});

test('the validator rejects what the format does not allow', { skip: !sources.length && 'no source files' }, () => {
  const { id, json: base } = anySource();
  assert.deepEqual(validateSource(base, id), []);
  const errorsAfter = change => { const s = clone(base); change(s); return validateSource(s, id).join('\n'); };

  assert.match(errorsAfter(s => { s.experiments[0].paradigm = 'Looking game'; }), /paradigm: must be one of/);
  assert.match(errorsAfter(s => { s.experiments[0].fields[0].evidence = []; }), /a value needs at least one passage/);
  assert.match(errorsAfter(s => { s.experiments[0].fields[0].evidence = ['nope']; }), /"nope" is not a passage id/);
  assert.match(errorsAfter(s => { s.experiments[0].fields[0].valeu = 'x'; }), /unknown key "valeu"/);
  assert.match(errorsAfter(s => { s.passages.extra = { page: 1, quote: 'Never cited' }; }), /not cited by any value: extra/);
  assert.match(errorsAfter(s => { s.source.id = 'other'; }), /must equal the file name/);
  assert.match(errorsAfter(s => { s.source.pdf = '../secret.pdf'; }), /directly inside papers/);
  if (base.experiments.some(e => e.tests?.fb?.length)) {
    assert.match(errorsAfter(s => { s.experiments.find(e => e.tests?.fb?.length).tests.fb[0].p = 0.01; }), /unknown key "p"/);
  }
});

test('p values and their formatting', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 5e-4, `${a} is not close to ${b}`);
  near(pFromT(2.228, 10), 0.05);
  near(pFromT(-2.228, 10), 0.05);
  near(pFromT(2.064, 24), 0.05);
  near(pFromF1(4.26, 24), 0.05);
  near(pFromT(0, 10), 1);
  assert.equal(fmtP(0.0004), 'p < .001');
  assert.equal(fmtP(0.0312), 'p = .031');
  assert.equal(fmtStat({ stat: 'F', df1: 1, df2: 40, value: 18.07 }), 'F(1,40) = 18.07');
  assert.equal(fmtStat({ stat: 't', df2: 11, value: -3 }, s => `<i>${s}</i>`), '<i>t</i>(11) = -3.00');
});

test('filters combine within a facet by "or" and across facets by "and"', () => {
  const rec = (paramSet, ageBand) => ({ paramSet, ageBand });
  const exps = [rec('Variable criteria', 'Under 12 months'), rec('Variable criteria', '18 to 23 months'), rec('Standard twofold criterion', 'Under 12 months')];
  const filters = newFilters();
  assert.equal(applyFilters(exps, filters).length, 3);
  filters.paramSet.add('Variable criteria');
  assert.equal(applyFilters(exps, filters).length, 2);
  filters.ageBand.add('Under 12 months');
  assert.equal(applyFilters(exps, filters).length, 1);
  filters.ageBand.add('18 to 23 months');
  assert.equal(applyFilters(exps, filters).length, 2);

  // Options come in vocabulary order. Counts ignore the facet's own selection.
  const options = facetOptions(exps, filters, FACETS.find(f => f.key === 'paramSet'));
  assert.deepEqual(options, [{ value: 'Standard twofold criterion', count: 1 }, { value: 'Variable criteria', count: 2 }]);
});
