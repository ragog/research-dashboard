// Smoke test of the dashboard in a real browser: filtering, the charts, the
// record screen and, when the source PDF is present, the page with highlights.
//
// It drives a headless Chrome or Chromium directly, with no npm package, and
// is skipped when none is found. Set CHROME_PATH to choose the browser.
// It tests whatever data the dashboard shows: data/studies.json or the example.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser, startServer, openPage } from './lib/browser.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const browser = findBrowser();
const skip = !browser ? 'no Chrome or Chromium found, set CHROME_PATH' : typeof WebSocket === 'undefined' ? 'needs Node 22 or newer' : false;

test('dashboard in a browser', { skip }, async t => {
  const server = await startServer(root);
  const page = await openPage(browser, server.url + '/');
  t.after(async () => { await page.close(); server.stop(); });
  const count = sel => page.evaluate(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const text = sel => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);

  await page.waitFor(`location.origin === ${JSON.stringify(server.url)} && document.readyState === 'complete'`);
  const data = await page.evaluate(`(async () => {
    for (const url of ['data/studies.json', 'data/example.json']) {
      const d = await fetch(url).then(r => r.json()).catch(() => null);
      if (d?.experiments?.length) return d;
    }
    return null;
  })()`);
  if (!data) { t.skip('no data to show'); return; }
  const total = data.experiments.length;

  await t.test('overview lists every record, with both charts', async () => {
    await page.waitFor(`document.querySelectorAll('#rows tr').length > 0`);
    assert.equal(await count('#rows tr'), total);
    assert.equal(await text('#tiles .tile .value'), String(total));
    assert.ok(await count('#heatmap .cell:not(.zero)') > 0, 'heatmap has filled cells');
    assert.equal(await count('#pchart .col'), 12, 'p value chart has 6 bands for 2 conditions');
    assert.equal(await count('#sourcecards .source-card'), data.sources.length);
  });

  await t.test('ticking a filter narrows the table, reset restores it', async () => {
    const picked = await page.evaluate(`(() => {
      for (const label of document.querySelectorAll('#facets label')) {
        const n = Number(label.querySelector('i').textContent);
        if (n > 0 && n < ${total}) { label.querySelector('input').click(); return n; }
      }
      return null;
    })()`);
    assert.ok(picked, 'there is a filter option that narrows the list');
    assert.equal(await count('#rows tr'), picked);
    assert.equal(await count('#chips .chip'), 1);
    assert.equal(await text('#chips .muted'), `${picked} of ${total} experiments shown`);
    assert.equal(await text('#tiles .tile .value'), String(picked));
    await page.evaluate(`document.getElementById('reset').click()`);
    assert.equal(await count('#rows tr'), total);
    assert.equal(await count('#chips .chip'), 0);
  });

  await t.test('clicking a heatmap cell filters to that cell', async () => {
    const n = await page.evaluate(`(() => { const c = document.querySelector('#heatmap .cell:not(.zero)'); c.click(); return Number(c.textContent); })()`);
    assert.equal(await count('#rows tr'), n);
    assert.equal(await count('#chips .chip'), 2);
    await page.evaluate(`document.getElementById('reset').click()`);
  });

  // An experiment whose opening value has a passage in a PDF that is present.
  const withPdf = data.experiments.find(e => {
    const pdf = data.sources.find(s => s.id === e.source)?.pdf;
    return pdf && fs.existsSync(path.join(root, pdf)) && e.fields.some(f => f.group === 'Parameters' && f.evidence.length);
  });
  const exp = withPdf ?? data.experiments[0];

  await t.test('a record opens with its values, without scrolling the window', async () => {
    await page.evaluate(`location.hash = '#/exp/${exp.id}'`);
    await page.waitFor(`!document.getElementById('study').hidden && document.querySelector('#fieldlist .field.on')`);
    assert.equal(await count('#fieldlist .field'), exp.fields.length);
    assert.ok((await text('#s-title')).startsWith(exp.paper));
    assert.ok(await page.evaluate(`document.documentElement.scrollHeight <= innerHeight`), 'the record screen fits the window');
  });

  await t.test('the PDF page is drawn with the selected passage highlighted', { skip: !withPdf && 'no source PDF in papers/' }, async () => {
    const field = exp.fields.find(f => f.group === 'Parameters' && f.evidence.length);
    const passage = data.passages[field.evidence[0]];
    const source = data.sources.find(s => s.id === passage.source);
    await page.waitFor(`document.querySelector('#v-hl .hl.on')`);
    assert.equal(await text('#v-name'), source.pdf.split('/').pop());
    assert.equal(await text('#v-page'), String(passage.page));
    assert.equal(await text('#v-pages'), String(source.pages));
    assert.equal(await count('#v-hl .hl.on'), passage.rects.length);
    assert.ok(await page.evaluate(`document.getElementById('v-msg').hidden`), 'no error message in the viewer');
    // The page is painted: the canvas holds pixels that are not blank.
    await page.waitFor(`(() => {
      const c = document.getElementById('v-canvas');
      const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < px.length; i += 4 * 97) if (px[i + 3] && px[i] < 128) return true;
      return false;
    })()`);
    // The highlight lies inside the page and inside the visible part of the viewer.
    const inside = await page.evaluate(`(() => {
      const r = document.querySelector('#v-hl .hl.on').getBoundingClientRect();
      const p = document.getElementById('v-pagebox').getBoundingClientRect(), s = document.getElementById('v-scroll').getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left >= p.left && r.right <= p.right && r.top >= p.top && r.bottom <= p.bottom && r.top >= s.top && r.bottom <= s.bottom;
    })()`);
    assert.ok(inside);
  });

  await t.test('the source tab shows what was coded about the source', async () => {
    await page.evaluate(`document.getElementById('tab-source').click()`);
    await page.waitFor(`location.hash.startsWith('#/source') && document.querySelector('#fieldlist .field.on')`);
    assert.equal(await text('#s-title'), data.sources[0].short);
    assert.equal(await count('#fieldlist .field'), data.sources[0].fields.length);
  });
});
