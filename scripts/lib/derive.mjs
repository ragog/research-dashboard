// Turns the coded experiments of one validated source file into dashboard
// records. Everything here is derived: bands, display texts, p values and
// the result categories. Nothing here reads a PDF.

import { RESULT, ageBand, minLookBand, awayBand } from '../../shared/vocabulary.js';
import { fmtP, fmtStat } from '../../shared/format.js';
import { pFromT, pFromF1 } from './stats.mjs';

const COMPUTED_NOTE = 'p value computed by the dashboard from the reported statistic, two-tailed.';

// Passage ids are unique per source file. In the output they are prefixed
// with the source id, so that they are unique across sources.
export const passageKey = (sourceId, id) => `${sourceId}:${id}`;

function withP(t) {
  const { evidence, ...rest } = t;
  const out = { ...rest, label: t.label ?? '' };
  if (t.kind === 'stat') out.p = t.stat === 'F' ? pFromF1(t.value, t.df2) : pFromT(t.value, t.df2);
  return out;
}

function summarise(tests) {
  if (!tests.length) return { result: RESULT.notCovered, text: 'Not covered by this source' };
  const stats = tests.filter(t => t.kind === 'stat');
  if (stats.length) {
    return {
      result: stats.every(t => t.p < 0.05) ? RESULT.significant : RESULT.notSignificant,
      text: stats.map(t => `${t.label ? t.label + ': ' : ''}${fmtStat(t)}, ${fmtP(t.p)}`).join('; '),
    };
  }
  const k = tests[0].kind;
  if (k === 'null-predicted') return { result: RESULT.nullPredicted, text: 'No significant difference predicted' };
  if (k === 'not-reported') return { result: RESULT.notReported, text: 'Individual F statistics not reported' };
  return { result: RESULT.notApplicable, text: 'Not applicable' };
}

const sec = v => (v == null ? 'None' : `${v} s`);

export function codedField(f, sourceId) {
  const out = { group: f.group, label: f.label, value: f.value, evidence: f.evidence.map(id => passageKey(sourceId, id)), status: f.status ?? 'unreviewed' };
  if (f.note) out.note = f.note;
  return out;
}

export function deriveRecord(e, src) {
  const sourceId = src.source.id, paper = src.papers[e.paper], c = e.criteria;
  const coded = { fb: e.tests?.fb ?? [], tb: e.tests?.tb ?? [] };
  const tests = { fb: coded.fb.map(withP), tb: coded.tb.map(withP) };
  const summary = { fb: summarise(tests.fb), tb: summarise(tests.tb) };

  const fields = e.fields.map(f => {
    if (!('tests' in f)) return codedField(f, sourceId);
    const out = {
      group: f.group, label: f.label, value: summary[f.tests].text,
      evidence: coded[f.tests].map(t => passageKey(sourceId, t.evidence)), status: 'unreviewed',
    };
    if (tests[f.tests].some(t => t.kind === 'stat')) out.note = COMPUTED_NOTE;
    return out;
  });

  return {
    id: e.id, source: sourceId,
    paper: paper.cite, title: paper.title, journal: paper.journal, year: paper.year, exp: e.exp,
    paradigm: e.paradigm, measure: e.measure,
    age: e.age, ageBand: ageBand(e.age),
    paramSet: e.paramSet,
    minLook: c?.minLook ?? null, maxAway: c?.maxAway ?? null, maxLook: c?.maxLook ?? null,
    minLookBand: minLookBand(c), awayBand: awayBand(c),
    minLookText: c ? sec(c.minLook) : '', maxAwayText: c ? sec(c.maxAway) : '',
    maxLookText: c ? sec(c.maxLook) + (c.maxLookConsecutive ? ' consecutive' : '') : '',
    finalScene: e.finalScene, justification: e.justification,
    fbResult: summary.fb.result, tbResult: summary.tb.result,
    fbTests: tests.fb, tbTests: tests.tb,
    replication: e.replication, fields,
  };
}
