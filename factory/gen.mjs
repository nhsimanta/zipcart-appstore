#!/usr/bin/env node
// ZipCart অ্যাপ ফ্যাক্টরি: catalog | build [id…] | publish [id…]
//   catalog  — apps.mjs থেকে catalog.json এন্ট্রি + আইকন/OG ছবি (idempotent; status/APK ছোঁয় না)
//   build    — হার্ডেন্ড WebView টেমপ্লেট থেকে সাইন-করা APK  (env: ZIP_KEYSTORE, ZIP_KEYSTORE_PASSWORD, ZIP_KEY_ALIAS, ZIP_KEY_PASSWORD, ANDROID_HOME)
//   publish  — APK স্টোরে আপলোড (env: STORE_URL, ADMIN_KEY); স্টোরের স্ক্যান-গেট রায় দেয়
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expand, HOST, VERSION, VERSION_CODE, NATIVE_VERSION, NATIVE_VERSION_CODE } from './apps.mjs';
// প্রতি অ্যাপের সংস্করণ: নেটিভ অ্যাপ আলাদা (WebView সংস্করণের ওপর আপডেট); versionCode কখনো নামে না।
// নতুন নেটিভ অ্যাপ (আগের কোনো WebView সংস্করণ নেই) নিজের `version` দেয় ও versionCode ১ থেকে শুরু করে।
const verOf = a => a.version || (a.native ? NATIVE_VERSION : VERSION);
const codeOf = a => Math.max(Number(process.env.VERSION_CODE || VERSION_CODE), a.native && !a.version ? NATIVE_VERSION_CODE : 0);
const NATIVE_NOTE = 'নেটিভ অ্যাপ: ইচ্ছা করলে হ্যান্ডস-ফ্রি ব্লুটুথ চড়া (যাত্রী) ও ডিউটি মোড (চালক/কন্ডাক্টর)।';
import { svg, vector, png, SEED_ICONS } from './lib-icons.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..');
const [cmd = 'catalog', ...ids] = process.argv.slice(2);
const apps = expand().filter(a => !ids.length || ids.includes(a.id));
const today = new Date().toISOString().slice(0, 10);

const PERM_BN = { camera: 'ক্যামেরা (ছবি তোলা)', location: 'আনুমানিক অবস্থান', mic: 'মাইক্রোফোন (কল)',
  // নেটিভ অ্যাপ (native/…) — শুধু যেখানে ঘোষিত
  fineLocation: 'সঠিক অবস্থান (GPS) — হ্যান্ডস-ফ্রি/ডিউটি চালু থাকলে', bleScan: 'কাছের বাসের ব্লুটুথ সংকেত শোনা', bleAdvertise: 'বাসের ব্লুটুথ সংকেত পাঠানো',
  fgs: 'চালু থাকলে পেছনে চলা (সবসময় নোটিফিকেশনসহ)', notify: 'নোটিফিকেশন',
  fullScreen: 'লক-স্ক্রিনে পুরো পর্দায় অফার দেখানো', wake: 'ডিউটি চলাকালে ফোন জাগিয়ে রাখা', vibrate: 'কম্পন' };
const P = 'android.permission.';
const PERM_ID = { camera: P + 'CAMERA', location: P + 'ACCESS_COARSE_LOCATION', mic: P + 'RECORD_AUDIO',
  fineLocation: P + 'ACCESS_FINE_LOCATION', bleScan: [P + 'BLUETOOTH_SCAN', P + 'BLUETOOTH', P + 'BLUETOOTH_ADMIN'], bleAdvertise: [P + 'BLUETOOTH_ADVERTISE', P + 'BLUETOOTH', P + 'BLUETOOTH_ADMIN'],
  fgs: [P + 'FOREGROUND_SERVICE', P + 'FOREGROUND_SERVICE_LOCATION'], notify: P + 'POST_NOTIFICATIONS',
  fullScreen: P + 'USE_FULL_SCREEN_INTENT', wake: P + 'WAKE_LOCK', vibrate: P + 'VIBRATE' };
const STEPS = { customer: ['অ্যাপ খুলে সাইন-ইন/নিবন্ধন করুন', 'যা খুঁজছেন তা খুঁজে নিন', 'অ্যাপের ভেতরেই বুকিং/অর্ডার ও পেমেন্ট করুন', 'অবস্থা অ্যাপেই দেখুন'], seller: ['ZipCart অ্যাকাউন্টে ঢুকুন', 'আপনার তালিকা/সেবা যোগ করুন', 'অর্ডার ও বুকিং সামলান', 'নিজের ব্যালেন্স ও বিবরণী দেখুন'], agent: ['এজেন্ট অ্যাকাউন্টে ঢুকুন', 'নিজের রেফারেল লিংক শেয়ার করুন', 'বিক্রয় ও কমিশনের বিবরণী দেখুন'] };

