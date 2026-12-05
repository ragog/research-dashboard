import { initViewer, showEvidence } from './viewer.js';
import { FACETS } from '../shared/vocabulary.js';
import { fmtP, fmtStat } from '../shared/format.js';
import { newFilters, applyFilters, facetOptions } from '../shared/filters.js';

const $ = id => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null));
  return e;
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// A data file may be missing, empty or broken. In all of those cases
// `data` is null.
async function loadFile(url) {
  let text;
  try {
    const res = await fetch(url);
    if (!res.ok) return { data: null };
    text = await res.text();
  } catch {
    return { data: null };
  }
  if (!text.trim()) return { data: null };
  try {
    const d = JSON.parse(text);
    const ok = Array.isArray(d?.sources) && d.sources.length && d.passages && Array.isArray(d.experiments) && d.experiments.length;
    return { data: ok ? link(d) : null };
  } catch {
    return { data: null, unreadable: true };
  }
}
// The file stores each evidence passage once, under `passages`, and fields
// refer to it by id. Replace the ids with the passages themselves, so that a
// field's evidence is a list of { source, page, quote, where, rects }.
function link(d) {
  for (const rec of [...d.sources, ...d.experiments])
    for (const f of rec.fields) f.evidence = f.evidence.map(id => d.passages[id]).filter(Boolean);
  return d;
}
// Load order: the user's own generated data first. Only when there is none,
// the committed, made-up example. The two are never merged. A real data file
// that exists but is broken is reported as such, not hidden behind the example.
// With neither file, `data` is null and the dashboard shows its empty state.
async function loadData() {
  const own = await loadFile('data/studies.json');
  if (own.data || own.unreadable) return own;
  return loadFile('data/example.json');
}
const { data, unreadable } = await loadData();
const EXPS = data?.experiments ?? [];
const SOURCES = data?.sources ?? [];
const sourceOf = id => SOURCES.find(s => s.id === id);
// Set by the flag inside the file, so the banner follows the example wherever it is loaded from.
const isExample = data?.example === true;

// ---------- filters ----------
// The facets, their options and the option order come from shared/vocabulary.js.
const filters = newFilters();
const filtered = () => applyFilters(EXPS, filters);

function toggle(key, value) {
  const s = filters[key];
  s.has(value) ? s.delete(value) : s.add(value);
  renderOverview();
}

// ---------- tooltip ----------
const tip = $('tip');
function bindTip(el, text) {
  el.addEventListener('mousemove', e => {
    tip.textContent = text; tip.hidden = false;
    tip.style.left = Math.min(e.clientX + 12, innerWidth - 250) + 'px'; tip.style.top = e.clientY + 14 + 'px';
  });
  el.addEventListener('mouseleave', () => (tip.hidden = true));
}

// ---------- overview ----------
function renderFacets() {
  const box = $('facets');
  box.replaceChildren();
  for (const group of [...new Set(FACETS.map(f => f.group))]) {
    const d = h('details', { open: true }, h('summary', { textContent: group }));
    for (const f of FACETS.filter(f => f.group === group)) {
      const wrap = h('div', { className: 'facet' }, h('div', { className: 'facet-name', textContent: f.label }));
      for (const { value: v, count: n } of facetOptions(EXPS, filters, f)) {
        const cb = h('input', { type: 'checkbox', checked: filters[f.key].has(v) });
        cb.addEventListener('change', () => toggle(f.key, v));
        wrap.append(h('label', { className: n ? '' : 'zero' }, cb, ' ' + v, h('i', { textContent: n })));
      }
      d.append(wrap);
    }
    box.append(d);
  }
}

function renderChips(list) {
  const box = $('chips');
  box.replaceChildren();
  for (const f of FACETS) for (const v of filters[f.key]) {
    const x = h('button', { textContent: '×', ariaLabel: 'Remove filter' });
    x.addEventListener('click', () => toggle(f.key, v));
    box.append(h('span', { className: 'chip' }, `${f.label}: ${v} `, x));
  }
  box.append(h('span', { className: 'muted', textContent: `${list.length} of ${EXPS.length} experiments shown` }));
}

