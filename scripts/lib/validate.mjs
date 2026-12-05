// Structural check of one source file (data/sources/<id>.json).
// Returns a list of problems, each a readable sentence with the place it
// refers to. An empty list means the file can go on to the quote lookup.
// The format is documented in docs/source-format.md.

import { VOCAB, FIELD_GROUPS, ABSENT, TEST_KINDS, SOURCE_KINDS } from '../../shared/vocabulary.js';

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = v => typeof v === 'string' && v.trim() !== '';
const oneOf = list => list.map(v => `"${v}"`).join(', ');

export function validateSource(src, fileId) {
  const errors = [];
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  // Reports unknown keys, so that a typo cannot silently drop a value.
  const keys = (obj, where, required, optional = []) => {
    if (!isObj(obj)) { err(where, 'must be an object'); return false; }
    for (const k of required) if (!(k in obj)) err(where, `"${k}" is missing`);
    for (const k of Object.keys(obj)) if (!required.includes(k) && !optional.includes(k)) err(where, `unknown key "${k}"`);
    return true;
  };
  const text = (obj, k, where) => { if (k in obj && !isText(obj[k])) err(`${where}.${k}`, 'must be a non-empty string'); };

  if (!keys(src, 'file', ['schema', 'source', 'passages', 'experiments'], ['papers', 'sourceFields'])) return errors;
  if (src.schema !== 1) err('schema', 'must be 1');

  const s = src.source;
  if (keys(s, 'source', ['id', 'kind', 'citation', 'short', 'pdf'], ['doi'])) {
    if (!isText(s.id) || !ID.test(s.id)) err('source.id', 'must be lower-case letters, digits and hyphens');
    else if (fileId && s.id !== fileId) err('source.id', `must equal the file name, "${fileId}"`);
    if (!SOURCE_KINDS.includes(s.kind)) err('source.kind', `must be one of ${oneOf(SOURCE_KINDS)}`);
    text(s, 'citation', 'source'); text(s, 'short', 'source');
    if (!isText(s.pdf) || !/^papers\/[^/]+\.pdf$/.test(s.pdf)) err('source.pdf', 'must be a PDF directly inside papers/, e.g. "papers/name-2020.pdf"');
    if ('doi' in s && s.doi !== null && !isText(s.doi)) err('source.doi', 'must be a string or null');
  }

  const passages = isObj(src.passages) ? src.passages : {};
  if (!isObj(src.passages)) err('passages', 'must be an object keyed by passage id');
  for (const [id, p] of Object.entries(passages)) {
    const w = `passages.${id}`;
    if (!ID.test(id)) err(w, 'id must be lower-case letters, digits and hyphens');
    if (!keys(p, w, ['page', 'quote'], ['where', 'after'])) continue;
    if (!Number.isInteger(p.page) || p.page < 1) err(`${w}.page`, 'must be a page number, counting the first PDF page as 1');
    if (!isText(p.quote) || !/[a-z0-9]/i.test(p.quote)) err(`${w}.quote`, 'must be text copied from the PDF');
    text(p, 'where', w);
    if ('after' in p && !(Array.isArray(p.after) && p.after.length && p.after.every(isText))) err(`${w}.after`, 'must be a list of anchor texts');
  }
  const used = new Set();
  const ref = (id, where) => {
    if (typeof id !== 'string' || !(id in passages)) err(where, `"${id}" is not a passage id of this file`);
    else used.add(id);
  };
  const refs = (list, where) => {
    if (!Array.isArray(list)) { err(where, 'must be a list of passage ids'); return; }
    list.forEach((id, i) => ref(id, `${where}[${i}]`));
  };
  // A field holds either a coded value with its passages, or the name of a
  // test list ("fb" or "tb") from which the build derives the value.
  const field = (f, where, groups, hasTests) => {
    if (!isObj(f)) { err(where, 'must be an object'); return; }
    if ('tests' in f) {
      keys(f, where, ['group', 'label', 'tests']);
      if (!hasTests) err(where, 'a field derived from tests is only allowed in an experiment');
      else if (f.tests !== 'fb' && f.tests !== 'tb') err(`${where}.tests`, 'must be "fb" or "tb"');
    } else {
      keys(f, where, ['group', 'label', 'value', 'evidence'], ['note', 'status']);
      text(f, 'value', where); text(f, 'note', where);
      if ('status' in f && !['unreviewed', 'reviewed'].includes(f.status)) err(`${where}.status`, 'must be "unreviewed" or "reviewed"');
      refs(f.evidence, `${where}.evidence`);
      if (Array.isArray(f.evidence) && !f.evidence.length && !ABSENT.includes(f.value))
        err(where, `a value needs at least one passage. Without one, the value must be one of ${oneOf(ABSENT)}`);
    }
    text(f, 'label', where);
    if (groups ? !groups.includes(f.group) : !isText(f.group)) err(`${where}.group`, groups ? `must be one of ${oneOf(groups)}` : 'must be a non-empty string');
  };

  if ('sourceFields' in src) {
    if (!Array.isArray(src.sourceFields)) err('sourceFields', 'must be a list');
    else src.sourceFields.forEach((f, i) => field(f, `sourceFields[${i}]`, null, false));
  }

  const papers = isObj(src.papers) ? src.papers : {};
  if ('papers' in src && !isObj(src.papers)) err('papers', 'must be an object keyed by paper id');
  for (const [id, p] of Object.entries(papers)) {
    const w = `papers.${id}`;
    if (!keys(p, w, ['cite', 'title', 'journal', 'year'])) continue;
    text(p, 'cite', w); text(p, 'title', w); text(p, 'journal', w);
    if (!Number.isInteger(p.year)) err(`${w}.year`, 'must be a whole number');
  }

  if (!Array.isArray(src.experiments)) { err('experiments', 'must be a list'); return errors; }
  const seen = new Set();
  src.experiments.forEach((e, i) => {
    const w = `experiments[${i}]${isObj(e) && isText(e.id) ? ` (${e.id})` : ''}`;
    const required = ['id', 'paper', 'exp', 'paradigm', 'measure', 'age', 'paramSet', 'criteria', 'finalScene', 'justification', 'replication', 'fields'];
    if (!keys(e, w, required, ['tests'])) return;
    if (!isText(e.id) || !ID.test(e.id)) err(`${w}.id`, 'must be lower-case letters, digits and hyphens');
    else if (seen.has(e.id)) err(`${w}.id`, 'is used twice');
    seen.add(e.id);
    if (!(e.paper in papers)) err(`${w}.paper`, `"${e.paper}" is not a key of "papers"`);
    if (e.exp !== null && !isText(e.exp)) err(`${w}.exp`, 'must be the experiment number as a string, or null');
    for (const k of Object.keys(VOCAB)) if (!VOCAB[k].includes(e[k])) err(`${w}.${k}`, `must be one of ${oneOf(VOCAB[k])}`);
    if (e.age !== null && !(typeof e.age === 'number' && e.age > 0)) err(`${w}.age`, 'must be the mean age in months, or null if not reported');
    if (e.criteria !== null && keys(e.criteria, `${w}.criteria`, ['minLook', 'maxAway', 'maxLook'], ['maxLookConsecutive'])) {
      for (const k of ['minLook', 'maxAway', 'maxLook']) {
        const v = e.criteria[k];
        if (v !== null && !(typeof v === 'number' && v >= 0)) err(`${w}.criteria.${k}`, 'must be seconds as a number, or null if the study had no such criterion');
      }
      if ('maxLookConsecutive' in e.criteria && typeof e.criteria.maxLookConsecutive !== 'boolean') err(`${w}.criteria.maxLookConsecutive`, 'must be true or false');
    }
    if ('tests' in e && keys(e.tests, `${w}.tests`, [], ['fb', 'tb'])) {
      for (const cond of ['fb', 'tb']) {
        const list = e.tests[cond] ?? [];
        if (!Array.isArray(list)) { err(`${w}.tests.${cond}`, 'must be a list'); continue; }
        list.forEach((t, n) => {
          const tw = `${w}.tests.${cond}[${n}]`;
          if (!isObj(t)) { err(tw, 'must be an object'); return; }
          if (!TEST_KINDS.includes(t.kind)) { err(`${tw}.kind`, `must be one of ${oneOf(TEST_KINDS)}`); return; }
          const stat = t.kind === 'stat';
          keys(t, tw, stat ? ['kind', 'stat', 'df2', 'value', 'evidence'] : ['kind', 'evidence'], stat ? ['df1', 'label'] : ['label']);
          text(t, 'label', tw);
          ref(t.evidence, `${tw}.evidence`);
          if (!stat) return;
          if (t.stat !== 'F' && t.stat !== 't') err(`${tw}.stat`, 'must be "F" or "t"');
          if (!(Number.isInteger(t.df2) && t.df2 > 0)) err(`${tw}.df2`, 'must be a positive whole number');
          if (typeof t.value !== 'number' || !Number.isFinite(t.value)) err(`${tw}.value`, 'must be a number');
          // The p value is computed as for a t test, which holds for F only with 1 numerator df.
          if (t.stat === 'F' && t.df1 !== 1) err(`${tw}.df1`, 'must be 1. A p value cannot yet be computed for other F tests');
          if (t.stat === 't' && 'df1' in t) err(`${tw}.df1`, 'does not apply to a t test');
        });
      }
    }
    if (!Array.isArray(e.fields) || !e.fields.length) err(`${w}.fields`, 'must be a non-empty list');
    else e.fields.forEach((f, n) => field(f, `${w}.fields[${n}]`, FIELD_GROUPS, true));
  });

  const unused = Object.keys(passages).filter(id => !used.has(id));
  if (unused.length) err('passages', `not cited by any value: ${unused.join(', ')}`);
  return errors;
}
