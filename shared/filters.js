// Filter logic of the overview, kept free of the DOM so it can be tested.
// `filters` maps a facet key to the Set of selected values. An empty Set
// means the facet does not restrict anything.

import { FACETS } from './vocabulary.js';

export const newFilters = () => Object.fromEntries(FACETS.map(f => [f.key, new Set()]));

export const passes = (e, filters, skip) =>
  FACETS.every(f => f.key === skip || !filters[f.key].size || filters[f.key].has(e[f.key]));

export const applyFilters = (exps, filters) => exps.filter(e => passes(e, filters));

// Options of one facet with their counts. A count ignores the facet's own
// selection, so it shows what ticking that option would give.
export function facetOptions(exps, filters, facet) {
  const pool = exps.filter(e => passes(e, filters, facet.key));
  const rank = v => { const i = facet.order.indexOf(v); return i < 0 ? facet.order.length : i; };
  return [...new Set(exps.map(e => e[facet.key]))]
    .sort((a, b) => rank(a) - rank(b) || String(a).localeCompare(String(b)))
    .map(value => ({ value, count: pool.filter(e => e[facet.key] === value).length }));
}