function renderTiles(list) {
  const papers = new Set(list.map(e => e.paper)).size;
  const ages = list.map(e => e.age).filter(a => a != null);
  const fb = list.flatMap(e => e.fbTests).filter(t => t.kind === 'stat');
  const fbSig = fb.filter(t => t.p < 0.05).length;
  const crit = list.filter(e => e.maxAway != null || e.paramSet === 'Fixed looking window');
  const std = list.filter(e => e.paramSet === 'Standard twofold criterion').length;
  const tiles = [
    ['Experiments', list.length, `from ${papers} ${papers === 1 ? 'paper' : 'papers'}`],
    ['Mean age range', ages.length ? `${Math.min(...ages)}–${Math.max(...ages)} mo` : 'n/a', ages.length ? `across ${ages.length} experiments` : 'not reported'],
    ['False-belief tests significant', fb.length ? `${fbSig} of ${fb.length}` : 'n/a', fb.length ? 'tests with a reported statistic' : 'no statistics in this source'],
    ['Used standard end-of-trial criteria', crit.length ? `${std} of ${crit.length}` : 'n/a', 'experiments with tabulated criteria'],
  ];
  $('tiles').replaceChildren(...tiles.map(([l, v, n]) => h('div', { className: 'tile' },
    h('span', { className: 'label', textContent: l }), h('span', { className: 'value', textContent: v }), h('span', { className: 'note', textContent: n }))));
}

const RAMP = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'];
function renderHeatmap(list) {
  const rowsF = FACETS.find(f => f.key === 'minLookBand'), colsF = FACETS.find(f => f.key === 'ageBand');
  const rows = rowsF.order.filter(v => EXPS.some(e => e.minLookBand === v && e.age != null));
  const cols = colsF.order.filter(v => v !== 'Not reported');
  const hm = $('heatmap');
  hm.style.setProperty('--cols', cols.length);
  hm.replaceChildren(h('div', { className: 'rh' }), ...cols.map(c => h('div', { className: 'ch', textContent: c.replace(' months', ' mo').replace(' and over', '+') })));
  const max = Math.max(1, ...rows.flatMap(r => cols.map(c => EXPS.filter(e => e.minLookBand === r && e.ageBand === c).length)));
  for (const r of rows) {
    hm.append(h('div', { className: 'rh', textContent: r }));
    for (const c of cols) {
      const n = list.filter(e => e.minLookBand === r && e.ageBand === c).length;
      const sel = filters.minLookBand.has(r) && filters.ageBand.has(c) && filters.minLookBand.size === 1 && filters.ageBand.size === 1;
      const cell = h('button', { className: 'cell' + (n ? '' : ' zero') + (sel ? ' sel' : ''), textContent: n || '·' });
      if (n) {
        const step = Math.min(RAMP.length - 1, Math.round(((n - 1) / Math.max(1, max - 1)) * (RAMP.length - 1)));
        cell.style.background = RAMP[step];
        cell.style.color = step >= 3 ? '#fff' : '#0b0b0b';
        bindTip(cell, `${r} minimum looking, ${c}: ${n} ${n === 1 ? 'experiment' : 'experiments'}`);
        cell.addEventListener('click', () => {
          filters.minLookBand = new Set(sel ? [] : [r]); filters.ageBand = new Set(sel ? [] : [c]);
          tip.hidden = true; renderOverview();
        });
      }
      hm.append(cell);
    }
  }
}

