import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict';
process.env.STORE_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'store-')); process.env.ADMIN_KEY = 'correct-horse-key';
const { server, validateApp } = await import('./server.js');
await new Promise(r => server.listen(0, r)); const b = 'http://localhost:' + server.address().port;
const J = (p, o = {}, t) => fetch(b + p, { ...o, headers: { ...(o.headers || {}), ...(t ? { authorization: 'Bearer ' + t } : {}) } });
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
// নতুন অ্যাপ, যাচাই
assert.equal((await post('apps', { id: 'Bad Id', name: 'x', isNew: true })).status, 400);
assert.equal((await post('apps', { id: 'js', name: 'x', web: 'javascript:alert(1)', isNew: true })).status, 400);
assert.equal((await post('apps', { id: 'mihrab', name: 'x', isNew: true })).status, 409);
let r = await post('apps', { id: 'demo', name: 'ডেমো', status: 'soon', features: 'এক\nদুই', web: 'https://e.com', changeNote: 'প্রথম', isNew: true }); assert.equal(r.status, 200);
// APK: ভুল ফাইল ও সঠিক
const apkP = (v, body) => J(`/api/admin/apps/demo/apk?version=${v}`, { method: 'POST', body }, t);
assert.equal((await apkP('1.0.0', Buffer.from('not an apk'.repeat(200)))).status, 400);
const apk = Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(5000, 7)]);
r = await (await apkP('1.0.0', apk)).json(); assert.equal(r.app.platforms.android.apk, 'apk/demo-1.0.0.apk'); assert.equal(r.app.platforms.android.sha256.length, 64);
// soon অবস্থায় APK সর্বজনীন নয়, live হলে ডাউনলোড হয়
assert.equal((await J('/apk/demo-1.0.0.apk')).status, 404);
await post('apps', { id: 'demo', name: 'ডেমো', status: 'live', version: '1.0.0' });
const dl = await J('/apk/demo-1.0.0.apk'); assert.equal(dl.status, 200); assert.equal((await dl.arrayBuffer()).byteLength, apk.length);
// লুকানো = জনসমক্ষে নেই
await post('apps', { id: 'demo', name: 'ডেমো', status: 'hidden' });
assert.ok(!(await (await J('/api/apps')).json()).apps.some(a => a.id === 'demo'));
// আইকন
const png = Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG'), Buffer.alloc(100)]);
assert.equal((await J('/api/admin/apps/demo/icon?t=png', { method: 'POST', body: png }, t)).status, 200);
assert.equal((await J('/api/admin/apps/demo/icon?t=png', { method: 'POST', body: Buffer.from('hello') }, t)).status, 400);
// মুছা
assert.equal((await J('/api/admin/apps/demo', { method: 'DELETE' }, t)).status, 200);
assert.ok(!fs.existsSync(path.join(process.env.STORE_DATA, 'apk', 'demo-1.0.0.apk')));
// লগআউট
await J('/api/admin/logout', { method: 'POST' }, t); assert.equal((await J('/api/admin/apps', {}, t)).status, 401);
// ব্রুট-ফোর্স সীমা
for (let i = 0; i < 6; i++) await J('/api/admin/login', { method: 'POST', body: '{"key":"w"}' });
assert.equal((await J('/api/admin/login', { method: 'POST', body: '{"key":"correct-horse-key"}' })).status, 429);
console.log('ok'); server.close();
