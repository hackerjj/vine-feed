// Pruebas de navegador (Playwright) con el Code-feed.gs real y ~900 productos.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { startMock, WRITE, READ } from './mock-feed-server.mjs';
import { buildFeedV2, fnv, titles } from './gen-feed.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/jairmag/Documents/2026/Dev/16/Vine/aws/node_modules/playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(here, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const mock = await startMock();
const imgBase = mock.pageUrl;
const N = 900;
let feed = buildFeedV2({ n: N, goneN: 120, imgBase });
const results = [];
const check = async (name, fn) => {
  try { await fn(); console.log('PASS', name); results.push(true); }
  catch (e) { console.log('FAIL', name, '-', e.message); results.push(false); }
};
const assert = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => assert(a === b, `${m}: esperado ${b}, obtenido ${a}`);
const post = async (body) => {
  const r = await fetch(mock.execUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  return r.json();
};
const publish = async (f, ageMs = 0, monitorActive = true) => {
  const publishedAt = new Date(Date.now() - ageMs).toISOString();
  feed = { ...f, publishedAt, monitorActive };
  const j = await post({ token: WRITE, feed, hash: fnv(feed), publishedAt, monitorActive });
  if (!j.ok) throw new Error('publicación falló: ' + JSON.stringify(j));
  return feed;
};
const searchUrl = (t) => 'https://www.amazon.com.mx/vine/vine-items?search=' + encodeURIComponent(
  String(t).normalize('NFC').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 4).join(' '));
const money = (n) => '$' + Math.round(n).toLocaleString('es-MX');
const fmtS = (ms) => { const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min'; };
const P = () => feed.p.map((r) => ({ asin: r[0], title: r[1], img: r[2], price: r[3], first: r[5] * 1000, radar: r[6], rating: r[7] / 10, reviews: r[8], isNew: !!(r[9] & 1) }));
const G = () => feed.g.map((r) => ({ asin: r[0], title: r[1], price: r[3], first: r[5] * 1000, gone: r[6] * 1000, approx: !!r[7] }));
const browser = await chromium.launch();
const newCtx = async (opts = {}) => {
  const ctx = await browser.newContext(opts);
  await ctx.route('https://m.media-amazon.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#888"/></svg>' }));
  await ctx.route('https://www.amazon.com.mx/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html>ok</html>' }));
  return ctx;
};
const open = async (ctx, key = READ, errors) => {
  const page = await ctx.newPage();
  if (errors) { page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); }); }
  await page.goto(mock.pageUrl);
  await page.evaluate(([u, k]) => localStorage.setItem('vine_feed_cfg', JSON.stringify({ url: u, key: k })), [mock.execUrl, key]);
  await page.reload();
  return page;
};
const shownText = (page) => page.locator('#shown').innerText();
const cardCount = (page) => page.locator('#products .card').count();
const setSel = async (page, id, v) => { await page.selectOption('#' + id, v); await page.evaluate(() => window.scrollTo(0, 0)); };
const expandAll = async (page, sel = '#more-list') => {
  for (let i = 0; i < 40; i++) {
    if (await page.locator(sel).isHidden()) break;
    await page.click(sel);
  }
};

