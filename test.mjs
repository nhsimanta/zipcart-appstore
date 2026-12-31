import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import assert from 'node:assert/strict';
process.env.STORE_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'store-')); process.env.ADMIN_KEY = 'correct-horse-key'; process.env.STORE_ORIGIN = 'https://apps.example.test';
const { server, scanPending, accounts } = await import('./server.js');
await new Promise(r => server.listen(0, r)); const b = 'http://localhost:' + server.address().port;
const J = (p, o = {}, t) => fetch(b + p, { ...o, headers: { ...(o.headers || {}), ...(t ? { authorization: 'Bearer ' + t } : {}) } });
const REAL = fs.readFileSync('public/apk/tajweed-sathi-0.2.0.apk');
// পাবলিক
const c = await (await J('/api/apps')).json(); assert.equal(c.apps[0].id, 'mihrab');
assert.equal((await J('/api/apps/mihrab/get?k=web', { method: 'POST' })).status, 200);
assert.equal((await J('/api/apps/nope/get?k=web', { method: 'POST' })).status, 404);
assert.equal((await J('/../catalog.json')).status, 404);
// অ্যাডমিন ছাড়া নয়
assert.equal((await J('/api/admin/apps')).status, 401);
assert.equal((await J('/api/admin/apps', {}, 'fake')).status, 401);
assert.equal((await J('/api/admin/login', { method: 'POST', body: '{"key":"x"}' })).status, 401);
const t = (await (await J('/api/admin/login', { method: 'POST', body: '{"key":"correct-horse-key"}' })).json()).token; assert.ok(t);
const post = (p, o) => J('/api/admin/' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }, t);

// ---- বীজ APK (তাজবিদ): স্ক্যানের আগে ও পরে গেট ----
assert.equal((await J('/apk/tajweed-sathi-0.2.0.apk')).status, 403, 'রিপোর্ট ছাড়া ডাউনলোড নয়');
await scanPending();
const sec = await (await J('/api/apps/tajweed-sathi/security')).json();
assert.equal(sec.state, 'review'); assert.equal(sec.downloadable, false); assert.equal(sec.label.signature.verified, true); assert.equal(sec.label.signature.debug, true);
assert.equal((await J('/apk/tajweed-sathi-0.2.0.apk')).status, 403, 'ডিবাগ-সাইন করা: অনুমোদন ছাড়া নয়');
assert.equal((await post('apps/tajweed-sathi/approve', { note: 'ছোট' })).status, 400);
assert.equal((await post('apps/tajweed-sathi/approve', { note: 'পরীক্ষামূলক সংস্করণ, ডিবাগ কী জানা আছে; রিলিজ কী আসার আগ পর্যন্ত' })).status, 200);
const dl = await J('/apk/tajweed-sathi-0.2.0.apk'); assert.equal(dl.status, 200); assert.equal(dl.headers.get('x-apk-sha256'), c.apps[1].platforms.android.sha256);
assert.equal((await dl.arrayBuffer()).byteLength, REAL.length);

