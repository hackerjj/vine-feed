import { createRequire } from 'node:module';
import fs from 'node:fs';
import { startMock, WRITE, READ } from './mock-feed-server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/jairmag/Documents/2026/Dev/16/Vine/aws/node_modules/playwright');

const base = JSON.parse(fs.readFileSync('/Users/jairmag/Documents/2026/Dev/16/Vine/vine-feed/feed-contract.example.json', 'utf8'));
const mock = await startMock();
const publish = async (ageMs) => {
  const feed = { ...base, publishedAt: new Date(Date.now() - ageMs).toISOString() };
  const r = await fetch(mock.execUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token: WRITE, feed }) });
  const j = await r.json();
  if (!j.ok) throw new Error('publicación falló: ' + JSON.stringify(j));
  return feed;
};
const results = [];
const check = async (name, fn) => {
  try { await fn(); console.log('PASS', name); results.push(true); }
  catch (e) { console.log('FAIL', name, '-', e.message); results.push(false); }
};
const assert = (c, m) => { if (!c) throw new Error(m); };
const configure = async (page, key) => {
  await page.goto(mock.pageUrl);
  await page.evaluate(([u, k]) => localStorage.setItem('vine_feed_cfg', JSON.stringify({ url: u, key: k })), [mock.execUrl, key]);
  await page.reload();
};

const browser = await chromium.launch();
try {
  let feed;
  await check('1 renderiza productos con clave correcta', async () => {
    feed = await publish(60 * 1000);
    const page = await browser.newPage();
    await configure(page, READ);
    await page.waitForSelector('#products .card');
    assert((await page.locator('#products .card').count()) === feed.products.length, 'conteo');
    const txt = await page.locator('#products').innerText();
    assert(txt.includes(feed.products[0].title), 'título');
    assert(txt.includes(feed.products[0].price), 'precio');
    assert(txt.includes('Vendimia'), 'etiqueta de cola');
    await page.close();
  });
  await check('2 botón Pedir apunta a searchUrl', async () => {
    const page = await browser.newPage();
    await configure(page, READ);
    await page.waitForSelector('#products .card');
    const href = await page.locator('#products .pedir').first().getAttribute('href');
    assert(href === feed.products[0].searchUrl, 'href ' + href);
    await page.close();
  });
  await check('3 clave incorrecta muestra Acceso denegado', async () => {
    const page = await browser.newPage();
    await configure(page, 'mala');
    await page.waitForSelector('#status .badge');
    assert((await page.locator('#status').innerText()).includes('Acceso denegado'), 'sin mensaje');
    assert((await page.locator('#products .card').count()) === 0, 'lista productos');
    await page.close();
  });
  await check('4 badge de dato viejo rojo y luego verde', async () => {
    await publish(20 * 60 * 1000);
    const page = await browser.newPage();
    await configure(page, READ);
    await page.waitForSelector('#status .badge.bad');
    assert((await page.locator('#status').innerText()).includes('Sin actualización reciente'), 'texto rojo');
    await publish(0);
    await page.click('#btn-refresh');
    await page.waitForSelector('#status .badge.ok');
    await page.close();
  });
  await check('5 modal de versiones abre y Escape cierra', async () => {
    const page = await browser.newPage();
    await page.goto(mock.pageUrl);
    await page.click('#ver-btn');
    await page.waitForSelector('#vh-backdrop.open');
    assert((await page.locator('#vh-title').innerText()).includes('Historial de versiones'), 'título modal');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#vh-backdrop:not(.open)', { state: 'attached' });
    await page.close();
  });
} finally {
  await browser.close();
  mock.close();
}
const ok = results.length === 5 && results.every(Boolean);
console.log(ok ? 'TODOS PASS' : 'HAY FALLOS');
process.exit(ok ? 0 : 1);
