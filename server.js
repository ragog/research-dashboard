// Minimal static server for the prototype. No dependencies.
// Serves the repo root, and exposes PDF.js from node_modules under /pdfjs/.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const pdfjs = path.join(root, 'node_modules', 'pdfjs-dist');
const port = Number(process.env.PORT) || 4173;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.pdf': 'application/pdf',
  '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.md': 'text/plain; charset=utf-8',
};
// A fresh clone has no data file yet. Answer with an empty dataset instead of
// a 404, so the dashboard can show its empty state without a network error.
const dataFile = path.join(root, 'data', 'studies.json');
const noData = JSON.stringify({ sources: [], passages: {}, experiments: [] });

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const base = p.startsWith('/pdfjs/') ? pdfjs : root;
  const file = path.join(base, p.startsWith('/pdfjs/') ? p.slice(7) : p);
  if (!file.startsWith(base + path.sep) || p.includes('/.git')) { res.writeHead(403).end('Forbidden'); return; }
  fs.readFile(file, (err, buf) => {
    if (err && file === dataFile && err.code === 'ENOENT') {
      res.writeHead(200, { 'Content-Type': types['.json'], 'Cache-Control': 'no-store' }).end(noData);
      return;
    }
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(buf);
  });
}).listen(port, '127.0.0.1', () => console.log(`Dashboard running at http://localhost:${port}`));