const BINS = [[0, 0.01, '< .01'], [0.01, 0.02, '.01–.02'], [0.02, 0.03, '.02–.03'], [0.03, 0.04, '.03–.04'], [0.04, 0.05, '.04–.05'], [0.05, 2, '≥ .05']];
function renderPChart(list) {
  const box = $('pchart');
  const series = [
    ['False-belief condition', 'var(--s1)', list.flatMap(e => e.fbTests)],
    ['True-belief control', 'var(--s2)', list.flatMap(e => e.tbTests)],
  ].map(([name, color, tests]) => [name, color, tests.filter(t => t.kind === 'stat').map(t => t.p)]);
  const total = series[0][2].length + series[1][2].length;
  if (!total) { box.replaceChildren(h('div', { className: 'empty', textContent: 'No test statistics for the current selection.' })); return; }
  const counts = series.map(([, , ps]) => BINS.map(([lo, hi]) => ps.filter(p => p >= lo && p < hi).length));
  const top = Math.max(2, Math.ceil(Math.max(...counts.flat()) / 2) * 2);
  const yax = h('div', { className: 'yax' }), plot = h('div', { className: 'plot' });
  for (const v of [top / 2, top]) {
    yax.append(h('span', { textContent: v, style: `bottom:${(v / top) * 100}%` }));
    plot.append(h('div', { className: 'gl', style: `bottom:${(v / top) * 100}%` }));
  }
  yax.append(h('span', { textContent: 0, style: 'bottom:0' }));
  const cols = h('div', { className: 'cols' });
  BINS.forEach(([, , label], b) => {
    const grp = h('div', { className: 'grp' });
    series.forEach(([name, color, ps], s) => {
      const n = counts[s][b];
      const hit = h('div', { className: 'hit' }, h('div', { className: 'col', style: `height:${(n / top) * 100}%;background:${color}` }));
      bindTip(hit, `${name}, p ${label}: ${n} of ${ps.length} tests`);
      grp.append(hit);
    });
    cols.append(grp);
  });
  plot.append(cols);
  const xl = h('div', { className: 'xl' }, ...BINS.map(([, , l], i) => h('span', { className: i === 5 ? 'ns' : '', textContent: l })));
  box.replaceChildren(h('div', { className: 'pchart' }, yax, plot, xl));
}

const testCell = (tests, result) => {
  const stats = tests.filter(t => t.kind === 'stat');
  if (!stats.length) return `<span class="dim">${esc(result)}</span>`;
  return stats.map(t => {
    return `<span class="stat">${t.label ? esc(t.label) + ': ' : ''}${fmtStat(t, s => `<i>${s}</i>`)}</span><small>${fmtP(t.p)}${t.p >= 0.05 ? ', not significant' : ''}</small>`;
  }).join('');
};
function renderTable(list) {
  $('tcount').textContent = `${list.length} shown`;
  $('rows').replaceChildren(...list.map(e => {
    const tr = h('tr');
    tr.innerHTML = `<td><strong>${esc(e.paper)}</strong><small>${e.exp ? 'Experiment ' + esc(e.exp) : 'Not tabulated in the source'}</small></td>
      <td class="num">${e.age != null ? e.age + ' mo' : '<span class="dim">n/a</span>'}</td>
      <td>${esc(e.paramSet)}</td>
      <td class="num">${esc(e.minLookText) || '<span class="dim">n/a</span>'}</td>
      <td class="num">${e.maxAwayText ? `<span class="tag${e.maxAway !== 2 ? ' alert' : ''}">${esc(e.maxAwayText)}</span>` : '<span class="dim">n/a</span>'}</td>
      <td class="num">${esc(e.maxLookText) || '<span class="dim">n/a</span>'}</td>
      <td>${testCell(e.fbTests, e.fbResult)}</td><td>${testCell(e.tbTests, e.tbResult)}</td>
      <td>${e.replication.startsWith('None') ? '<span class="dim">None reported</span>' : `<span class="tag alert">${esc(e.replication)}</span>`}</td>`;
    tr.addEventListener('click', () => (location.hash = '#/exp/' + e.id));
    return tr;
  }));
  if (!list.length) $('rows').append(h('tr', {}, h('td', { colSpan: 9, className: 'empty', textContent: 'No experiments match these filters.' })));
}

// One card per source, listing what was coded about the source itself.
function renderSourceCards() {
  $('sourcecards').replaceChildren(...SOURCES.map(s => {
    const card = h('div', { className: 'card source-card' }, h('strong', { textContent: `Source: ${s.short}` }), h('span', { className: 'cite', textContent: s.citation }));
    const ul = h('ul');
    s.fields.forEach((f, i) => {
      const pg = f.evidence.length ? h('span', { className: 'pg', textContent: 'p. ' + f.evidence[0].page }) : null;
      ul.append(h('li', {}, h('a', { href: `#/source/${s.id}/${i}` }, pg, h('span', {}, h('b', { textContent: f.label + ': ' }), f.value))));
    });
    card.append(ul);
    return card;
  }));
}

function renderOverview() {
  const list = filtered();
  renderFacets(); renderChips(list); renderTiles(list); renderHeatmap(list); renderPChart(list); renderTable(list);
}