function entry(a) {
  const perms = Object.keys(PERM_BN).filter(k => a.perms?.[k]);
  const e = {
    id: a.id, name: a.name, tagline: a.tagline, description: a.description, category: a.category, icon: `icons/${a.id}.svg`, ogImage: `icons/og-${a.id}.png`, color: a.color, developer: 'ZipCart',
    version: verOf(a), updated: today, status: 'soon', roles: [a.who], vertical: a.vertical, role: a.role,
    features: a.highlights.map(h => h[0]), permissions: ['ইন্টারনেট', ...perms.map(k => PERM_BN[k])],
    highlights: a.highlights.map(([t, d]) => ({ t, d })),
    audience: [a.who + (a.roleKey === 'customer' ? '' : ' হিসেবে ZipCart-এ কাজ করেন যাঁরা'), 'ফোনে সহজে, ব্রাউজার ছাড়া ব্যবহার করতে চান এমন যে কেউ'].filter(Boolean),
    howItWorks: STEPS[a.role] || STEPS.customer,
    keywords: [a.name, a.category, 'ZipCart', a.who],
    faq: [
      { q: 'অ্যাপটি কি সত্যিই বিনামূল্যে?', a: 'অ্যাপ নামানো বিনামূল্যে। অ্যাপের ভেতরে কেনাকাটা বা সেবার লেনদেন হলে সেই সেবার নিজস্ব মূল্য ও ফি প্রযোজ্য — তা লেনদেনের আগে স্পষ্ট দেখানো হয়।' },
      { q: 'এটি কি আলাদা কোনো ওয়েবসাইট?', a: `না। এটি ZipCart-এর নিজস্ব সাইটকে অ্যাপের মতো খোলে এবং শুধু ${HOST}-এর পাতাই ভেতরে চালায়; বাইরের লিংক আপনার ব্রাউজারে যায়। তাই ওয়েবে যা পারেন, এখানেও তাই।` },
      { q: 'অ্যাপ কী কী অনুমতি চায়?', a: 'ইন্টারনেট এবং ওপরের তালিকার অনুমতি। কোনো এসএমএস, কল-তালিকা, কন্টাক্ট বা সব-ফাইলের অনুমতি চায় না। ক্যামেরা/মাইক/অবস্থা শুধু আপনি চাপলে ও অনুমতি দিলে চলে।' },
      { q: 'এই অ্যাপ কি নিরাপদ?', a: 'প্রকাশের আগে সিগনেচার, অনুমতি ও কোড স্বয়ংক্রিয়ভাবে যাচাই হয়; ফল এই পেইজের "নিরাপত্তা যাচাই" অংশে প্রকাশ্য। কোনো ঝুঁকি-যাচাই শতভাগ গ্যারান্টি দিতে পারে না।' },
    ],
    ageRating: 'সবার জন্য', priceNote: 'বিনামূল্যে',
    package: a.package, declaredPermissions: ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', ...perms.flatMap(k => PERM_ID[k])], declaredHosts: a.hosts || [HOST], startUrl: a.startUrl,
    platforms: { web: { url: a.startUrl }, android: { apk: '', sha256: '', size: '', minVersion: 'Android 7' }, ios: { url: '' } },
    changelog: [{ version: verOf(a), date: today, notes: a.native && !a.version ? NATIVE_NOTE : 'প্রথম সংস্করণ।' }],
  };
  return { ...e, ...a.listing };
}