// ---- নতুন অ্যাপ, যাচাই ----
assert.equal((await post('apps', { id: 'Bad Id', name: 'x', isNew: true })).status, 400);
assert.equal((await post('apps', { id: 'js', name: 'x', web: 'javascript:alert(1)', isNew: true })).status, 400);
assert.equal((await post('apps', { id: 'mihrab', name: 'x', isNew: true })).status, 409);
assert.equal((await post('apps', { id: 'pk', name: 'x', package: 'Not A Package', isNew: true })).status, 400);
const r0 = await post('apps', { id: 'demo', name: 'ডেমো', status: 'soon', features: 'এক\nদুই', web: 'https://e.com', changeNote: 'প্রথম', isNew: true, highlights: 'শিরোনাম | বর্ণনা\nঅচল লাইন', faq: 'প্রশ্ন? | উত্তর', keywords: 'a, b', declaredPermissions: 'INTERNET\nRECORD_AUDIO', vertical: 'demo', role: 'agent' }); assert.equal(r0.status, 200);
const app = (await r0.json()).app; assert.deepEqual(app.highlights, [{ t: 'শিরোনাম', d: 'বর্ণনা' }]); assert.deepEqual(app.declaredPermissions, ['android.permission.INTERNET', 'android.permission.RECORD_AUDIO']); assert.equal(app.role, 'agent');
// APK: ভুল ফাইল, জাল "PK" ফাইল, টেম্পার-করা
const apkP = (v, body, id = 'demo') => J(`/api/admin/apps/${id}/apk?version=${v}`, { method: 'POST', body }, t);
assert.equal((await apkP('1.0.0', Buffer.from('not an apk'.repeat(200)))).status, 400);
let bad = await apkP('1.0.0', Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(5000, 7)])); assert.equal(bad.status, 422, 'জাল ফাইল ব্লক'); assert.ok(!fs.existsSync(path.join(process.env.STORE_DATA, 'apk', 'demo-1.0.0.apk')));
const tam = Buffer.from(REAL); tam[20 * 1048576] ^= 0xff;
bad = await apkP('1.0.0', tam); assert.equal(bad.status, 422); assert.match((await bad.json()).error, /সিগনেচার/);
// ঘোষিত প্যাকেজ না মিললে ব্লক
await post('apps', { id: 'demo', name: 'ডেমো', package: 'app.zipcart.other' });
bad = await apkP('1.0.0', REAL); assert.equal(bad.status, 422); assert.match((await bad.json()).error, /প্যাকেজ/);
await post('apps', { id: 'demo', name: 'ডেমো', package: '' });
// সঠিক APK → রিভিউ (ডিবাগ কী); প্যাকেজ নিজে বসে
const r = await (await apkP('1.0.0', REAL)).json(); assert.equal(r.app.platforms.android.apk, 'apk/demo-1.0.0.apk'); assert.equal(r.app.package, 'org.tajweedsathi.tajweed_sathi'); assert.equal(r.trust.state, 'review');
assert.equal((await J('/apk/demo-1.0.0.apk')).status, 404, 'soon অবস্থায় নয়');
await post('apps', { id: 'demo', name: 'ডেমো', status: 'live', version: '1.0.0' });
assert.equal((await J('/apk/demo-1.0.0.apk')).status, 403, 'live কিন্তু অনুমোদনহীন');
assert.equal((await post('apps/demo/approve', { note: 'টেস্ট: ডিবাগ কী গ্রহণযোগ্য' })).status, 200);
assert.equal((await J('/apk/demo-1.0.0.apk')).status, 200);
assert.equal((await apkP('1.0.1', REAL)).status, 200, 'একই সাইনার, একই versionCode');
// ---- প্রত্যাহার ----
assert.equal((await post('apps/demo/revoke', { reason: 'ক' })).status, 400);
assert.equal((await post('apps/demo/approve', { note: 'টেস্ট: নতুন সংস্করণও গ্রহণযোগ্য' })).status, 200);
assert.equal((await post('apps/demo/revoke', { reason: 'সন্দেহজনক আচরণ পাওয়া গেছে' })).status, 200);
assert.equal((await J('/apk/demo-1.0.1.apk')).status, 403);
const rev = await (await J('/api/revoked')).json(); assert.ok(rev.revoked.some(x => x.appId === 'demo'));
assert.equal((await J('/api/apps/demo/release')).status, 404);
await post('apps/demo/unrevoke', {}); assert.equal((await J('/apk/demo-1.0.1.apk')).status, 200);
// ---- স্বাক্ষরিত রিলিজ ----
const rel = await (await J('/api/apps/demo/release')).json(); const key = await (await J('/api/store-key')).json();
const { signature, keyFingerprint, ...rest } = rel;
const canon = o => Array.isArray(o) ? '[' + o.map(canon).join(',') + ']' : o && typeof o === 'object' ? '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}' : JSON.stringify(o);
const pub = crypto.createPublicKey({ key: Buffer.from(key.spki, 'base64'), format: 'der', type: 'spki' });
assert.ok(crypto.verify(null, Buffer.from(canon(rest)), pub, Buffer.from(signature, 'base64')), 'স্বাক্ষর মেলে');
assert.equal(keyFingerprint, key.fingerprint); assert.equal(rel.sha256.length, 64); assert.ok(rel.url.startsWith('https://apps.example.test/apk/'));
rest.sha256 = 'f'.repeat(64); assert.ok(!crypto.verify(null, Buffer.from(canon(rest)), pub, Buffer.from(signature, 'base64')), 'বদলালে স্বাক্ষর ভাঙে');
// ---- ইনস্টল-করা অ্যাপ যাচাই ----
const sg = (await (await J('/api/apps/demo/security')).json()).label.signature.signer;
const ck = await (await J('/api/check', { method: 'POST', body: JSON.stringify({ apps: [{ package: 'org.tajweedsathi.tajweed_sathi', versionCode: 2, signer: sg }, { package: 'org.tajweedsathi.tajweed_sathi', versionCode: 2, signer: 'a'.repeat(64) }, { package: 'com.random.app', versionCode: 1 }] }) })).json();
assert.deepEqual(ck.results.map(x => x.status), ['ok', 'signer-mismatch', 'unknown']);
// ---- SSR পেইজ, OG, JSON-LD, sitemap ----
const pg = await J('/a/tajweed-sathi'); assert.equal(pg.status, 200); const h = await pg.text();
assert.match(h, /<title>তাজবিদ সাথী/); assert.match(h, /property="og:title"/); assert.match(h, /application\/ld\+json/); assert.match(h, /নিরাপত্তা যাচাই/); assert.match(h, /rel="canonical" href="https:\/\/apps\.example\.test\/a\/tajweed-sathi"/);
assert.equal((await J('/a/nope')).status, 404);
const sm = await (await J('/sitemap.xml')).text(); assert.match(sm, /\/a\/tajweed-sathi/); assert.equal((await J('/robots.txt')).status, 200);
// XSS: নামে স্ক্রিপ্ট ঢোকালে escape হয়
await post('apps', { id: 'demo', name: '<img src=x onerror=alert(1)>', status: 'live', tagline: '"><script>x</script>' });
const xh = await (await J('/a/demo')).text(); assert.ok(!xh.includes('<img src=x onerror')); assert.ok(!xh.includes('"><script>x</script>'));
// ---- অভিযোগ ----
const rp = await J('/api/apps/demo/report', { method: 'POST', body: JSON.stringify({ reason: 'fake', note: 'নকল' }) }); assert.equal(rp.status, 200);
const list = await (await J('/api/admin/apps', {}, t)).json(); assert.equal(list.apps.find(a => a.id === 'demo').trust.abuse, 1); assert.equal(list.abuse[0].appId, 'demo');
// লুকানো = জনসমক্ষে নেই
await post('apps', { id: 'demo', name: 'ডেমো', status: 'hidden' });
assert.ok(!(await (await J('/api/apps')).json()).apps.some(a => a.id === 'demo'));
// তালিকার বাইরে (unlisted): তালিকা/sitemap-এ নেই, কিন্তু সরাসরি লিংকে পেইজ আছে (noindex); লুকানো-র মতো ৪০৪ নয়
await post('apps', { id: 'demo', name: 'ডেমো', status: 'unlisted' });
assert.ok(!(await (await J('/api/apps')).json()).apps.some(a => a.id === 'demo'));
assert.ok(!(await (await J('/sitemap.xml')).text()).includes('/a/demo'));
const ul = await J('/a/demo'); assert.equal(ul.status, 200); assert.match(await ul.text(), /name="robots" content="noindex,nofollow"/);
assert.equal((await J('/api/apps/demo/security')).status, 200);
const lv = await (await J('/a/tajweed-sathi')).text(); assert.ok(!lv.includes('noindex'));
await post('apps', { id: 'demo', name: 'ডেমো', status: 'hidden' });
assert.equal((await J('/a/demo')).status, 404);
// আইকন ও স্ক্রিনশট
const png = Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG'), Buffer.alloc(100)]);
assert.equal((await J('/api/admin/apps/demo/icon?t=png', { method: 'POST', body: png }, t)).status, 200);
assert.equal((await J('/api/admin/apps/demo/icon?t=png', { method: 'POST', body: Buffer.from('hello') }, t)).status, 400);
assert.equal((await J('/api/admin/apps/demo/shot?t=png&c=ক', { method: 'POST', body: png }, t)).status, 200);
// মুছা
assert.equal((await J('/api/admin/apps/demo', { method: 'DELETE' }, t)).status, 200);
assert.ok(!fs.existsSync(path.join(process.env.STORE_DATA, 'apk', 'demo-1.0.0.apk')));
// অ্যাকাউন্ট: ইমেইল-কোড → ফোন যুক্ত → ওয়েব থেকে ইনস্টল-অনুরোধ
{
  const P = (p, o, tok) => J(p, { method: 'POST', body: JSON.stringify(o) }, tok);
  assert.equal((await (await J('/api/account/config')).json()).enabled, false);
  assert.equal((await P('/api/account/code', { email: 'a@b.co' })).status, 503);
  const box = {}; accounts.useMailer(async (to, s) => { box[to] = s.match(/\d{6}/)[0]; });
  assert.equal((await P('/api/account/code', { email: 'ভুল' })).status, 400);
  assert.equal((await P('/api/account/code', { email: 'A@b.co' })).status, 200);
  const wrong = box['a@b.co'] === '000000' ? '111111' : '000000';
  assert.equal((await P('/api/account/verify', { email: 'a@b.co', code: wrong })).status, 401);
  const web = (await (await P('/api/account/verify', { email: 'a@b.co', code: box['a@b.co'] })).json()).token; assert.ok(web);
  assert.equal((await P('/api/account/verify', { email: 'a@b.co', code: box['a@b.co'] })).status, 401); // একবারই
  await P('/api/account/code', { email: 'a@b.co' });
  const dev = (await (await P('/api/account/verify', { email: 'a@b.co', code: box['a@b.co'], device: 'Phone <x>' })).json()).token;
  await P('/api/account/code', { email: 'c@d.co' });
  const other = (await (await P('/api/account/verify', { email: 'c@d.co', code: box['c@d.co'] })).json()).token;
  const me = await (await J('/api/account/me', {}, web)).json(); assert.equal(me.devices.length, 1); assert.equal(me.devices[0].name, 'Phone x');
  const deviceId = me.devices[0].id;
  assert.equal((await J('/api/account/me', {}, dev)).status, 401); // ফোনের টোকেনে ওয়েব নয়
  assert.equal((await J('/api/device/installs', {}, web)).status, 401);
  assert.equal((await P('/api/account/install', { deviceId, appId: 'tajweed-sathi' })).status, 401);
  assert.equal((await P('/api/account/install', { deviceId, appId: 'tajweed-sathi' }, other)).status, 404); // অন্যের ফোনে নয়
  assert.equal((await P('/api/account/install', { deviceId, appId: 'mihrab' }, web)).status, 404); // APK নেই
  assert.equal((await P('/api/account/install', { deviceId, appId: 'tajweed-sathi' }, web)).status, 200);
  const q = await (await J('/api/device/installs', {}, dev)).json(); assert.equal(q.email, 'a@b.co'); assert.deepEqual(q.installs.map(x => x.appId), ['tajweed-sathi']);
  await P('/api/device/done', { appId: 'tajweed-sathi' }, dev);
  assert.equal((await (await J('/api/device/installs', {}, dev)).json()).installs.length, 0);
  assert.equal((await J('/api/account/me', { method: 'DELETE' }, web)).status, 200);
  assert.equal((await J('/api/device/installs', {}, dev)).status, 401);
  assert.ok(!fs.readFileSync(path.join(process.env.STORE_DATA, 'accounts.json'), 'utf8').includes('a@b.co'));
}
// লগআউট
await J('/api/admin/logout', { method: 'POST' }, t); assert.equal((await J('/api/admin/apps', {}, t)).status, 401);
// ব্রুট-ফোর্স সীমা
for (let i = 0; i < 6; i++) await J('/api/admin/login', { method: 'POST', body: '{"key":"w"}' });
assert.equal((await J('/api/admin/login', { method: 'POST', body: '{"key":"correct-horse-key"}' })).status, 429);
console.log('ok'); server.close();
