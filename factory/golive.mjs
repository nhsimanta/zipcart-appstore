#!/usr/bin/env node
// স্টোরের সব অ্যাপ, যেগুলোর APK আছে ও নিরাপত্তা-যাচাইয়ে ডাউনলোড অনুমোদিত (রায় "নিরাপদ" বা অ্যাডমিন-অনুমোদিত), `live` করে।
// APK না থাকা, ব্লক, প্রত্যাহার বা অনুমোদন-বাকি অ্যাপ ছোঁয়া হয় না। আগে দেখতে: DRY=1
//   STORE_URL=https://store.zipcart.com.bd ADMIN_KEY=… node factory/golive.mjs [অ্যাপ-আইডি…]
const base = (process.env.STORE_URL || '').replace(/\/$/, ''), key = process.env.ADMIN_KEY;
if (!base || !key) { console.error('STORE_URL ও ADMIN_KEY দরকার'); process.exit(2); }
const only = new Set(process.argv.slice(2));
const tok = (await (await fetch(base + '/api/admin/login', { method: 'POST', body: JSON.stringify({ key }) })).json()).token;
if (!tok) { console.error('অ্যাডমিন লগইন ব্যর্থ'); process.exit(2); }
const H = { authorization: 'Bearer ' + tok, 'content-type': 'application/json' };
const apps = (await (await fetch(base + '/api/admin/apps', { headers: H })).json()).apps;
let done = 0, skipped = 0, bad = 0;
for (const a of apps) {
  if (only.size && !only.has(a.id)) continue;
  const apk = a.platforms?.android?.apk, ok = a.trust?.downloadable === true;
  if (a.status === 'live') { continue; }
  if (!apk || !ok) { skipped++; console.log(`[${a.id}] বাদ — ${!apk ? 'APK নেই' : 'ডাউনলোড অনুমোদিত নয় (' + (a.trust?.state || '?') + ')'}`); continue; }
  if (process.env.DRY === '1') { console.log(`[${a.id}] live হতো`); done++; continue; }
  const r = await fetch(base + '/api/admin/apps', { method: 'POST', headers: H, body: JSON.stringify({ ...a, status: 'live', isNew: false }) });
  if (r.ok) { done++; console.log(`[${a.id}] ✓ live`); } else { bad++; console.error(`[${a.id}] ✗ ${(await r.json()).error}`); }
}
console.log(`${process.env.DRY === '1' ? 'দেখা: ' : 'লাইভ: '}${done}, বাদ: ${skipped}, ব্যর্থ: ${bad}`);
process.exit(bad ? 1 : 0);