$('reset').addEventListener('click', () => { for (const k in filters) filters[k].clear(); renderOverview(); });
$('csv').addEventListener('click', () => {
  const cols = ['paper', 'exp', 'year', 'source', 'age', 'paramSet', 'minLook', 'maxAway', 'maxLook', 'finalScene', 'justification', 'fbResult', 'tbResult', 'replication'];
  const stat = ts => ts.filter(t => t.kind === 'stat').map(t => `${t.label ? t.label + ' ' : ''}${fmtStat(t)}, p = ${t.p.toFixed(4)}`).join('; ');
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [[...cols, 'fbTests', 'tbTests'].join(',')].concat(filtered().map(e => [...cols.map(c => q(e[c])), q(stat(e.fbTests)), q(stat(e.tbTests))].join(',')));
  const a = h('a', { href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })), download: 'experiments.csv' });
  a.click();
});

// ---------- record and evidence screen ----------
let record = null, recordSource = null;

function selectField(i, evIndex = 0, scroll = false) {
  const f = record.fields[i];
  const all = record.fields.flatMap(f => f.evidence);
  const active = f.evidence.length ? [f.evidence[evIndex] ?? f.evidence[0]] : [];
  document.querySelectorAll('#fieldlist .field').forEach((el, k) => {
    el.classList.toggle('on', k === i);
    el.querySelector('.quotes')?.toggleAttribute('hidden', k !== i);
    el.querySelectorAll('.q').forEach((q, n) => q.classList.toggle('on', k === i && f.evidence[n] === active[0]));
  });
  if (scroll) document.querySelectorAll('#fieldlist .field')[i]?.scrollIntoView({ block: 'nearest' });
  showEvidence(all, active, recordSource.id);
}

// rec: an experiment or a source. src: the source it was coded from.
function renderRecord(rec, src, title, sub, fieldIndex) {
  record = rec; recordSource = src;
  // With several sources, the source screen offers a way to switch between them.
  const nav = $('s-sources');
  nav.hidden = rec !== src || SOURCES.length < 2;
  nav.replaceChildren('Sources: ', ...SOURCES.map(s => h('a', { href: `#/source/${s.id}`, textContent: s.short, ariaCurrent: s === src ? 'page' : null })));
  const cited = [...new Set(rec.fields.flatMap(f => f.evidence).map(e => sourceOf(e.source)?.short))].filter(Boolean);
  $('s-title').textContent = title;
  $('s-sub').textContent = sub;
  $('s-hint').textContent = isExample
    ? `Select a value to see the passage it was taken from. This is example data: ${src.short} and its passages are made up, so there is no PDF to open.`
    : `Select a value to see the passage it was taken from. All passages are in ${cited.join(' and ') || src.short}.`;
  const list = $('fieldlist');
  list.replaceChildren();
  let group = null, box = null;
  rec.fields.forEach((f, i) => {
    if (f.group !== group) { group = f.group; box = h('div', { className: 'group' }, h('h2', { textContent: group })); list.append(box); }
    const pages = [...new Set(f.evidence.map(e => e.page))];
    const right = h('span', {},
      pages.length ? h('span', { className: 'pgs' }, ...pages.map(p => h('span', { className: 'pg', textContent: 'p. ' + p }))) : h('span', { className: 'noev', textContent: 'No passage' }),
      h('span', { className: 'badge un', textContent: f.evidence.length ? 'Not yet reviewed' : '' }));
    const row = h('div', { className: 'field', role: 'button', tabIndex: 0 },
      h('span', { className: 'k', textContent: f.label }), h('span', { className: 'v', textContent: f.value }), right);
    if (f.note) row.append(h('span', { className: 'fnote', textContent: f.note }));
    if (f.evidence.length) {
      const qs = h('div', { className: 'quotes', hidden: true });
      f.evidence.forEach((e, n) => {
        const b = h('button', { className: 'q' }, h('span', { className: 'where', textContent: e.where.startsWith('Page') ? e.where : `Page ${e.page}, ${e.where}` }), h('blockquote', { textContent: e.quote }));
        b.addEventListener('click', ev => { ev.stopPropagation(); selectField(i, n); });
        qs.append(b);
      });
      row.append(qs);
    }
    row.addEventListener('click', () => selectField(i));
    row.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectField(i); } });
    box.append(row);
  });
  const start = fieldIndex ?? rec.fields.findIndex(f => f.group === 'Parameters' && f.evidence.length);
  selectField(Math.max(0, start), 0, true);
}

