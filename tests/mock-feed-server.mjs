// Mock sin dependencias: puerto A sirve la página, puerto B imita el Apps Script (/exec).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const WRITE = 'test-write-token';
export const READ = 'test-read-key';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function startMock() {
  let feed = null;
  const page = http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    const file = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('no encontrado');
    }
    const type = file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.json') ? 'application/json' : 'text/plain';
    res.writeHead(200, { 'Content-Type': type });
    res.end(fs.readFileSync(file));
  });
  const api = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const send = (o) => {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify(o));
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' });
      return res.end();
    }
    if (u.pathname !== '/exec') { res.writeHead(404); return res.end(); }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        try {
          const p = JSON.parse(body || '{}');
          if (p.token !== WRITE) return send({ ok: false, error: 'token' });
          feed = p.feed === undefined ? null : p.feed;
          send({ ok: true });
        } catch (e) { send({ ok: false, error: 'json' }); }
      });
      return;
    }
    if (u.searchParams.get('key') === READ) return send({ ok: true, feed, serverTime: new Date().toISOString() });
    send({ ok: false, error: 'forbidden' });
  });
  return new Promise((resolve) => {
    page.listen(0, '127.0.0.1', () => api.listen(0, '127.0.0.1', () => resolve({
      pageUrl: `http://127.0.0.1:${page.address().port}/`,
      execUrl: `http://127.0.0.1:${api.address().port}/exec`,
      close: () => { page.close(); api.close(); },
    })));
  });
}
