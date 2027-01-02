#!/usr/bin/env node
// Zip Store ক্লায়েন্ট বিল্ড + (ঐচ্ছিক) স্টোরে আপলোড।
//   node client/build.mjs build     env: ZIP_KEYSTORE* (রিলিজ কী), STORE_URL (https), STORE_KEY_FP (প্রস্তাবিত), VERSION_CODE, ANDROID_HOME
//   node client/build.mjs publish   env: STORE_URL, ADMIN_KEY  → স্ক্যান-গেটে যায়; "পর্যালোচনা" আসবে (অন্য অ্যাপ ইনস্টলের অনুমতি), অ্যাডমিন কারণ লিখে অনুমোদন দেবেন
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), VERSION = process.env.VERSION_NAME || '1.2.0', out = path.join(here, 'out');
const [cmd = 'build'] = process.argv.slice(2);
if (cmd === 'build') {
  if (!process.env.ZIP_KEYSTORE) { console.error('ZIP_KEYSTORE সেট নেই — রিলিজ কী ছাড়া বিল্ড করা হয় না'); process.exit(2); }
  const url = process.env.STORE_URL || ''; if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url.replace(/\/$/, ''))) { console.error('STORE_URL দরকার (শুধু https://হোস্ট)'); process.exit(2); }
  if (!/^[a-f0-9]{64}$/i.test(process.env.STORE_KEY_FP || '')) console.error('⚠ STORE_KEY_FP নেই: অ্যাপ প্রথম ব্যবহারে স্টোরের কী পিন করবে (TOFU)। রিলিজে /api/store-key-র fingerprint দিন।');
  fs.writeFileSync(path.join(here, 'local.properties'), `sdk.dir=${process.env.ANDROID_HOME || '/opt/android-sdk'}\n`); fs.mkdirSync(out, { recursive: true });
  const args = ['-q', 'assembleRelease', `-PstoreUrl=${url.replace(/\/$/, '')}`, `-PstoreKeyFp=${(process.env.STORE_KEY_FP || '').toLowerCase()}`, `-PversionCode=${process.env.VERSION_CODE || '1'}`, `-PversionName=${VERSION}`];
  const r = spawnSync(process.env.GRADLE || 'gradle', args, { cwd: here, stdio: 'inherit', env: process.env }); if (r.status) process.exit(r.status);
  const dst = path.join(out, `zip-store-${VERSION}.apk`); fs.copyFileSync(path.join(here, 'app/build/outputs/apk/release/app-release.apk'), dst); console.log('✓', dst, (fs.statSync(dst).size / 1024).toFixed(0) + ' KB');
}
if (cmd === 'publish') {
  const base = (process.env.STORE_URL || '').replace(/\/$/, ''), key = process.env.ADMIN_KEY; if (!base || !key) { console.error('STORE_URL ও ADMIN_KEY দরকার'); process.exit(2); }
  const f = path.join(out, `zip-store-${VERSION}.apk`); if (!fs.existsSync(f)) { console.error('APK নেই — আগে build'); process.exit(2); }
  const cat = JSON.parse(fs.readFileSync(path.join(here, '../catalog.json'), 'utf8')).apps.find(a => a.id === 'zip-store');
  const tok = (await (await fetch(base + '/api/admin/login', { method: 'POST', body: JSON.stringify({ key }) })).json()).token; if (!tok) { console.error('অ্যাডমিন লগইন ব্যর্থ'); process.exit(2); }
  const H = { authorization: 'Bearer ' + tok, 'content-type': 'application/json' };
  const have = (await (await fetch(base + '/api/admin/apps', { headers: H })).json()).apps.some(x => x.id === 'zip-store');
  if (have) { // নতুন সংস্করণের অনুমতি তালিকায় না থাকলে স্ক্যান-গেট "ঘোষণার বাইরের অনুমতি" ধরে
    const old = (await (await fetch(base + '/api/admin/apps', { headers: H })).json()).apps.find(x => x.id === 'zip-store');
    const body = { ...old, permissions: cat.permissions, declaredPermissions: cat.declaredPermissions, web: old.platforms.web.url, ios: old.platforms.ios.url, minAndroid: old.platforms.android.minVersion, changeNote: '' };
    const r = await fetch(base + '/api/admin/apps', { method: 'POST', headers: H, body: JSON.stringify(body) }); if (!r.ok) { console.error('তালিকা হালনাগাদ ব্যর্থ', await r.text()); process.exit(1); }
  }
  if (!have) { const r = await fetch(base + '/api/admin/apps', { method: 'POST', headers: H, body: JSON.stringify({ ...cat, isNew: true, web: '', minAndroid: 'Android 7', changeNote: 'প্রথম সংস্করণ।' }) }); if (!r.ok) { console.error('এন্ট্রি ব্যর্থ', await r.text()); process.exit(1); } }
  const r = await fetch(`${base}/api/admin/apps/zip-store/apk?version=${VERSION}`, { method: 'POST', headers: { authorization: H.authorization }, body: fs.readFileSync(f) }); const j = await r.json();
  if (!r.ok) { console.error('✗', j.error); process.exit(1); } console.log('আপলোড →', j.trust.state, '(review হলে অ্যাডমিন কারণ লিখে অনুমোদন দিন)');
}