// ---------- routing ----------
function route() {
  const [, kind, arg, arg2] = location.hash.split('/');
  tip.hidden = true;
  const isStudy = kind === 'exp' || kind === 'source';
  $('overview').hidden = isStudy || !data; $('study').hidden = !isStudy || !data; $('nodata').hidden = !!data;
  $('tab-overview').toggleAttribute('aria-current', !isStudy || kind === 'exp');
  $('tab-source').toggleAttribute('aria-current', kind === 'source');
  if ($('tab-overview').hasAttribute('aria-current')) $('tab-overview').setAttribute('aria-current', 'page');
  if ($('tab-source').hasAttribute('aria-current')) $('tab-source').setAttribute('aria-current', 'page');
  if (!data) {
    if (kind === 'exp') { location.hash = '#/'; return; }
    $('n-title').textContent = unreadable ? 'The data file could not be read' : kind === 'source' ? 'No source paper yet' : 'No data yet';
    $('n-text').textContent = unreadable
      ? 'data/studies.json is not valid JSON. It is a generated file: rebuild it with the steps below.'
      : kind === 'source'
        ? 'The source paper and its evidence appear here once the data has been built.'
        : 'There are no experiment records to show. Data is not part of the repository: each copy of the dashboard builds its own from source PDFs.';
    window.scrollTo(0, 0);
  } else if (kind === 'exp') {
    const e = EXPS.find(e => e.id === arg);
    if (!e) { location.hash = '#/'; return; }
    renderRecord(e, sourceOf(e.source) ?? SOURCES[0], `${e.paper}${e.exp ? ', Experiment ' + e.exp : ''}`, `${e.title}. ${e.journal}.`);
  } else if (kind === 'source') {
    // #/source, #/source/<source id> or #/source/<source id>/<field number>
    const s = sourceOf(arg) ?? SOURCES[0];
    renderRecord(s, s, s.short, s.citation, Number(arg2) || 0);
  } else {
    window.scrollTo(0, 0);
  }
}

// Says where the records come from and whether a person has checked them.
function bannerText() {
  const values = [...SOURCES, ...EXPS].flatMap(r => r.fields).filter(f => f.evidence.length);
  const reviewed = values.filter(f => f.status === 'reviewed').length;
  const reviews = SOURCES.filter(s => s.kind === 'review');
  const one = SOURCES.length === 1 ? SOURCES[0] : null;
  const from = one ? `one ${one.kind === 'review' ? 'secondary ' : ''}source, ${one.short},` : `${SOURCES.length} sources`;
  const checked = reviewed ? `${reviewed} of ${values.length} values have been reviewed by a person` : 'have not yet been reviewed by a person';
  const into = !reviews.length ? ''
    : one ? ' Evidence highlights point into that review, not into the original papers.'
    : ` Records coded from a review (${reviews.map(s => s.short).join(', ')}) have evidence highlights that point into the review, not into the original papers.`;
  return `All ${EXPS.length} records were extracted from ${from} and ${checked}.${into}`;
}

if (data) {
  if (isExample) {
    $('banner').classList.add('example');
    $('banner').innerHTML = `<strong>Example data.</strong> These ${EXPS.length} experiments, their papers, statistics and quoted passages are made up to show how the dashboard works. None of it is a research finding. To replace it with your own data, put a PDF in <code>papers/</code>, add its coding as a file in <code>data/sources/</code>, run <code>npm run build-data</code> and reload. Steps are in <a href="README.md" target="_blank" rel="noopener">README.md</a>.`;
  } else {
    $('banner').textContent = bannerText();
  }
  if (SOURCES.length > 1) $('tab-source').textContent = 'Source papers';
  initViewer(SOURCES);
  renderSourceCards();
  renderOverview();
} else {
  $('banner').hidden = true;
}
// The record screen fills the window below the header and the banner. The
// banner's height varies: the example banner wraps onto more lines.
const fitChrome = () => document.documentElement.style.setProperty('--chrome', document.querySelector('.top').offsetHeight + $('banner').offsetHeight + 'px');
fitChrome();
window.addEventListener('resize', fitChrome);
window.addEventListener('hashchange', route);
route();
