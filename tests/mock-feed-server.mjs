// Mock: puerto A sirve la página y /img/*.svg; puerto B ejecuta el Code-feed.gs REAL con los simuladores de Apps Script.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../../apps-script/tests/gas-sim.mjs';
export const WRITE = 'test-write-token';
export const READ = 'test-read-key';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GS = path.resolve(ROOT, '..', 'apps-script', 'Code-feed.gs');
const COLORS = ['#1fa463', '#f0a030', '#5b8def', '#d64545', '#8b5cf6'];
const svg = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="210" height="210" viewBox="0 0 210 210"><rect width="210" height="210" fill="${COLORS[n % 5]}"/><text x="105" y="120" font-size="64" text-anchor="middle" fill="#fff" font-family="sans-serif">${n}</text></svg>`;
export function startMock({ gsPath = GS } = {}) {
  const gas = load(gsPath, { writeToken: WRITE, readKey: READ });
  const log = [];
  const page = http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    const m = p.match(/^\/img\/(\d+)\.svg$/);
    if (m) { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(svg(Number(m[1]))); }
    const file = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('no encontrado'); }
    const type = file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.json') ? 'application/json' : 'text/plain';
    res.writeHead(200, { 'Content-Type': type });
    res.end(fs.readFileSync(file));
  });
  const api = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    if (u.pathname !== '/exec') { res.writeHead(404, cors); return res.end(); }
    const reply = (out, reqBytes, extra) => {
      const text = out.getContent();
      log.push({ method: req.method, reqBytes, resBytes: Buffer.byteLength(text), query: u.search, ...extra });
      res.writeHead(200, { 'Content-Type': 'application/json', ...cors });
      res.end(text);
    };
    if (req.method === 'POST') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        reply(gas.doPost({ postData: { contents: body.toString('utf8') } }), body.length);
      });
      return;
    }
    const parameter = {};
    for (const [k, v] of u.searchParams) parameter[k] = v;
    reply(gas.doGet({ parameter }), 0, { since: u.searchParams.get('since') });
  });
  return new Promise((resolve) => {
    page.listen(0, '127.0.0.1', () => api.listen(0, '127.0.0.1', () => resolve({
      pageUrl: `http://127.0.0.1:${page.address().port}/`,
      execUrl: `http://127.0.0.1:${api.address().port}/exec`,
      log, gas, store: gas.props.store,
      close: () => { page.close(); api.close(); },
    })));
  });
}
