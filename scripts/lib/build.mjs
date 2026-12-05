// The generic build: read every source file, validate its structure, locate
// every quoted passage in the source's PDF, derive the computed values and
// assemble the data the dashboard reads. It knows nothing about any one paper.

import fs from 'node:fs';
import path from 'node:path';
import { validateSource } from './validate.mjs';
import { locatePassages } from './pdf.mjs';
import { deriveRecord, codedField, passageKey } from './derive.mjs';

export const SOURCES_DIR = 'data/sources';

// Reads data/sources/*.json. Returns [{ file, id, json }] or, for a file that
// is not valid JSON, [{ file, id, error }].
export function readSources(root) {
  const dir = path.join(root, SOURCES_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => {
    const file = `${SOURCES_DIR}/${f}`, id = f.slice(0, -5);
    try { return { file, id, json: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }; }
    catch (e) { return { file, id, error: `not valid JSON: ${e.message}` }; }
  });
}

// Returns { data, stats } when everything checks out, otherwise { problems },
// a list of { file, title, lines }. No data is returned if anything is wrong.
export async function build(root, sources = readSources(root)) {
  const problems = [];
  const out = { sources: [], passages: {}, experiments: [] };
  const stats = { citations: 0 };
  const expIds = new Map();

  for (const { file, id, json: src, error } of sources) {
    const errors = error ? [error] : validateSource(src, id);
    if (errors.length) { problems.push({ file, title: `${errors.length} problems in the structure`, lines: errors }); continue; }

    const sid = src.source.id, pdfPath = path.join(root, src.source.pdf);
    if (!fs.existsSync(pdfPath)) { problems.push({ file, title: 'the source PDF is missing', lines: [`${src.source.pdf} does not exist. Put the PDF there.`] }); continue; }
    const { pages, located, missing } = await locatePassages(pdfPath, src.passages);
    if (missing.length) {
      problems.push({ file, title: `${missing.length} of ${Object.keys(src.passages).length} passages were not found in ${src.source.pdf}`, lines: missing });
      continue;
    }

    for (const [pid, p] of Object.entries(located)) out.passages[passageKey(sid, pid)] = { source: sid, ...p };
    out.sources.push({
      id: sid, kind: src.source.kind, citation: src.source.citation, short: src.source.short, doi: src.source.doi ?? null,
      pdf: src.source.pdf, pages, fields: (src.sourceFields ?? []).map(f => codedField(f, sid)),
    });
    const clash = [];
    for (const e of src.experiments) {
      if (expIds.has(e.id)) clash.push(`experiment id "${e.id}" is already used in ${expIds.get(e.id)}`);
      expIds.set(e.id, file);
      out.experiments.push(deriveRecord(e, src));
    }
    if (clash.length) problems.push({ file, title: 'experiment ids must be unique across sources', lines: clash });
  }
  if (problems.length) return { problems };

  out.experiments.sort((a, b) => a.year - b.year || a.paper.localeCompare(b.paper) || String(a.exp).localeCompare(String(b.exp)));
  const fields = [...out.sources, ...out.experiments].flatMap(r => r.fields);
  const tests = out.experiments.flatMap(e => [...e.fbTests, ...e.tbTests]).filter(t => t.kind === 'stat');
  return {
    data: out,
    stats: {
      sources: out.sources.length,
      records: out.experiments.length,
      papers: new Set(out.experiments.map(e => e.paper)).size,
      passages: Object.keys(out.passages).length,
      citations: fields.reduce((n, f) => n + f.evidence.length, 0),
      tests: tests.length,
      testsBelow01: tests.filter(t => t.p < 0.01).length,
      testsNotSig: tests.filter(t => t.p >= 0.05).length,
    },
  };
}