try {
  await publish(feed, 30 * 1000);
  const ctx = await newCtx();
  const errors = [];
  let page = await open(ctx, READ, errors);
  await page.waitForSelector('#products .card');

  await check('1 por defecto: Todos, Nuevos primero, 60 en la primera tanda', async () => {
    eq(await page.inputValue('#f-filter'), 'all', 'filtro');
    eq(await page.inputValue('#f-sort'), 'new', 'orden');
    eq(await cardCount(page), 60, 'tarjetas iniciales');
    assert((await shownText(page)).includes(`Mostrando ${N} de ${N}`), 'texto Mostrando: ' + await shownText(page));
    eq(await page.locator('#products .card').first().getAttribute('data-asin'), feed.p[0][0], 'primer producto');
    assert(await page.locator('#products .card').first().locator('.tag-new').count() === 1, 'etiqueta NUEVO');
  });

  await check('2 foto rota cambia a bloque Sin foto; las demás cargan; imgId se arma a Amazon', async () => {
    await page.waitForSelector('#products .card:first-child .nophoto');
    const second = page.locator('#products .card').nth(8).locator('img');
    await second.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => { const i = document.querySelectorAll('#products .card')[8].querySelector('img'); return i && i.complete && i.naturalWidth > 0; });
    const srcs = await page.$$eval('#products img', (els) => els.map((e) => e.getAttribute('src')));
    assert(srcs.some((s) => s === 'https://m.media-amazon.com/images/I/ID1abcXYZ._SS210_.jpg'), 'URL de Amazon reconstruida');
    const a = await page.locator('#products img').first().getAttribute('loading');
    eq(a, 'lazy', 'loading');
  });

  await check('3 los ~900 productos se pintan en tandas (scroll y Mostrar más), todos con foto o bloque', async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForFunction(() => document.querySelectorAll('#products .card').length > 60, null, { timeout: 5000 });
    await expandAll(page);
    eq(await cardCount(page), N, 'tarjetas totales');
    const withPhoto = await page.$$eval('#products .card', (cs) => cs.filter((c) => c.querySelector('img') || c.querySelector('.nophoto')).length);
    eq(withPhoto, N, 'tarjetas con foto o bloque');
    assert(await page.locator('#more-list').isHidden(), 'botón oculto al terminar');
  });

  await check('4 filtros: nuevos, radar, favoritos vacío, $500+, $1,000+, $2,000+, búsqueda', async () => {
    const ps = P();
    const cases = [['new', ps.filter((p) => p.isNew).length], ['radar', ps.filter((p) => p.radar >= 55).length], ['favorites', 0],
      ['500', ps.filter((p) => p.price >= 500).length], ['1000', ps.filter((p) => p.price >= 1000).length], ['2000', ps.filter((p) => p.price >= 2000).length]];
    for (const [v, n] of cases) {
      await setSel(page, 'f-filter', v);
      assert((await shownText(page)).includes(`Mostrando ${n} de ${N}`), `filtro ${v}: ${await shownText(page)} (esperado ${n})`);
      eq(await cardCount(page), Math.min(60, n), 'tarjetas filtro ' + v);
    }
    await setSel(page, 'f-filter', 'all');
    const word = ps[5].title.split(/\s+/).find((w) => w.length >= 6 && /[áéíóúñ]/i.test(w)) || ps[5].title.split(/\s+/).find((w) => w.length >= 6);
    const exp = ps.filter((p) => p.title.toLowerCase().includes(word.toLowerCase())).length;
    await page.fill('#f-search', word);
    assert((await shownText(page)).includes(`Mostrando ${exp} de ${N}`), `búsqueda "${word}": ${await shownText(page)} (esperado ${exp})`);
    await page.fill('#f-search', '');
  });

  await check('5 órdenes: radar, precio, calificación', async () => {
    const ps = P();
    await setSel(page, 'f-sort', 'radar');
    const maxR = Math.max(...ps.map((p) => p.radar));
    const t0 = await page.locator('#products .card').first().textContent();
    assert(t0.includes('RADAR ' + maxR), 'radar máximo ' + maxR + ' en: ' + t0.replace(/\n/g, ' ').slice(0, 160));
    await setSel(page, 'f-sort', 'price');
    const pr = (await page.locator('#products .card').first().locator('.price').textContent()).trim();
    assert(pr === money(Math.max(...ps.map((p) => p.price))), 'precio máximo: página "' + pr + '" esperado "' + money(Math.max(...ps.map((p) => p.price))) + '"');
    await setSel(page, 'f-sort', 'rating');
    const best = ps.slice().sort((a, b) => b.rating - a.rating || b.reviews - a.reviews)[0];
    assert((await page.locator('#products .card').first().textContent()).includes(best.rating.toFixed(1) + '/5 (' + best.reviews + ')'), 'mejor calificación');
    await setSel(page, 'f-sort', 'new');
  });

  await check('6 tira del radar (8) y contadores; clic en la tira filtra por radar', async () => {
    const ps = P();
    eq(await page.locator('#strip .chip').count(), 8, 'chips');
    const vals = await page.$$eval('#stats .stat b', (b) => b.map((x) => x.textContent));
    eq(vals[0], String(N), 'total'); eq(vals[1], String(ps.filter((p) => p.isNew).length), 'nuevos');
    eq(vals[2], String(ps.filter((p) => p.radar >= 55).length), 'radar');
    eq(vals[4], money(Math.max(...ps.map((p) => p.price))), 'mayor precio');
    await page.locator('#strip .chip').first().click();
    eq(await page.inputValue('#f-filter'), 'radar', 'filtro tras clic');
    await setSel(page, 'f-filter', 'all'); await setSel(page, 'f-sort', 'new');
  });

  await check('7 Pedir abre el searchUrl esperado (reconstruido con acentos)', async () => {
    const first = page.locator('#products .card').first();
    const href = await first.locator('a.pedir').getAttribute('href');
    eq(href, searchUrl(feed.p[0][1]), 'href');
    eq(await first.locator('a.pedir').getAttribute('target'), '_blank', 'target');
    assert((await first.locator('a.pedir').getAttribute('rel')).includes('noopener'), 'rel');
    const [popup] = await Promise.all([page.waitForEvent('popup'), first.locator('a.pedir').click()]);
    eq(popup.url(), searchUrl(feed.p[0][1]), 'URL del popup');
    await popup.close();
    eq(await first.locator('a.ver-link').getAttribute('href'), 'https://www.amazon.com.mx/dp/' + feed.p[0][0], 'Ver');
  });

  await check('8 favoritos e ignorados persisten tras recargar; chip Ignorados restaura', async () => {
    const a0 = feed.p[0][0], a1 = feed.p[1][0];
    await page.locator(`#products .card[data-asin="${a0}"] [data-act=fav]`).click();
    await page.locator(`#products .card[data-asin="${a1}"] [data-act=ign]`).click();
    assert((await page.evaluate(() => localStorage.getItem('vine_feed_fav'))).includes(a0), 'LS fav');
    assert((await page.evaluate(() => localStorage.getItem('vine_feed_ign'))).includes(a1), 'LS ign');
    await page.reload();
    await page.waitForSelector('#products .card');
    eq(await page.locator(`#products .card[data-asin="${a0}"] [data-act=fav]`).innerText(), 'Favorito', 'favorito tras recarga');
    eq(await page.locator(`#products .card[data-asin="${a1}"]`).count(), 0, 'ignorado oculto');
    eq((await page.locator('#btn-ign').innerText()).trim(), 'Ignorados (1)', 'chip');
    await setSel(page, 'f-filter', 'favorites');
    eq(await cardCount(page), 1, 'sólo favoritos');
    await setSel(page, 'f-filter', 'all');
    await page.click('#btn-ign');
    eq(await cardCount(page), 1, 'vista de ignorados');
    await page.locator(`#products .card[data-asin="${a1}"] [data-act=ign]`).click();
    await page.click('#btn-ign');
    eq(await page.locator(`#products .card[data-asin="${a1}"]`).count(), 1, 'restaurado');
    await page.locator(`#products .card[data-asin="${a0}"] [data-act=fav]`).click();
  });

  await check('9 Se nos fueron: ventanas, modos, orden, $1,500+ y resumen', async () => {
    await page.click('#tab-gone');
    const now = Date.now();
    const gs = G(), ps = P();
    const goneSet = new Set(gs.map((g) => g.asin));
    const calc = (hours, mode, exp) => {
      const since = now - hours * 3600e3;
      let pool = gs.map((g) => ({ ...g })).concat(ps.filter((p) => !goneSet.has(p.asin)).map((p) => ({ ...p, gone: 0, approx: false })));
      pool = pool.filter((e) => e.first >= since && (!exp || e.price >= 1500));
      const gone = pool.filter((e) => e.gone);
      return { all: pool, gone, list: mode === 'gone' ? gone : pool };
    };
    for (const [h, mode, exp] of [[24, 'gone', false], [12, 'gone', false], [96, 'gone', false], [24, 'all', false], [96, 'gone', true]]) {
      await setSel(page, 'g-window', String(h)); await setSel(page, 'g-show', mode);
      if (exp !== await page.isChecked('#g-exp')) await page.click('#g-exp');
      const c = calc(h, mode, exp);
      const sum = await page.locator('#g-sum').innerText();
      assert(sum.includes(`aparecieron ${c.all.length} productos nuevos y ${c.gone.length} ya no están`), `resumen ${h}/${mode}/${exp}: "${sum.slice(0, 120)}" esperado ${c.all.length}/${c.gone.length}`);
      eq(await page.locator('#gone .card').count(), Math.min(60, c.list.length), `tarjetas ${h}/${mode}/${exp}`);
    }
    await setSel(page, 'g-window', '24'); await setSel(page, 'g-show', 'gone');
    if (await page.isChecked('#g-exp')) await page.click('#g-exp');
    const c = calc(24, 'gone', false);
    const lasted = c.gone.filter((e) => !e.approx).map((e) => e.gone - e.first).sort((a, b) => a - b);
    const sum = await page.locator('#g-sum').innerText();
    assert(sum.includes(`${lasted.filter((x) => x <= 20000).length} duraron 20 s o menos`), 'duraron 20 s: ' + sum);
    assert(sum.includes('Duración típica: ' + fmtS(lasted[Math.floor(lasted.length / 2)])), 'mediana: ' + sum);
    await setSel(page, 'g-sort', 'fastest');
    const g0 = await page.locator('#gone .card').first().textContent();
    assert(g0.includes('duró ~' + fmtS(lasted[0])), 'más rápido primero (esperado ' + fmtS(lasted[0]) + '): ' + g0.replace(/\n/g, ' ').slice(0, 200));
    await setSel(page, 'g-sort', 'price');
    const gp = (await page.locator('#gone .card').first().locator('.price').textContent()).trim();
    assert(gp === money(Math.max(...c.gone.map((e) => e.price))), 'precio mayor primero: "' + gp + '" esperado "' + money(Math.max(...c.gone.map((e) => e.price))) + '"');
    assert((await page.locator('#gone').textContent()).includes('duración aproximada') || c.gone.every((e) => !e.approx), 'texto de duración aproximada');
    await setSel(page, 'g-sort', 'newest');
    await page.click('#tab-list');
  });

  await check('10 modal del historial abre, muestra v1.1.0 y Escape cierra', async () => {
    assert((await page.locator('#ver-btn').innerText()).startsWith('v1.1.0 — build '), 'texto de versión');
    await page.click('#ver-btn');
    await page.waitForSelector('#vh-backdrop.open');
    assert((await page.locator('#vh-title').innerText()).includes('Historial de versiones'), 'título');
    assert((await page.locator('.vh-body').innerText()).includes('v1.1.0'), 'entrada v1.1.0');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#vh-backdrop:not(.open)', { state: 'attached' });
  });

  await check('11 refresco con unchanged no repinta y actualiza la frescura; cambio real sí repinta', async () => {
    await publish(feed, 20 * 1000);
    await page.click('#btn-refresh');
    await page.waitForTimeout(600);
    await page.evaluate(() => { const c = document.querySelector('#products .card'); c.__marca = 1; window.__c = c; });
    const before = mock.log.length;
    await page.click('#btn-refresh');
    await page.waitForFunction((n) => true, before);
    await page.waitForTimeout(700);
    const last = mock.log.filter((l) => l.method === 'GET').pop();
    assert(last.since && last.since.length >= 4, 'GET con since: ' + last.query);
    assert(last.resBytes < 400, 'respuesta unchanged pequeña: ' + last.resBytes);
    assert(await page.evaluate(() => document.contains(window.__c) && window.__c.__marca === 1), 'la tarjeta se repintó con unchanged');
    // latido: nuevo publishedAt, mismo hash
    await post({ token: WRITE, hb: { hash: fnv(feed), publishedAt: new Date().toISOString(), monitorActive: true } });
    await page.click('#btn-refresh');
    await page.waitForTimeout(500);
    assert((await page.locator('#status').innerText()).includes('Actualizado hace'), 'frescura tras latido');
    assert(await page.evaluate(() => document.contains(window.__c)), 'latido no repinta');
    // cambio real
    const f2 = JSON.parse(JSON.stringify(feed)); f2.p[3][3] = 12345;
    await publish(f2, 0);
    await page.click('#btn-refresh');
    await page.waitForFunction(() => !document.contains(window.__c), null, { timeout: 5000 });
    await publish(buildFeedV2({ n: N, goneN: 120, imgBase }), 0);
  });

  await check('12 lectura "inconsistent" conserva lo pintado', async () => {
    await page.route(mock.execUrl + '*', (r) => r.request().method() === 'GET'
      ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: false, api: 2, error: 'inconsistent' }) })
      : r.continue());
    const n = await cardCount(page);
    await page.click('#btn-refresh');
    await page.waitForTimeout(500);
    eq(await cardCount(page), n, 'tarjetas conservadas');
    await page.unroute(mock.execUrl + '*');
  });

  await check('13 dato viejo se pinta rojo; monitor detenido avisa; luego verde', async () => {
    await publish(feed, 20 * 60 * 1000);
    await page.click('#btn-refresh');
    await page.waitForSelector('#status .badge.bad');
    assert((await page.locator('#status').innerText()).includes('Sin actualización reciente'), 'texto rojo');
    await publish(feed, 0, false);
    await page.click('#btn-refresh');
    await page.waitForFunction(() => /detenido/.test(document.querySelector('#status').innerText));
    await publish(feed, 0, true);
    await page.click('#btn-refresh');
    await page.waitForSelector('#status .badge.ok');
  });

  await check('14 clave incorrecta muestra Acceso denegado y no lista productos', async () => {
    const p2 = await open(ctx, 'mala');
    await p2.waitForSelector('#status .badge');
    assert((await p2.locator('#status').innerText()).includes('Acceso denegado'), 'sin mensaje');
    eq(await p2.locator('#products .card').count(), 0, 'productos');
    await p2.close();
  });

  await check('15 link #u=&k= configura sin pedir nada', async () => {
    const c2 = await newCtx();
    const p2 = await c2.newPage();
    await p2.goto(mock.pageUrl + '#u=' + encodeURIComponent(mock.execUrl) + '&k=' + encodeURIComponent(READ));
    await p2.waitForSelector('#products .card');
    assert(await p2.locator('#settings').isHidden(), 'ajustes visibles');
    assert((await p2.evaluate(() => localStorage.getItem('vine_feed_cfg'))).includes(READ), 'LS');
    await c2.close();
  });

  await check('16 reloj corregido: celular con 3 h de desfase sigue en verde y con edades correctas', async () => {
    const c2 = await newCtx();
    await c2.addInitScript(() => { const o = Date.now.bind(Date); Date.now = () => o() + 3 * 3600e3; });
    const p2 = await open(c2);
    await p2.waitForSelector('#status .badge.ok');
    const t = await p2.locator('#products .card').first().textContent();
    assert(/Detectado hace \d+ (s|min)/.test(t), 'edad: ' + t.slice(-80));
    await c2.close();
  });

  await check('17 feed v1 viejo se pinta sin errores en consola', async () => {
    const v1 = JSON.parse(fs.readFileSync(path.join(here, '..', 'feed-contract.v1.example.json'), 'utf8'));
    const shift = Date.now() - Date.parse(v1.publishedAt);
    const mv = (s) => new Date(Date.parse(s) + shift).toISOString();
    v1.publishedAt = mv(v1.publishedAt);
    v1.products.forEach((p) => { p.firstSeenAt = mv(p.firstSeenAt); });
    v1.gone.forEach((g) => { g.firstSeenAt = mv(g.firstSeenAt); g.goneAt = mv(g.goneAt); });
    const j = await post({ token: WRITE, feed: v1 });
    assert(j.ok, 'publicar v1 ' + JSON.stringify(j));
    const errs = [];
    const c2 = await newCtx();
    const p2 = await open(c2, READ, errs);
    await p2.waitForSelector('#products .card');
    eq(await p2.locator('#products .card').count(), v1.products.length, 'tarjetas v1');
    const want = v1.products[0];
    eq(await p2.locator('#products .card[data-asin="' + want.asin + '"] a.pedir').getAttribute('href'), want.searchUrl, 'searchUrl v1');
    await p2.click('#tab-gone');
    eq(await p2.locator('#gone .card').count(), v1.gone.length, 'se fueron v1');
    eq(errs.length, 0, 'errores de consola: ' + errs.join(' | '));
    await c2.close();
    await publish(buildFeedV2({ n: N, goneN: 120, imgBase }), 0);
  });

  await check('18 móvil 390x844: sin desborde horizontal y captura', async () => {
    const c2 = await newCtx({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const p2 = await open(c2);
    await p2.waitForSelector('#products .card');
    await p2.locator('#products .card:nth-child(2) img').scrollIntoViewIfNeeded();
    await p2.waitForFunction(() => { const i = document.querySelector('#products .card:nth-child(2) img'); return i && i.complete && i.naturalWidth > 0; });
    await p2.evaluate(() => window.scrollTo(0, 0));
    const wid = async (tag) => {
      const w = await p2.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, inner: window.innerWidth }));
      assert(w.doc <= 390 && w.body <= 390, `desborde en ${tag}: ${JSON.stringify(w)}`);
    };
    await wid('lista');
    await p2.screenshot({ path: path.join(SHOTS, 'mobile-390.png') });
    await p2.screenshot({ path: path.join(SHOTS, 'mobile-390-full.png'), fullPage: false, clip: { x: 0, y: 0, width: 390, height: 844 } });
    const cols = await p2.evaluate(() => getComputedStyle(document.getElementById('products')).gridTemplateColumns.split(' ').length);
    eq(cols, 1, 'columnas en móvil');
    await p2.evaluate(() => window.scrollTo(0, 2500));
    await p2.waitForTimeout(400);
    await wid('lista desplazada');
    await p2.screenshot({ path: path.join(SHOTS, 'mobile-390-scroll.png') });
    await p2.evaluate(() => window.scrollTo(0, 0));
    await p2.click('#tab-gone');
    await p2.waitForSelector('#gone .card');
    await wid('se fueron');
    await p2.screenshot({ path: path.join(SHOTS, 'mobile-390-gone.png') });
    await p2.click('#btn-gear');
    await wid('ajustes');
    await c2.close();
  });

  await check('19 escritorio 1280: dos o más columnas', async () => {
    const c2 = await newCtx({ viewport: { width: 1280, height: 800 } });
    const p2 = await open(c2);
    await p2.waitForSelector('#products .card');
    const cols = await p2.evaluate(() => getComputedStyle(document.getElementById('products')).gridTemplateColumns.split(' ').length);
    assert(cols >= 2, 'columnas ' + cols);
    await p2.screenshot({ path: path.join(SHOTS, 'desktop-1280.png') });
    await c2.close();
  });

  await check('20 sin errores de consola en la sesión principal', async () => {
    eq(errors.length, 0, 'errores: ' + errors.join(' | '));
  });
  await ctx.close();

  // ---- MEDIDAS con 900 productos ----
  const big = buildFeedV2({ n: N, goneN: 120, imgBase });
  mock.log.length = 0;
  const publishedAt = new Date().toISOString();
  const fullBody = JSON.stringify({ token: WRITE, feed: { ...big, publishedAt }, hash: fnv(big), publishedAt, monitorActive: true });
  const r1 = await (await fetch(mock.execUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: fullBody })).json();
  const hbBody = JSON.stringify({ token: WRITE, hb: { hash: fnv(big), publishedAt: new Date().toISOString(), monitorActive: true } });
  const r2 = await (await fetch(mock.execUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: hbBody })).json();
  const full = await (await fetch(`${mock.execUrl}?key=${READ}`)).text();
  const hash = JSON.parse(full).hash;
  const unch = await (await fetch(`${mock.execUrl}?key=${READ}&since=${hash}`)).text();
  const chunks = [...mock.store.keys()].filter((k) => /^vf_.+_\d+$/.test(k)).length;
  const gz = (s) => zlib.gzipSync(s).length;
  const B = (s) => Buffer.byteLength(s);
  assert(r1.ok && r2.ok && r2.hb, 'envíos de medición: ' + JSON.stringify([r1, r2]));
  assert(JSON.parse(unch).unchanged === true, 'unchanged de medición');
  const { real } = titles();
  console.log('\nMEDIDAS (' + big.p.length + ' productos + ' + big.g.length + ' se fueron; títulos ' + (real ? 'reales' : 'sintéticos') + ')');
  console.log('  POST completo : ' + B(fullBody) + ' bytes (gzip ' + gz(fullBody) + ')');
  console.log('  POST latido   : ' + B(hbBody) + ' bytes (gzip ' + gz(hbBody) + ')');
  console.log('  GET completo  : ' + B(full) + ' bytes (gzip ' + gz(full) + ')');
  console.log('  GET unchanged : ' + B(unch) + ' bytes (gzip ' + gz(unch) + ')');
  console.log('  Trozos guardados en el almacén: ' + chunks + ' (almacén total ' + mock.gas.props.api.total() + ' bytes de 512,000)');
  console.log('  Feed v2 sin envoltorio: ' + B(JSON.stringify(big)) + ' bytes');
} finally {
  await browser.close();
  mock.close();
}
const ok = results.length === 20 && results.every(Boolean);
console.log(ok ? 'TODOS PASS' : 'HAY FALLOS');
process.exit(ok ? 0 : 1);
