// আইকন: একই আকার-তালিকা থেকে SVG (স্টোর), Android VectorDrawable ও PNG (OG/শেয়ার) — কোনো নির্ভরতা ছাড়া।
import zlib from 'node:zlib';
// আকার: [kind, ...nums, fill] ; kind r=rect(x,y,w,h) c=circle(cx,cy,r) ; fill w=সাদা k=পটভূমি-রং (কাটা অংশ)
export const GLYPHS = {
  cart: [['r', 18, 26, 14, 6, 'w'], ['r', 30, 30, 8, 32, 'w'], ['r', 30, 38, 46, 24, 'w'], ['c', 40, 74, 6, 'w'], ['c', 68, 74, 6, 'w'], ['r', 40, 44, 26, 4, 'k']],
  leaf: [['c', 50, 42, 24, 'w'], ['r', 47, 60, 6, 26, 'w'], ['r', 49, 30, 2, 30, 'k']],
  horn: [['c', 50, 54, 24, 'w'], ['r', 22, 28, 12, 22, 'w'], ['r', 66, 28, 12, 22, 'w'], ['c', 41, 50, 4, 'k'], ['c', 59, 50, 4, 'k']],
  gear: [['c', 50, 50, 26, 'w'], ['r', 44, 18, 12, 64, 'w'], ['r', 18, 44, 64, 12, 'w'], ['c', 50, 50, 10, 'k']],
  brick: [['r', 20, 30, 60, 40, 'w'], ['r', 20, 48, 60, 3, 'k'], ['r', 48, 30, 3, 18, 'k'], ['r', 34, 51, 3, 19, 'k'], ['r', 62, 51, 3, 19, 'k']],
  home: [['r', 26, 46, 48, 32, 'w'], ['r', 20, 34, 60, 10, 'w'], ['r', 36, 22, 28, 14, 'w'], ['r', 44, 58, 12, 20, 'k']],
  cross: [['r', 40, 20, 20, 60, 'w'], ['r', 20, 40, 60, 20, 'w']],
  shirt: [['r', 30, 28, 40, 50, 'w'], ['r', 16, 28, 18, 14, 'w'], ['r', 66, 28, 18, 14, 'w'], ['c', 50, 28, 8, 'k']],
  bus: [['r', 22, 26, 56, 42, 'w'], ['r', 28, 34, 44, 14, 'k'], ['c', 36, 72, 6, 'w'], ['c', 64, 72, 6, 'w']],
  chat: [['r', 20, 26, 60, 36, 'w'], ['r', 30, 58, 10, 18, 'w'], ['r', 30, 38, 40, 3, 'k'], ['r', 30, 47, 28, 3, 'k']],
  tool: [['r', 44, 22, 12, 56, 'w'], ['c', 50, 26, 16, 'w'], ['r', 46, 14, 8, 14, 'k']],
  page: [['r', 28, 20, 44, 60, 'w'], ['r', 36, 32, 28, 4, 'k'], ['r', 36, 44, 28, 4, 'k'], ['r', 36, 56, 18, 4, 'k']],
  spark: [['r', 44, 18, 12, 64, 'w'], ['r', 18, 44, 64, 12, 'w'], ['c', 50, 50, 8, 'k']],
  mosque: [['c', 50, 44, 22, 'w'], ['r', 28, 44, 44, 34, 'w'], ['r', 44, 58, 12, 20, 'k'], ['r', 49, 14, 2, 14, 'w']],
};
const shapes = (g, bg) => GLYPHS[g].map(s => ({ k: s[0], n: s.slice(1, -1), f: s[s.length - 1] === 'w' ? '#ffffff' : bg }));
export function svg(glyph, color) {
  const body = shapes(glyph, color).map(s => s.k === 'r' ? `<rect x="${s.n[0]}" y="${s.n[1]}" width="${s.n[2]}" height="${s.n[3]}" fill="${s.f}"/>` : `<circle cx="${s.n[0]}" cy="${s.n[1]}" r="${s.n[2]}" fill="${s.f}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="${color}"/>${body}</svg>\n`;
}
// Android adaptive-icon foreground (108dp; ভেতরের ৬৬dp নিরাপদ অঞ্চল): কাটা অংশ = brand রং
export function vector(glyph, color) {
  const sc = 0.5, off = 29; // 100 → ~50 একক, মাঝখানে
  const p = shapes(glyph, color).map(s => {
    const d = s.k === 'r' ? `M${off + s.n[0] * sc},${off + s.n[1] * sc}h${s.n[2] * sc}v${s.n[3] * sc}h${-s.n[2] * sc}z` : (([cx, cy, r]) => `M${off + (cx - r) * sc},${off + cy * sc}a${r * sc},${r * sc} 0 1,0 ${2 * r * sc},0a${r * sc},${r * sc} 0 1,0 ${-2 * r * sc},0z`)(s.n);
    return `<path android:fillColor="${s.f}" android:pathData="${d}"/>`;
  }).join('');
  return `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">${p}</vector>\n`;
}
// PNG (RGBA, ২×২ সুপারস্যাম্পলিং)
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function png(glyph, color, W = 512, H = 512, { rounded = true, fit = null } = {}) {
  const bg = hexRgb(color), sh = shapes(glyph, color), side = fit || Math.min(W, H), ox = (W - side) / 2, oy = (H - side) / 2, sc = side / 100;
  const raw = Buffer.alloc((W * 4 + 1) * H);
  const inShape = (s, x, y) => s.k === 'r' ? x >= s.n[0] && x < s.n[0] + s.n[2] && y >= s.n[1] && y < s.n[1] + s.n[3] : (x - s.n[0]) ** 2 + (y - s.n[1]) ** 2 <= s.n[2] ** 2;
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const gx = (x + dx - ox) / sc, gy = (y + dy - oy) / sc;
        const inside = gx >= 0 && gx < 100 && gy >= 0 && gy < 100 && (!rounded || (() => { const rr = 22, cx = Math.min(Math.max(gx, rr), 100 - rr), cy = Math.min(Math.max(gy, rr), 100 - rr); return (gx - cx) ** 2 + (gy - cy) ** 2 <= rr * rr; })());
        if (!inside && fit) { r += bg[0]; g += bg[1]; b += bg[2]; a += 1; continue; } // OG: চারপাশ পটভূমি-রঙে
        if (!inside) continue;
        let c = bg; for (const s of sh) if (inShape(s, gx, gy)) c = s.f === '#ffffff' ? [255, 255, 255] : bg;
        r += c[0]; g += c[1]; b += c[2]; a += 1;
      }
      const o = y * (W * 4 + 1) + 1 + x * 4; if (a) { raw[o] = Math.round(r / a); raw[o + 1] = Math.round(g / a); raw[o + 2] = Math.round(b / a); raw[o + 3] = Math.round(a / 4 * 255); }
    }
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