if (cmd === 'catalog') {
  const f = path.join(root, 'catalog.json'), c = JSON.parse(fs.readFileSync(f, 'utf8'));
  fs.mkdirSync(path.join(root, 'public/icons'), { recursive: true });
  let added = 0, kept = 0;
  for (const a of apps) {
    if (a.noCatalog) continue;                         // আলাদা প্রজেক্টের এন্ট্রি হাতে-লেখা (যেমন মিহরাব)
    fs.writeFileSync(path.join(root, `public/icons/${a.id}.svg`), svg(a.art || a.glyph, a.color, a.role));
    fs.writeFileSync(path.join(root, `public/icons/${a.id}.png`), png(a.art || a.glyph, a.color, a.art ? 512 : 192, a.art ? 512 : 192, { role: a.role }));
    fs.writeFileSync(path.join(root, `public/icons/og-${a.id}.png`), png(a.art || a.glyph, a.color, 1200, 630, { rounded: false, fit: 630, role: a.role }));
    const e = entry(a), i = c.apps.findIndex(x => x.id === a.id);
    if (i < 0) { c.apps.push(e); added++; } else { const o = c.apps[i]; c.apps[i] = { ...e, status: o.status, platforms: { ...e.platforms, android: o.platforms?.android || e.platforms.android, web: o.platforms?.web?.url ? o.platforms.web : e.platforms.web }, version: o.version, changelog: o.changelog || e.changelog, updated: o.updated }; kept++; }
    if (!c.categories.includes(a.category)) c.categories.push(a.category);
  }
  for (const [id, glyph, color] of SEED_ICONS) {
    fs.writeFileSync(path.join(root, `public/icons/${id}.svg`), svg(glyph, color));
    fs.writeFileSync(path.join(root, `public/icons/${id}.png`), png(glyph, color, 192, 192));
    fs.writeFileSync(path.join(root, `public/icons/og-${id}.png`), png(glyph, color, 1200, 630, { rounded: false, fit: 630 }));
  }
  fs.writeFileSync(path.join(root, 'public/og-default.png'), png('bag', '#0b5d3b', 1200, 630, { rounded: false, fit: 630 }));
  fs.writeFileSync(f, JSON.stringify(c, null, 2) + '\n');
  console.log(`catalog: ${added} নতুন, ${kept} হালনাগাদ, মোট ${c.apps.length}`);
}

if (cmd === 'build') {
  const tpl = path.join(here, 'template'), out = path.join(here, 'out'); fs.mkdirSync(out, { recursive: true });
  if (!process.env.ZIP_KEYSTORE) { console.error('ZIP_KEYSTORE সেট নেই — রিলিজ কী ছাড়া বিল্ড করা হয় না'); process.exit(2); }
  fs.writeFileSync(path.join(tpl, 'local.properties'), `sdk.dir=${process.env.ANDROID_HOME || '/opt/android-sdk'}\n`);
  let fail = 0;
  for (const a of apps) {
    if (a.native) { if (!buildNative(a)) fail++; continue; }
    fs.writeFileSync(path.join(tpl, 'app/src/main/res/drawable/ic_fg.xml'), vector(a.art || a.glyph, a.color, a.role));
    const e = entry(a), P = k => (a.perms?.[k] ? 'true' : 'false');
    const args = ['-q', 'assembleRelease', `-PappId=${a.package}`, `-PappName=${a.name}`, `-PstartUrl=${a.startUrl}`, `-Phosts=${a.hosts.join(',')}`, `-Pcolor=${a.color}`, `-PversionCode=${process.env.VERSION_CODE || VERSION_CODE}`, `-PversionName=${VERSION}`, `-Pcamera=${P('camera')}`, `-Plocation=${P('location')}`, `-Pmic=${P('mic')}`, `-Pexternal=${!a.noExternal}`, `-Pchildlock=${!!a.childLock}`];
    let ok = false;
    for (let t = 1; t <= 4 && !ok; t++) {
      const r = spawnSync(process.env.GRADLE || 'gradle', args, { cwd: tpl, encoding: 'utf8', env: process.env }); ok = r.status === 0;
      if (!ok) { console.error(`[${a.id}] বিল্ড ব্যর্থ (চেষ্টা ${t}): ${(r.stderr || '').split('\n').filter(l => !/Picked up/.test(l)).slice(-3).join(' | ')}`); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000); }
    }
    if (!ok) { fail++; continue; }
    const apk = path.join(tpl, 'app/build/outputs/apk/release/app-release.apk'), dst = path.join(out, `${a.id}-${VERSION}.apk`);
    fs.copyFileSync(apk, dst); console.log(`[${a.id}] ✓ ${dst} (${(fs.statSync(dst).size / 1024).toFixed(0)} KB)`);
  }
  process.exit(fail ? 1 : 0);

  // নেটিভ অ্যাপ (যেমন native/jatra, flavor = a.native; 'main' = flavor ছাড়া, যেমন native/rider): একই রিলিজ কী, একই নাম-রীতি factory/out/<id>-<VERSION>.apk
  function buildNative(a) {
    const dir = path.join(root, 'native', a.vertical), flavor = a.native === 'main' ? '' : a.native, Cap = flavor ? flavor[0].toUpperCase() + flavor.slice(1) : '';
    fs.writeFileSync(path.join(dir, 'local.properties'), `sdk.dir=${process.env.ANDROID_HOME || '/opt/android-sdk'}\n`);
    fs.writeFileSync(path.join(dir, 'app/src/main/res/drawable/ic_fg.xml'), vector(a.art || a.glyph, a.color, a.role));
    const args = ['-q', `assemble${Cap}Release`, `-Phost=${HOST}`, `-Phosts=${a.hosts.join(',')}`, `-Pcolor=${a.color}`, `-PversionCode=${codeOf(a)}`, `-PversionName=${verOf(a)}`, `-P${!flavor ? 'appName' : flavor === 'crew' ? 'crewName' : 'passengerName'}=${a.name}`];
    let ok = false;
    for (let t = 1; t <= 4 && !ok; t++) {
      const r = spawnSync(process.env.GRADLE || 'gradle', args, { cwd: dir, encoding: 'utf8', env: process.env }); ok = r.status === 0;
      if (!ok) { console.error(`[${a.id}] বিল্ড ব্যর্থ (চেষ্টা ${t}): ${(r.stderr || '').split('\n').filter(l => !/Picked up/.test(l)).slice(-3).join(' | ')}`); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000); }
    }
    if (!ok) return false;
    const apk = path.join(dir, flavor ? `app/build/outputs/apk/${flavor}/release/app-${flavor}-release.apk` : 'app/build/outputs/apk/release/app-release.apk'), dst = path.join(out, `${a.id}-${verOf(a)}.apk`);
    fs.copyFileSync(apk, dst); console.log(`[${a.id}] ✓ নেটিভ ${dst} (${(fs.statSync(dst).size / 1024).toFixed(0)} KB)`);
    return true;
  }
}

