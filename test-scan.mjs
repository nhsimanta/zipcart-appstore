// স্ক্যানার ও ঝুঁকি-ইঞ্জিনের টেস্ট (আসল APK + তৈরি-করা দূষিত নমুনা)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'; import assert from 'node:assert/strict';
import { analyzeApk } from './lib/analyze.js';
import { assess } from './lib/risk.js';
import { scanApk } from './lib/scan.js';

const REAL = 'public/apk/tajweed-sathi-0.1.0.apk';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
const ids = r => r.findings.map(f => f.id);

// ১) আসল APK: সিগনেচার যাচাই হয়, ডিবাগ কী ধরা পড়ে → পর্যালোচনা
let r = await analyzeApk(REAL, { declared: { package: 'org.tajweedsathi.tajweed_sathi', permissions: ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.RECORD_AUDIO'] } });
assert.equal(r.facts.signing.verified, true);
assert.ok(ids(r).includes('debug-signed')); assert.equal(r.verdict, 'review');
assert.ok(!ids(r).includes('undeclared-perm'));
assert.ok(r.permissions.some(p => p.name.endsWith('RECORD_AUDIO') && p.declared === true));
// ঘোষণা না থাকলে/ভুল প্যাকেজ → ব্লক
r = await analyzeApk(REAL, { declared: { package: 'app.other.name' } }); assert.equal(r.verdict, 'blocked'); assert.ok(ids(r).includes('package-mismatch'));
// সাইনার-পিন: ভুল পিন → ব্লক; সঠিক পিন → ঠিক
const fp = r.facts.signing.signers[0].sha256;
r = await analyzeApk(REAL, { pinnedSigners: ['00'.repeat(32)] }); assert.ok(ids(r).includes('signer-changed')); assert.equal(r.verdict, 'blocked');
r = await analyzeApk(REAL, { pinnedSigners: [fp] }); assert.ok(!ids(r).includes('signer-changed'));
// ডাউনগ্রেড, কালো তালিকা
r = await analyzeApk(REAL, { prevVersionCode: 5 }); assert.ok(ids(r).includes('downgrade'));
r = await analyzeApk(REAL, { blocklist: { sha256: [r.facts.sha256] } }); assert.equal(r.verdict, 'blocked');
r = await analyzeApk(REAL, { blocklist: { signers: [fp] } }); assert.ok(ids(r).includes('signer-blocklisted'));
// ঘোষণার বাইরের অনুমতি
r = await analyzeApk(REAL, { declared: { permissions: ['android.permission.INTERNET'] } }); assert.ok(ids(r).includes('undeclared-perm'));

// ২) টেম্পারিং: সাইনের পর একটি বাইট বদলালে সিগনেচার-ডাইজেস্ট মেলে না → ব্লক
const real = fs.readFileSync(REAL); const bad = Buffer.from(real);
const mid = 20 * 1048576; bad[mid] ^= 0xff; // সম্ভবত ভেতরের সংকুচিত ডেটা — ডাইজেস্ট বদলায়
const tp = path.join(tmp, 'tampered.apk'); fs.writeFileSync(tp, bad);
r = await analyzeApk(tp, {}); assert.equal(r.verdict, 'blocked'); assert.ok(ids(r).some(i => i === 'sig-invalid'), 'tamper should break signature: ' + ids(r)); assert.equal(r.facts.signing.verified, false);

// ৩) ভাঙা ফাইল / ZIP নয় → ব্লক (ক্র্যাশ নয়)
const junk = path.join(tmp, 'junk.apk'); fs.writeFileSync(junk, Buffer.alloc(5000, 7));
r = await analyzeApk(junk, {}); assert.equal(r.verdict, 'blocked'); assert.ok(ids(r).includes('scan-failed'));
const half = path.join(tmp, 'half.apk'); fs.writeFileSync(half, real.subarray(0, 3000000));
r = await analyzeApk(half, {}); assert.equal(r.verdict, 'blocked');

// ৪) তৈরি-করা ZIP: zip-slip, ডুপ্লিকেট নাম, বোমা
function mkZip(entries) { // entries: [{name, data, method}]
  const parts = []; const cd = []; let off = 0;
  for (const e of entries) {
    const nm = Buffer.from(e.name); const raw = e.data; const comp = e.stored ? raw : zlib.deflateRawSync(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(e.stored ? 0 : 8, 8); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    parts.push(lh, nm, comp);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(e.stored ? 0 : 8, 10); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    cd.push(ch, nm); off += 30 + nm.length + comp.length;
  }
  const cdb = Buffer.concat(cd); const eo = Buffer.alloc(22); eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(entries.length, 8); eo.writeUInt16LE(entries.length, 10); eo.writeUInt32LE(cdb.length, 12); eo.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cdb, eo]);
}
const noManifest = path.join(tmp, 'nomanifest.apk'); fs.writeFileSync(noManifest, mkZip([{ name: '../evil.txt', data: Buffer.from('x') }, { name: 'a', data: Buffer.from('1') }, { name: 'a', data: Buffer.from('2') }]));
const z = await scanApk(noManifest); assert.equal(z.fatal, true); // মেনিফেস্ট নেই
assert.ok(z.zip.anomalies.some(a => a.id === 'zip-slip') && z.zip.anomalies.some(a => a.id === 'dup-name'));
const bomb = path.join(tmp, 'bomb.apk'); fs.writeFileSync(bomb, mkZip([{ name: 'big.bin', data: Buffer.alloc(30 * 1048576, 0) }]));
const zb = await scanApk(bomb); assert.ok(zb.zip.anomalies.some(a => a.id === 'bomb'));
assert.equal(assess({ ...zb, fatal: false, manifest: { package: 'x', permissions: [], components: [], app: {}, features: [] }, signing: { signers: [], verified: false, errors: ['x'], schemes: {} }, dex: { flags: {}, http: [], https: [] }, netConfig: {}, embedded: [], nativeAbis: [] }, {}).verdict, 'blocked');

// ৫) নীতি-ইঞ্জিন: ঝুঁকিপূর্ণ অনুমতি-মিশ্রণ (কৃত্রিম facts)
const base = () => ({ sha256: 'a', size: 1, scannedAt: 'x', engine: 'e', zip: { anomalies: [], uncompressed: 10 }, signing: { schemes: { v2: true }, verified: true, errors: [], signers: [{ sha256: 'f', debug: false, keyType: 'rsa', keyBits: 2048, validTo: '2060-01-01' }] }, manifest: { package: 'app.zipcart.t', versionCode: 1, minSdk: 24, targetSdk: 35, permissions: ['android.permission.INTERNET'], components: [], app: { allowBackup: false } }, netConfig: {}, dex: { flags: {}, http: [], https: [] }, embedded: [], nativeAbis: ['arm64-v8a'] });
let c = assess(base(), { allowedPackagePrefixes: ['app.zipcart.'] }); assert.equal(c.verdict, 'safe'); assert.equal(c.grade, 'A'); assert.equal(c.score, 0);
let b = base(); b.manifest.permissions.push('android.permission.READ_SMS', 'android.permission.BIND_ACCESSIBILITY_SERVICE');
c = assess(b, {}); assert.equal(c.verdict, 'review'); assert.ok(ids(c).includes('restricted-unjustified'));
c = assess(b, { declared: { permissions: ['android.permission.INTERNET', 'android.permission.READ_SMS', 'android.permission.BIND_ACCESSIBILITY_SERVICE'], restrictedJustification: 'SMS থেকে পেমেন্ট নিশ্চিতকরণ' } }); assert.equal(c.verdict, 'review'); // সীমিত অনুমতি সবসময় মানুষের অনুমোদন চায়
b = base(); b.manifest.app.debuggable = true; assert.equal(assess(b, {}).verdict, 'blocked');
b = base(); b.dex.flags = { 'dyn-code': 1 }; assert.equal(assess(b, {}).verdict, 'review');
b = base(); b.embedded = [{ kind: 'nested-zip', name: 'assets/x.apk' }]; assert.equal(assess(b, {}).verdict, 'review');
b = base(); b.manifest.app.cleartext = true; b.dex.http = ['http://e.com']; assert.ok(assess(b, {}).score >= 20);
b = base(); b.wrapper = { config: { server: { url: 'http://x.com' } } }; assert.equal(assess(b, {}).verdict, 'blocked');
b = base(); b.manifest.components = [{ kind: 'provider', name: 'p', exported: true }, { kind: 'service', name: 's', exported: true }]; c = assess(b, {}); assert.ok(ids(c).includes('exported-provider') && c.verdict === 'review');
b = base(); b.signing.verified = null; assert.ok(ids(assess(b, {})).includes('sig-v1-only'));

console.log('scan ok'); fs.rmSync(tmp, { recursive: true, force: true });
