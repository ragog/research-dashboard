// PDF viewer with evidence highlights. Highlight rectangles are stored in
// PDF points in the data file, so this module only converts them to screen
// coordinates. It never searches the text itself.
//
// Every evidence passage names its source. The viewer shows the PDF of the
// source whose passage is selected, and loads each PDF once, when first needed.

const el = id => document.getElementById(id);
let pdfjs = null;
const docs = new Map();   // PDF url -> promise of the loaded document
let pdfOf = new Map();    // source id -> PDF url, or null for a source without a PDF
let current;              // id of the source being shown
let doc = null, pageNo = 1, zoom = 1, token = 0, task = null;
let marks = [];           // highlights on the current source's PDF: [{page, rects, on}]

function load(url) {
  if (!docs.has(url)) {
    const loading = (async () => {
      pdfjs ??= await import('/pdfjs/legacy/build/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/legacy/build/pdf.worker.mjs';
      return pdfjs.getDocument({
        url, cMapUrl: '/pdfjs/cmaps/', standardFontDataUrl: '/pdfjs/standard_fonts/',
        wasmUrl: '/pdfjs/wasm/', iccUrl: '/pdfjs/iccs/',
      }).promise;
    })();
    loading.catch(() => docs.delete(url)); // a failed load is retried next time
    docs.set(url, loading);
  }
  return docs.get(url);
}

function message(...parts) {
  el('v-pagebox').hidden = true;
  document.querySelectorAll('.viewer-bar .pager').forEach(p => (p.hidden = true));
  const m = el('v-msg');
  m.hidden = false;
  m.replaceChildren(...parts);
}

function fail(err, url) {
  console.error(err);
  const code = document.createElement('code'), small = document.createElement('small');
  code.textContent = url;
  small.textContent = String(err.message || err);
  message('The PDF could not be displayed. The quoted passages on the left are still the extracted evidence.',
    document.createElement('br'), document.createElement('br'),
    'Check that ', code, ' exists and that the page is served by ', Object.assign(document.createElement('code'), { textContent: 'npm start' }), '.',
    document.createElement('br'), small);
}

async function render(scrollToActive) {
  const my = ++token;
  const url = pdfOf.get(current) ?? null;
  el('v-name').textContent = url ? url.split('/').pop() : 'No PDF for this source';
  // A source without a PDF, such as the made-up example. The quoted passages
  // in the record are then the only evidence there is to show.
  if (!url) {
    doc = null;
    message('This source has no PDF, so there is no page to show or highlight. The quoted passages on the left are the evidence. With your own data, the source PDF opens here with the selected passage highlighted.');
    return;
  }
  try {
    const loaded = await load(url);
    if (task) { try { task.cancel(); await task.promise; } catch { /* cancelled */ } }
    if (my !== token) return;
    doc = loaded;
    pageNo = Math.min(Math.max(1, pageNo), doc.numPages);
    const page = await doc.getPage(pageNo);
    if (my !== token) return;
    const base = page.getViewport({ scale: 1 });
    const fit = Math.max(0.6, (el('v-scroll').clientWidth - 48) / base.width);
    const vp = page.getViewport({ scale: Math.min(fit, 1.7) * zoom });
    const dpr = window.devicePixelRatio || 1;
    const canvas = el('v-canvas'), box = el('v-pagebox');
    canvas.width = Math.floor(vp.width * dpr); canvas.height = Math.floor(vp.height * dpr);
    canvas.style.width = box.style.width = vp.width + 'px';
    canvas.style.height = box.style.height = vp.height + 'px';
    box.hidden = false; el('v-msg').hidden = true;
    document.querySelectorAll('.viewer-bar .pager').forEach(p => (p.hidden = false));

    // Highlights first, so they appear even while the page is still painting.
    const hl = el('v-hl');
    hl.replaceChildren();
    let first = null;
    for (const m of marks.filter(m => m.page === pageNo)) {
      for (const [x, y, w, h] of m.rects) {
        const [x1, y1] = vp.convertToViewportPoint(x, y);
        const [x2, y2] = vp.convertToViewportPoint(x + w, y + h);
        const d = document.createElement('div');
        d.className = 'hl' + (m.on ? ' on' : '');
        Object.assign(d.style, { left: Math.min(x1, x2) + 'px', top: Math.min(y1, y2) + 'px', width: Math.abs(x2 - x1) + 'px', height: Math.abs(y2 - y1) + 'px' });
        hl.append(d);
        if (m.on && !first) first = d;
      }
    }
    el('v-page').textContent = pageNo; el('v-pages').textContent = doc.numPages;
    el('v-prev').disabled = pageNo <= 1; el('v-next').disabled = pageNo >= doc.numPages;
    el('v-zoom').textContent = Math.round(zoom * 100) + '%';
    if (scrollToActive && first) first.scrollIntoView({ block: 'center' });
    else if (scrollToActive) el('v-scroll').scrollTop = 0;

    task = page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
    await task.promise;
  } catch (err) {
    if (err?.name === 'RenderingCancelledException') return;
    if (my === token) fail(err, url);
  }
}

// sources: [{ id, pdf }] from the data file. No PDF is loaded here.
export function initViewer(sources) {
  pdfOf = new Map(sources.map(s => [s.id, s.pdf ?? null]));
  const turn = by => { if (doc && pageNo + by >= 1 && pageNo + by <= doc.numPages) { pageNo += by; render(false); el('v-scroll').scrollTop = 0; } };
  el('v-prev').onclick = () => turn(-1);
  el('v-next').onclick = () => turn(1);
  el('v-in').onclick = () => { zoom = Math.min(2.5, zoom + 0.2); render(false); };
  el('v-out').onclick = () => { zoom = Math.max(0.6, zoom - 0.2); render(false); };
  let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!el('study').hidden) render(false); }, 150); });
}

// all: every evidence passage of the open record. active: the selected ones.
// The PDF shown is that of the selected passage. With nothing selected, the
// viewer stays where it is if that source belongs to the record, and otherwise
// opens `fallbackSource`, the source the record was coded from.
export function showEvidence(all, active, fallbackSource) {
  const source = active[0]?.source ?? (all.some(e => e.source === current) ? current : fallbackSource);
  if (source !== current) { current = source; pageNo = 1; }
  marks = [...new Set(all)].filter(e => e.source === current).map(e => ({ page: e.page, rects: e.rects, on: active.includes(e) }));
  pageNo = active[0]?.page ?? pageNo;
  return render(true);
}