if (cmd === 'publish') {
  const base = (process.env.STORE_URL || '').replace(/\/$/, ''), key = process.env.ADMIN_KEY;
  if (!base || !key) { console.error('STORE_URL ও ADMIN_KEY দরকার'); process.exit(2); }
  const login = await fetch(base + '/api/admin/login', { method: 'POST', body: JSON.stringify({ key }) }); const tok = (await login.json()).token; if (!tok) { console.error('অ্যাডমিন লগইন ব্যর্থ'); process.exit(2); }
  const H = { authorization: 'Bearer ' + tok };
  const olds = (await (await fetch(base + '/api/admin/apps', { headers: H })).json()).apps, have = new Set(olds.map(x => x.id));
  let bad = 0;
  for (const a of apps) {
    const f = path.join(here, 'out', `${a.id}-${verOf(a)}.apk`); if (!fs.existsSync(f)) { console.log(`[${a.id}] APK নেই, বাদ`); continue; }
    if (!have.has(a.id)) { const r = await fetch(base + '/api/admin/apps', { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ ...entry(a), isNew: true, web: a.startUrl, minAndroid: 'Android 7', changeNote: 'প্রথম সংস্করণ।' }) }); if (!r.ok) { console.error(`[${a.id}] এন্ট্রি ব্যর্থ`, await r.text()); bad++; continue; } }
    else if (a.native) {
      // আগের WebView তালিকার ওপর নেটিভ APK: স্ক্যান-গেট ঘোষিত অনুমতি দেখে, তাই আগে তালিকার অনুমতি/বিবরণ হালনাগাদ।
      // অ্যাডমিনের অন্য সম্পাদনা (স্ট্যাটাস, ক্যাটাগরি, ট্যাগলাইন, FAQ …) যেমন আছে থাকে।
      const old = olds.find(x => x.id === a.id), e = entry(a);
      const body = { ...old, name: e.name, description: e.description, roles: e.roles, permissions: e.permissions, declaredPermissions: e.declaredPermissions, declaredHosts: e.declaredHosts, startUrl: e.startUrl, package: e.package,
        version: verOf(a), status: old.status, web: a.startUrl, ios: old.platforms?.ios?.url || '', minAndroid: old.platforms?.android?.minVersion || 'Android 7', changeNote: a.version ? 'হালনাগাদ।' : NATIVE_NOTE };
      const r = await fetch(base + '/api/admin/apps', { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) { console.error(`[${a.id}] তালিকা হালনাগাদ ব্যর্থ`, await r.text()); bad++; continue; }
    }
    // অ্যাডমিন API দিয়ে বানানো এন্ট্রিতে আইকন থাকে না
    const icon = path.join(root, `public/icons/${a.id}.png`);
    if (!olds.find(x => x.id === a.id)?.icon && fs.existsSync(icon)) {
      const ri = await fetch(`${base}/api/admin/apps/${a.id}/icon?t=png`, { method: 'POST', headers: H, body: fs.readFileSync(icon) });
      if (!ri.ok) console.error(`[${a.id}] আইকন বসেনি`, await ri.text());
    }
    const r = await fetch(`${base}/api/admin/apps/${a.id}/apk?version=${verOf(a)}`, { method: 'POST', headers: H, body: fs.readFileSync(f) }); const j = await r.json();
    if (!r.ok) { console.error(`[${a.id}] ✗ ${j.error}`); bad++; } else console.log(`[${a.id}] আপলোড → ${j.trust.state}${j.trust.reason ? ' (' + j.trust.reason + ')' : ''}`);
  }
  process.exit(bad ? 1 : 0);
}
