// Genera un feed v2 sintético (formato de Vine Pro 4.11.0) con ~900 productos y ~120 "se fueron".
import fs from 'node:fs';
const TITLES_FILE = '/Users/jairmag/Documents/2026/Dev/16/Vine/vine-se-fueron-2026-11-10.json';
const SYN = ['Lámpara LED de escritorio con carga inalámbrica', 'Juego de contenedores herméticos para cocina', 'Audífonos inalámbricos con cancelación de ruido',
  'Cafetera de émbolo de acero inoxidable', 'Organizador de zapatos para clóset', 'Báscula digital de baño con pantalla', 'Mochila impermeable para laptop',
  'Sartén antiadherente de 28 centímetros', 'Cámara de seguridad para exteriores', 'Set de brochas de maquillaje'];
function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296); }
export function fnv(payload) {
  const { publishedAt, monitorActive, ...stable } = payload;
  const bytes = new TextEncoder().encode(JSON.stringify(stable));
  let h = 0x811c9dc5;
  for (const b of bytes) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
export function titles() {
  try {
    const d = JSON.parse(fs.readFileSync(TITLES_FILE, 'utf8'));
    const t = d.map((x) => x && x.title).filter(Boolean);
    if (t.length > 50) return { list: t, real: true };
  } catch (e) { /* sintéticos */ }
  return { list: SYN, real: false };
}
const REASONS = ['rating 4.5', '1,234 reseñas', 'nuevo', 'categoría fuerte', '$1,000+'];
// imgBase: URL del mock que sirve /img/<n>.svg. Los primeros 6 productos usan un imgId (se arma la URL de Amazon).
export function buildFeedV2({ n = 900, goneN = 120, imgBase, now = Date.now(), seed = 7 } = {}) {
  const r = rng(seed);
  const { list: T } = titles();
  const q = ['encore', 'potluck', 'last_chance'], rs = REASONS.slice();
  const nowS = Math.round(now / 1000);
  const p = [];
  for (let i = 0; i < n; i++) {
    const title = String(T[i % T.length]).slice(0, 80) + (i >= T.length ? ' ' + (i + 1) : '');
    const price = [0, 99, 199, 289, 399, 519, 749.99, 989.99, 1099, 1399.99, 2499.99, 3780.76][Math.floor(r() * 12)];
    const radar = Math.floor(r() * 100);
    const isNew = i < 40;
    const firstSeen = isNew ? nowS - 60 - i * 45 : nowS - 3600 * (2 + Math.floor(r() * 400));
    let img = imgBase + 'img/' + (i % 40) + '.svg';
    if (i === 0) img = imgBase + 'img/broken.svg'; // foto rota a propósito en el producto más nuevo
    else if (i >= 1 && i <= 5) img = 'ID' + i + 'abcXYZ'; // se reconstruye a m.media-amazon.com
    const motivos = radar >= 55 ? [0, 1, 2].slice(0, 1 + Math.floor(r() * 3)) : [];
    p.push([`B0T${String(i).padStart(7, '0')}`, title, img, price, i % 3, firstSeen, radar, Math.round((3 + r() * 2) * 10), Math.floor(r() * 3000),
      isNew ? 1 : 0, isNew ? 100 - Math.floor(i / 10) : Math.floor(r() * 90), motivos]);
  }
  p.sort((a, b) => b[9] - a[9] || b[10] - a[10] || b[5] - a[5] || b[6] - a[6]);
  const H = 3600, g = [];
  const bad = (h) => [12, 24, 96].some((w) => Math.abs(h - w) < 0.6);
  for (let i = 0; i < goneN; i++) {
    let ageH = 0.5 + r() * 95; while (bad(ageH)) ageH += 0.7;
    const goneS = nowS - Math.round(ageH * H);
    const approx = r() < 0.3 ? 1 : 0;
    const lasted = [15, 18, 24, 33, 47, 120, 600, 1800][Math.floor(r() * 8)];
    const price = [0, 289, 749.99, 1099, 1500, 2499.99, 3780.76][Math.floor(r() * 7)];
    g.push([`B0G${String(i).padStart(7, '0')}`, String(T[(i * 7) % T.length]).slice(0, 80), imgBase + 'img/' + (i % 40) + '.svg', price, i % 3,
      goneS - (approx ? 400 : lasted), goneS, approx]);
  }
  g.sort((a, b) => b[6] - a[6]);
  return {
    v: 2,
    cols: { p: ['asin', 'titulo', 'img', 'precio', 'cola', 'vistoSeg', 'radar', 'rating10', 'resenas', 'flags', 'corrida', 'motivos'],
      g: ['asin', 'titulo', 'img', 'precio', 'cola', 'vistoSeg', 'seFueSeg', 'aprox'] },
    q, rs, p, g,
    counts: { current: p.length, published: p.length, gone: g.length, goneTotal: g.length },
    cfg: { radarMin: 55, soundMin: 1500 },
    publishedAt: new Date(now).toISOString(), monitorActive: true, scriptVersion: '4.11.0',
  };
}
