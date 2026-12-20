#!/usr/bin/env node
// CI স্ক্রিনশটের জন্য স্থানীয় স্টোর সাজায়: দেওয়া অ্যাপগুলো "live" করে (গেট-পাস করা "review" হলে অনুমোদনও দেয়)।
// ব্যবহার: STORE_URL=http://127.0.0.1:8099 ADMIN_KEY=… node seed-store.mjs shop krishi pashu   (APK আগে factory publish দিয়ে আপলোড করা)
const base = process.env.STORE_URL, key = process.env.ADMIN_KEY, ids = process.argv.slice(2);
const tok = (await (await fetch(base + '/api/admin/login', { method: 'POST', body: JSON.stringify({ key }) })).json()).token;
const H = { authorization: 'Bearer ' + tok, 'content-type': 'application/json' };
const apps = (await (await fetch(base + '/api/admin/apps', { headers: H })).json()).apps;
for (const id of ids) {
  const a = apps.find(x => x.id === id); if (!a) { console.error('নেই:', id); process.exitCode = 1; continue; }
  if (a.trust?.state === 'review') await fetch(`${base}/api/admin/apps/${id}/approve`, { method: 'POST', headers: H, body: JSON.stringify({ note: 'CI স্ক্রিনশটের স্থানীয় পরীক্ষা-স্টোর' }) });
  const r = await fetch(base + '/api/admin/apps', { method: 'POST', headers: H, body: JSON.stringify({ ...a, status: 'live', isNew: false }) });
  console.log(id, r.status);
}
