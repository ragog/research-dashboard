// The fixed vocabulary, shared by the build (node) and the dashboard (browser).
// This file is the only place where filter options, their order and the band
// edges are written down. To add a term, add it here and say so in the change.

const NR = 'Not reported';

// Numeric bands: [upper edge (exclusive), label].
export const AGE_BANDS = [[12, 'Under 12 months'], [18, '12 to 17 months'], [24, '18 to 23 months'], [Infinity, '24 months and over']];
export const MIN_LOOK_BANDS = [[5, '2 to 4 s'], [7, '5 to 6 s'], [Infinity, '7 to 15 s']];
export const AWAY = { standard: '2 s (standard)', under: 'Under 2 s', none: 'No look-away criterion' };

// Result categories, derived by the build from the coded tests.
export const RESULT = {
  significant: 'Significant (p < .05)',
  notSignificant: 'Not significant',
  nullPredicted: 'No difference predicted',
  notReported: 'Statistic not reported',
  notApplicable: 'Not applicable',
  notCovered: 'Not covered by this source',
};

// Values a source file writes directly. The build rejects anything else.
export const VOCAB = {
  paradigm: ['Violation of expectation'],
  measure: ['Total looking time'],
  paramSet: ['Standard twofold criterion', 'Variable criteria', 'Fixed looking window'],
  finalScene: ['Paused', 'Last action looped', NR],
  justification: ['Discussed in the paper', 'None offered', 'Not applicable (standard)', NR],
  replication: ['Failed replication reported', 'Is a replication', 'None reported in this source'],
};

// Field groups of an experiment record, in display order.
export const FIELD_GROUPS = ['Paradigm', 'Measures', 'Parameters', 'Participants', 'Statistical analysis', 'Replication'];

// The only values a field may have without a quoted passage.
export const ABSENT = ['Not reported in this source', 'Not covered by this source', 'None reported in this source'];

export const TEST_KINDS = ['stat', 'null-predicted', 'not-reported', 'na'];
export const SOURCE_KINDS = ['review', 'original'];

const labels = bands => bands.map(b => b[1]);
const results = Object.values(RESULT);

// Filters of the overview: record key, label and the order of the options.
export const FACETS = [
  { group: 'Paradigm', key: 'paradigm', label: 'Paradigm', order: VOCAB.paradigm },
  { group: 'Measures', key: 'measure', label: 'Dependent measure', order: VOCAB.measure },
  { group: 'Parameters', key: 'paramSet', label: 'End-of-trial criteria', order: VOCAB.paramSet },
  { group: 'Parameters', key: 'minLookBand', label: 'Minimum looking time', order: ['None', ...labels(MIN_LOOK_BANDS), NR] },
  { group: 'Parameters', key: 'awayBand', label: 'Maximum look-away', order: [AWAY.standard, AWAY.under, AWAY.none, NR] },
  { group: 'Parameters', key: 'finalScene', label: 'Final scene', order: VOCAB.finalScene },
  { group: 'Parameters', key: 'justification', label: 'Justification for criteria', order: VOCAB.justification },
  { group: 'Participants', key: 'ageBand', label: 'Mean age', order: [...labels(AGE_BANDS), NR] },
  { group: 'Statistical analysis', key: 'fbResult', label: 'False-belief comparison', order: results.filter(r => r !== RESULT.notApplicable) },
  { group: 'Statistical analysis', key: 'tbResult', label: 'True-belief control', order: results },
  { group: 'Replication', key: 'replication', label: 'Replication', order: VOCAB.replication },
];

const band = (v, bands) => bands.find(([edge]) => v < edge)[1];
export const ageBand = age => (age == null ? NR : band(age, AGE_BANDS));
// `criteria` is null when the source does not report the criteria at all.
// Inside it, null means the study had no such criterion.
export const minLookBand = c => (!c ? NR : c.minLook == null ? 'None' : band(c.minLook, MIN_LOOK_BANDS));
export const awayBand = c => (!c ? NR : c.maxAway == null ? AWAY.none : c.maxAway === 2 ? AWAY.standard : AWAY.under);
