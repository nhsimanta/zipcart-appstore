// আইকন: একই পাথ-তালিকা থেকে SVG (স্টোর), Android VectorDrawable ও PNG (OG/শেয়ার/অ্যাপ-তালিকা) — কোনো নির্ভরতা ছাড়া।
// প্রতিটি আইকন ১০০×১০০ বাক্সে আঁকা বিষয়-চিত্র (কুরআন, মসজিদ, গম, গরু…), পটভূমি-রঙের গোলাকার বর্গে।
// স্তরের রং: 'w' = সাদা, 't' = হালকা আভা (পটভূমি+সাদা মিশিয়ে), 'k' = পটভূমির রং (কাটা অংশ)।
// পাথে শুধু বড়-হাতের M L H V Q C A Z (সব পরম স্থানাঙ্ক)।
import zlib from 'node:zlib';

// ---------- পাথ-সহায়ক ----------
const n = v => +v.toFixed(2);
const R = (x, y, w, h) => `M${x} ${y}H${n(x + w)}V${n(y + h)}H${x}Z`;
const RR = (x, y, w, h, r) => `M${n(x + r)} ${y}H${n(x + w - r)}A${r} ${r} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}A${r} ${r} 0 0 1 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${r} ${r} 0 0 1 ${x} ${n(y + h - r)}V${n(y + r)}A${r} ${r} 0 0 1 ${n(x + r)} ${y}Z`;
const C = (cx, cy, r) => `M${n(cx - r)} ${cy}A${r} ${r} 0 1 1 ${n(cx + r)} ${cy}A${r} ${r} 0 1 1 ${n(cx - r)} ${cy}Z`;
const P = (...pts) => 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L') + 'Z';
const rot = ([x, y], deg, cx, cy) => { const a = deg * Math.PI / 180, dx = x - cx, dy = y - cy; return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)]; };
const RRot = (x, y, w, h, deg, cx, cy) => P(...[[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(p => rot(p, deg, cx, cy)));
const E = (cx, cy, rx, ry, deg = 0) => { const a = deg * Math.PI / 180, dx = rx * Math.cos(a), dy = rx * Math.sin(a); return `M${n(cx - dx)} ${n(cy - dy)}A${rx} ${ry} ${deg} 1 1 ${n(cx + dx)} ${n(cy + dy)}A${rx} ${ry} ${deg} 1 1 ${n(cx - dx)} ${n(cy - dy)}Z`; };
// বৃত্ত (cx,cy,r) থেকে ডানে d সরানো বৃত্ত (r2) বাদ দিয়ে চাঁদের ফালি
const crescent = (cx, cy, r, r2, d) => { const x = (d * d + r * r - r2 * r2) / (2 * d), y = Math.sqrt(r * r - x * x); return `M${n(cx + x)} ${n(cy - y)}A${r} ${r} 0 ${x > 0 ? 1 : 0} 0 ${n(cx + x)} ${n(cy + y)}A${r2} ${r2} 0 ${x - d > 0 ? 1 : 0} 1 ${n(cx + x)} ${n(cy - y)}Z`; };
const star = (cx, cy, R0, r0, deg = -90) => P(...Array.from({ length: 10 }, (_, i) => { const a = (deg + i * 36) * Math.PI / 180, rr = i % 2 ? r0 : R0; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; }));

// ---------- বিষয়-আইকন ----------
export const GLYPHS = {
  // কুঁড়ি: ডাঁটায় পাপড়ি-মোড়া কলি ও দুটি পাতা
  bud: [
    ['w', R(48.5, 52, 3, 32)], ['t', E(39, 70, 12, 5.5, 28)], ['t', E(61, 64, 12, 5.5, -28)],
    ['t', E(40, 40, 8, 17, -28)], ['t', E(60, 40, 8, 17, 28)], ['w', E(50, 34, 11, 21)],
  ],
  // কুরআন: রেহালে খোলা গ্রন্থ, ওপরে চাঁদ-তারা
  quran: [
    ['w', 'M50 38Q36 30 17 34V72Q36 68 50 76Z'], ['w', 'M50 38Q64 30 83 34V72Q64 68 50 76Z'],
    ['k', R(49, 38, 2, 38)],
    ...[44, 51, 58].flatMap(y => [['k', R(23, y, 21, 2.6)], ['k', R(56, y, 21, 2.6)]]),
    ['t', RR(24, 77.5, 52, 3.5, 1.7)], ['t', P([33, 82], [40, 82], [67, 94], [60, 94])], ['t', P([67, 82], [60, 82], [33, 94], [40, 94])],
    ['w', crescent(44, 20, 9, 7.5, 4)], ['w', star(59, 19, 4.4, 1.8)],
  ],
  // মসজিদ: গম্বুজ, মিনার, মেহরাব-দরজা, চাঁদ
  mosque: [
    ['w', 'M30 58A20 22 0 0 1 70 58Z'], ['w', R(30, 58, 40, 24)], ['w', R(49, 24, 2, 12)], ['w', crescent(50, 22, 6, 5, 2.6)],
    ['k', 'M43 82V68A7 7 0 0 1 57 68V82Z'],
    ['w', R(15, 46, 9, 36)], ['w', P([15, 46], [19.5, 36], [24, 46])], ['w', C(19.5, 33, 2.4)],
    ['w', R(76, 46, 9, 36)], ['w', P([76, 46], [80.5, 36], [85, 46])], ['w', C(80.5, 33, 2.4)],
    ['k', R(18, 54, 3, 6)], ['k', R(79, 54, 3, 6)], ['t', R(12, 82, 76, 3)],
  ],
  // শপ: ঝুড়ি-গাড়ি, ভেতরে টিক (যাচাই-করা)
  cart: [
    ['w', P([12, 24], [26, 24], [30, 36], [26, 36], [23, 28], [12, 28])],
    ['w', P([28, 36], [86, 36], [77, 63], [36, 63])], ['w', R(35, 63, 43, 5)],
    ['k', P([44, 49], [47, 46], [53, 52], [66, 40], [69, 43], [53, 58])],
    ['w', C(44, 76, 6)], ['w', C(70, 76, 6)], ['k', C(44, 76, 2.4)], ['k', C(70, 76, 2.4)],
  ],
  // কৃষি: গমের শীষ
  wheat: [
    ['w', R(48.5, 38, 3, 48)],
    ...[34, 47, 60].flatMap(y => [['w', E(41, y, 4.6, 10, -32)], ['w', E(59, y, 4.6, 10, 32)]]),
    ['w', E(50, 24, 4.6, 11, 0)], ['t', R(38, 82, 24, 3)],
  ],
  // পশু হাট: গরুর মুখ — শিং, কান, মুখ
  cow: [
    ['w', 'M36 36Q26 30 20 20Q34 22 44 32Z'], ['w', 'M64 36Q74 30 80 20Q66 22 56 32Z'],
    ['w', E(28, 42, 10, 5, 22)], ['w', E(72, 42, 10, 5, -22)],
    ['w', 'M34 32Q50 24 66 32Q68 54 62 66Q50 82 38 66Q32 54 34 32Z'],
    ['t', E(50, 66, 12, 8.5)], ['k', C(45.5, 66, 2)], ['k', C(54.5, 66, 2)],
    ['k', C(42, 47, 2.8)], ['k', C(58, 47, 2.8)], ['t', E(28, 43, 6, 2.6, 22)], ['t', E(72, 43, 6, 2.6, -22)],
  ],
  // যন্ত্র হাট: ট্র্যাক্টর
  tractor: [
    ['w', R(52, 42, 28, 16)], ['w', R(71, 30, 4, 14)], ['w', R(26, 30, 24, 28)], ['k', R(31, 35, 14, 11)],
    ['w', C(36, 66, 17)], ['t', C(36, 66, 11.5)], ['k', C(36, 66, 5)],
    ['w', C(73, 71, 10)], ['t', C(73, 71, 6)], ['k', C(73, 71, 3)], ['k', R(58, 48, 14, 2.4)], ['k', R(58, 53, 14, 2.4)],
  ],
  // নির্মাণ: টাওয়ার ক্রেন ও ভবন
  crane: [
    ['w', R(24, 24, 5, 58)], ['w', P([22, 24], [26.5, 14], [31, 24])], ['w', R(12, 24, 62, 5)], ['w', R(12, 29, 9, 8)], ['t', R(14, 30, 5, 5)],
    ['w', R(65, 29, 1.6, 20)], ['w', R(62, 49, 8, 7)],
    ['w', R(44, 58, 34, 24)], ['k', R(49, 63, 6, 6)], ['k', R(60, 63, 6, 6)], ['k', R(49, 73, 6, 6)], ['k', R(60, 73, 6, 6)], ['w', R(41, 82, 40, 3)],
  ],
  // ভূমি বাজার: জমির খণ্ডের ওপর মানচিত্র-পিন
  plot: [
    ['t', P([14, 70], [50, 58], [86, 70], [50, 84])], ['k', P([22, 70], [50, 61.5], [78, 70], [50, 80.5])], ['t', P([26, 70], [50, 62.5], [74, 70], [50, 79])],
    ['w', 'M50 14A18 18 0 0 1 68 32C68 46 50 66 50 66C50 66 32 46 32 32A18 18 0 0 1 50 14Z'], ['k', C(50, 32, 7)],
  ],
  // চিকিৎসা: হাসপাতাল ভবন ও ক্রস
  hospital: [
    ['w', R(22, 38, 56, 44)], ['w', R(44, 14, 12, 28)], ['w', R(36, 22, 28, 12)], ['k', R(46.5, 17, 7, 22)], ['k', R(39, 24.5, 22, 7)],
    ['k', R(28, 48, 10, 9)], ['k', R(62, 48, 10, 9)], ['k', 'M43 82V66A7 7 0 0 1 57 66V82Z'], ['t', R(14, 82, 72, 3)],
  ],
  // পোশাক হাট: পাঞ্জাবি
  panjabi: [
    ['w', P([34, 20], [43, 20], [50, 32], [57, 20], [66, 20], [86, 38], [76, 49], [69, 44], [69, 84], [31, 84], [31, 44], [24, 49], [14, 38])],
    ['k', P([43, 20], [50, 32], [57, 20])], ['t', R(48.6, 32, 2.8, 36)],
    ['k', C(50, 40, 2)], ['k', C(50, 50, 2)], ['k', C(50, 60, 2)], ['t', R(31, 76, 38, 3)],
  ],
  // যাত্রা: বাসের সামনের দিক
  bus: [
    ['w', RR(20, 20, 60, 54, 8)], ['k', RR(26, 27, 48, 20, 4)], ['t', R(20, 54, 60, 4)],
    ['k', C(31, 65, 3.6)], ['k', C(69, 65, 3.6)], ['w', R(16, 32, 5, 12)], ['w', R(79, 32, 5, 12)],
    ['w', R(25, 74, 11, 9)], ['w', R(64, 74, 11, 9)], ['k', R(42, 63, 16, 3)],
  ],
  // পরামর্শ: দুই বক্তার কথোপকথন
  consult: [
    ['w', RR(14, 18, 52, 36, 9)], ['w', P([26, 52], [26, 66], [42, 52])],
    ['k', C(29, 36, 3.4)], ['k', C(40, 36, 3.4)], ['k', C(51, 36, 3.4)],
    ['k', RR(40, 39, 50, 38, 13)], ['w', RR(44, 43, 42, 30, 9)], ['w', P([72, 72], [72, 84], [60, 72])],
    ['t', R(52, 52, 26, 3)], ['t', R(52, 60, 16, 3)],
  ],
  // কর্মী: রেঞ্চ ও হাতুড়ি (আড়াআড়ি)
  tools: (() => {
    const c = [50, 54];
    return [
      ['w', RRot(46.5, 30, 7, 56, -42, ...c)], ['w', RRot(33, 18, 34, 13, -42, ...c)],
      ['k', RRot(44, 32, 12, 58, 42, ...c)], ['w', RRot(46, 34, 8, 54, 42, ...c)],
      ['w', C(...rot([50, 28], 42, ...c), 12)], ['k', RRot(46, 10, 8, 16, 42, ...c)],
      ['k', C(...c, 4.5)], ['t', C(...c, 2)],
    ];
  })(),
  // বাসা ভাড়া: বাড়ি ও দরজা
  house: [
    ['w', P([12, 50], [50, 18], [88, 50], [82, 56], [50, 29], [18, 56])], ['w', R(66, 24, 9, 18)],
    ['w', R(24, 50, 52, 34)], ['k', RR(30, 56, 12, 12, 2)], ['k', 'M54 84V68A7 7 0 0 1 68 68V84Z'],
    ['t', R(18, 84, 64, 3)],
  ],
  // প্রচার: মেগাফোন ও শব্দ-তরঙ্গ
  megaphone: [
    ['w', P([24, 41], [40, 41], [66, 24], [66, 76], [40, 59], [24, 59])], ['t', RR(66, 21, 7, 58, 3.5)], ['t', RR(16, 41, 8, 18, 3)],
    ['w', P([30, 58], [42, 58], [46, 66], [49, 84], [39, 84])],
    ...[-28, 0, 28].map(d => ['w', RRot(77, 48.4, 12, 3.2, d, 70, 50)]),
  ],
  // ক্রিয়েটর হাব: ক্যামেরা
  camera: [
    ['w', RR(14, 30, 72, 46, 9)], ['w', P([34, 30], [38, 21], [62, 21], [66, 30])],
    ['k', C(50, 53, 17)], ['t', C(50, 53, 12)], ['k', C(50, 53, 6)], ['w', C(46, 49, 2.6)], ['k', C(76, 41, 3)],
  ],
  // জিপপেজ: ব্রাউজার-উইন্ডো (ল্যান্ডিং পেজ)
  window: [
    ['w', RR(14, 20, 72, 60, 7)], ['t', 'M14 27A7 7 0 0 1 21 20H79A7 7 0 0 1 86 27V32H14Z'],
    ['k', C(22, 26, 2)], ['k', C(29, 26, 2)], ['k', C(36, 26, 2)],
    ['k', R(21, 39, 58, 14)], ['t', RR(21, 59, 22, 9, 4)], ['k', R(49, 60, 30, 3)], ['k', R(49, 66, 20, 3)],
  ],
  // স্টোর: শপিং-ব্যাগ ও নামানোর তীর
  bag: [
    ['w', P([24, 38], [76, 38], [81, 82], [19, 82])], ['w', 'M35 42V30A15 15 0 0 1 65 30V42H59V30A9 9 0 0 0 41 30V42Z'],
    // ঢাল + টিক: যাচাই-করা অ্যাপের দোকান
    ['k', 'M50 46L63 51V62Q63 72 50 78Q37 72 37 62V51Z'], ['w', P([43, 61.5], [46.2, 58.3], [49.2, 61.3], [55.6, 54.6], [58.8, 57.8], [49.2, 67.6])],
  ],
};

// অ্যাপ-স্টোরের নিজের (কারখানার বাইরের) আইকন: id, আইকন, রং
export const SEED_ICONS = [['kuri', 'bud', '#22604a'], ['mihrab', 'mosque', '#0b5d3b'], ['tajweed-sathi', 'tajweed', '#14532d'], ['zip-store', 'bag', '#0b5d3b']];

// ---------- ভূমিকার ব্যাজ (বিক্রেতা / এজেন্ট) ----------
const BADGES = {
  seller: [['w', C(75, 75, 14)], ['k', P([69.5, 66], [80.5, 66], [85, 74], [65, 74])], ['k', R(67, 75, 16, 9)], ['w', R(73.2, 78, 3.6, 6)], ['w', R(68.6, 77.4, 3.2, 3.2)], ['w', R(78.2, 77.4, 3.2, 3.2)]],
  agent: [['w', C(75, 75, 14)], ['k', C(75, 69.5, 4)], ['k', 'M66.5 83A8.5 8.5 0 0 1 83.5 83Z']],
};

// ---------- পাথ রূপান্তর (সমান স্কেল + সরানো; চাপের ব্যাসার্ধও স্কেল হয়) ----------
const tok = d => d.match(/[MLHVQCAZ]|-?\d*\.?\d+(?:e-?\d+)?/g);
function xform(d, s, tx, ty) {
  const t = tok(d), out = []; let i = 0;
  while (i < t.length) {
    const c = t[i++]; out.push(c); if (c === 'Z') continue;
    const take = k => { const v = []; for (let j = 0; j < k; j++) v.push(+t[i++]); return v; };
    const pair = ([x, y]) => `${n(x * s + tx)} ${n(y * s + ty)}`;
    if (c === 'M' || c === 'L') out.push(pair(take(2)));
    else if (c === 'H') out.push(String(n(take(1)[0] * s + tx)));
    else if (c === 'V') out.push(String(n(take(1)[0] * s + ty)));
    else if (c === 'Q') { const v = take(4); out.push(pair(v.slice(0, 2)) + ' ' + pair(v.slice(2))); }
    else if (c === 'C') { const v = take(6); out.push(pair(v.slice(0, 2)) + ' ' + pair(v.slice(2, 4)) + ' ' + pair(v.slice(4))); }
    else if (c === 'A') { const v = take(7); out.push(`${n(v[0] * s)} ${n(v[1] * s)} ${v[2]} ${v[3]} ${v[4]} ${pair(v.slice(5))}`); }
  }
  return out.join(' ').replace(/ ?([MLHVQCAZ]) ?/g, '$1').replace(/ +/g, ' ');
}

const mix = (bg, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(bg.slice(i, i + 2), 16) * (1 - t) + 255 * t).toString(16).padStart(2, '0')).join('');
// স্তর-তালিকা: [{d, fill:'#rrggbb'}]; ভূমিকা (seller/agent) থাকলে মূল চিত্র ছোট করে কোণে ব্যাজ
function layers(glyph, bg, role) {
  const g = GLYPHS[glyph]; if (!g) throw new Error('অচেনা আইকন: ' + glyph);
  const col = { w: '#ffffff', k: bg, t: mix(bg, 0.62) }, badge = BADGES[role];
  const main = badge ? g.map(([f, d]) => ({ d: xform(d, 0.8, 3, 3), fill: col[f] })) : g.map(([f, d]) => ({ d, fill: col[f] }));
  const sep = badge ? [{ d: C(75, 75, 17), fill: bg }] : [];
  return [...main, ...sep, ...(badge || []).map(([f, d]) => ({ d, fill: col[f] }))];
}

export function svg(glyph, color, role) {
  const body = layers(glyph, color, role).map(l => `<path d="${l.d}" fill="${l.fill}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="${color}"/>${body}</svg>\n`;
}
// Android adaptive-icon foreground (108dp; নিরাপদ অঞ্চল ভেতরের ৬৬dp): ১০০ → ৬০ একক, মাঝখানে
export function vector(glyph, color, role) {
  const p = layers(glyph, color, role).map(l => `<path android:fillColor="${l.fill}" android:pathData="${xform(l.d, 0.6, 24, 24)}"/>`).join('');
  return `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">${p}</vector>\n`;
}

// ---------- PNG: পাথ → বহুভুজ → স্ক্যানলাইন (৪ উপ-রেখা, অনুভূমিক সঠিক কভারেজ), nonzero ----------
function flatten(d) {
  const t = tok(d), polys = []; let cur = null, i = 0, x = 0, y = 0, sx = 0, sy = 0;
  const num = () => +t[i++];
  while (i < t.length) {
    const c = t[i++];
    if (c === 'M') { x = num(); y = num(); sx = x; sy = y; cur = [[x, y]]; polys.push(cur); }
    else if (c === 'L') { x = num(); y = num(); cur.push([x, y]); }
    else if (c === 'H') { x = num(); cur.push([x, y]); }
    else if (c === 'V') { y = num(); cur.push([x, y]); }
    else if (c === 'Q') { const x1 = num(), y1 = num(), x2 = num(), y2 = num(); for (let k = 1; k <= 12; k++) { const u = k / 12, a = (1 - u) ** 2, b = 2 * u * (1 - u), e = u * u; cur.push([a * x + b * x1 + e * x2, a * y + b * y1 + e * y2]); } x = x2; y = y2; }
    else if (c === 'C') { const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x3 = num(), y3 = num(); for (let k = 1; k <= 16; k++) { const u = k / 16, a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, e = 3 * u * u * (1 - u), f = u ** 3; cur.push([a * x + b * x1 + e * x2 + f * x3, a * y + b * y1 + e * y2 + f * y3]); } x = x3; y = y3; }
    else if (c === 'A') {
      let rx = Math.abs(num()), ry = Math.abs(num()); const phi = num() * Math.PI / 180, fa = num(), fs = num(), ex = num(), ey = num();
      const cp = Math.cos(phi), sp = Math.sin(phi), dx = (x - ex) / 2, dy = (y - ey) / 2, x1 = cp * dx + sp * dy, y1 = -sp * dx + cp * dy;
      const lam = x1 * x1 / (rx * rx) + y1 * y1 / (ry * ry); if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
      const sgn = fa === fs ? -1 : 1, q = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1, co = sgn * Math.sqrt(Math.max(0, q / (rx * rx * y1 * y1 + ry * ry * x1 * x1)));
      const cxp = co * rx * y1 / ry, cyp = -co * ry * x1 / rx, ccx = cp * cxp - sp * cyp + (x + ex) / 2, ccy = sp * cxp + cp * cyp + (y + ey) / 2;
      const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
      const th1 = ang(1, 0, (x1 - cxp) / rx, (y1 - cyp) / ry); let dth = ang((x1 - cxp) / rx, (y1 - cyp) / ry, (-x1 - cxp) / rx, (-y1 - cyp) / ry);
      if (!fs && dth > 0) dth -= 2 * Math.PI; else if (fs && dth < 0) dth += 2 * Math.PI;
      const steps = Math.max(8, Math.ceil(Math.abs(dth) / (Math.PI / 24)));
      for (let k = 1; k <= steps; k++) { const th = th1 + dth * k / steps, px = rx * Math.cos(th), py = ry * Math.sin(th); cur.push([cp * px - sp * py + ccx, sp * px + cp * py + ccy]); }
      x = ex; y = ey;
    }
    else if (c === 'Z') { x = sx; y = sy; }
  }
  return polys;
}
const crcT = (() => { const t = []; for (let k = 0; k < 256; k++) { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[k] = c >>> 0; } return t; })();
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// একটি স্তরের কভারেজ (0..1) W×H-এ; যে সারিগুলো ছোঁয়া হলো তার পরিসর ফেরত
function coverage(polys, W, H, cov) {
  const edges = []; let ymin = Infinity, ymax = -Infinity;
  for (const p of polys) for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; if (y0 === y1) continue;
    edges.push(y0 < y1 ? { xa: x0, ya: y0, xb: x1, yb: y1, dir: 1 } : { xa: x1, ya: y1, xb: x0, yb: y0, dir: -1 });
    ymin = Math.min(ymin, y0, y1); ymax = Math.max(ymax, y0, y1);
  }
  const r0 = Math.max(0, Math.floor(ymin)), r1 = Math.min(H - 1, Math.floor(ymax));
  for (let y = r0; y <= r1; y++) {
    for (let s = 0; s < 4; s++) {
      const sy = y + (s + 0.5) / 4, xs = [];
      for (const e of edges) if (sy >= e.ya && sy < e.yb) xs.push([e.xa + (sy - e.ya) / (e.yb - e.ya) * (e.xb - e.xa), e.dir]);
      xs.sort((a, b) => a[0] - b[0]); let w = 0;
      for (let k = 0; k < xs.length - 1; k++) {
        w += xs[k][1]; if (!w) continue;
        const a = Math.max(0, xs[k][0]), b = Math.min(W, xs[k + 1][0]); if (b <= a) continue;
        const pa = Math.floor(a), pb = Math.min(W - 1, Math.floor(b));
        for (let px = pa; px <= pb; px++) cov[y * W + px] += (Math.min(b, px + 1) - Math.max(a, px)) / 4;
      }
    }
  }
  return [r0, r1];
}

export function png(glyph, color, W = 512, H = 512, { rounded = true, fit = null, role } = {}) {
  const bg = hexRgb(color), side = fit || Math.min(W, H), ox = (W - side) / 2, oy = (H - side) / 2, sc = side / 100;
  const buf = new Float32Array(W * H * 4); // r,g,b (0..255), a (0..1)
  const cov = new Float32Array(W * H);
  const paint = (polys, rgb) => {
    const [r0, r1] = coverage(polys, W, H, cov);
    for (let y = r0; y <= r1; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x, a = Math.min(1, cov[k]); if (!a) continue; cov[k] = 0;
      const o = k * 4, oa = buf[o + 3], na = a + oa * (1 - a);
      for (let c = 0; c < 3; c++) buf[o + c] = (rgb[c] * a + buf[o + c] * oa * (1 - a)) / na;
      buf[o + 3] = na;
    }
  };
  if (fit) for (let i = 0; i < W * H; i++) { buf[i * 4] = bg[0]; buf[i * 4 + 1] = bg[1]; buf[i * 4 + 2] = bg[2]; buf[i * 4 + 3] = 1; } // OG: চারপাশ পটভূমি-রঙে
  paint(flatten(xform(rounded ? RR(0, 0, 100, 100, 22) : R(0, 0, 100, 100), sc, ox, oy)), bg);
  for (const l of layers(glyph, color, role)) paint(flatten(xform(l.d, sc, ox, oy)), hexRgb(l.fill));
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 4 + 1)] = 0; for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, q = y * (W * 4 + 1) + 1 + x * 4; raw[q] = Math.round(buf[o]); raw[q + 1] = Math.round(buf[o + 1]); raw[q + 2] = Math.round(buf[o + 2]); raw[q + 3] = Math.round(buf[o + 3] * 255); } }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// তাজবীদ সাথী: রেহালে খোলা কুরআনের ওপর সাউন্ড-ওয়েভ (শোনে ও মিলিয়ে দেখে) — কুরআন-গ্লিফ থেকে চাঁদ-তারা বাদ দিয়ে ছোট করে নামানো
GLYPHS.tajweed = [
  ...GLYPHS.quran.slice(0, -2).map(([f, d]) => [f, xform(d, 0.74, 13, 24)]),
  ...[[26, 8], [34, 16], [42, 26], [50, 36], [58, 26], [66, 16], [74, 8]].map(([cx, h]) => ['w', RR(cx - 2.5, 30 - h / 2, 5, h, 2.5)]),
];
