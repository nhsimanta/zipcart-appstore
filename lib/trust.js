// স্টোরের আস্থা-স্তর: স্ক্যান-রিপোর্ট, মানুষের অনুমোদন, সাইনার-পিন, প্রত্যাহার, কালো তালিকা,
// স্বাক্ষরিত রিলিজ (Ed25519), ইনস্টল-করা অ্যাপ যাচাই, ব্যবহারকারীর অভিযোগ।
// সব ডেটা ফাইল-ভিত্তিক (data/), প্রতিটি লেখা atomic।
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { analyzeApk } from './analyze.js';
import { publicLabel } from './risk.js';

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const atomicWrite = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = f + '.' + crypto.randomBytes(4).toString('hex') + '.tmp'; fs.writeFileSync(t, s); fs.renameSync(t, f); };
const canon = o => Array.isArray(o) ? '[' + o.map(canon).join(',') + ']' : o && typeof o === 'object' ? '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}' : JSON.stringify(o);
export const ABUSE_REASONS = { malware: 'ক্ষতিকর/ভাইরাস সন্দেহ', fake: 'নকল বা প্রতারণা', privacy: 'গোপনীয়তা লঙ্ঘন', content: 'আপত্তিকর বিষয়', broken: 'কাজ করে না', other: 'অন্য' };

export function createTrust({ dataDir, pubDir, env = process.env }) {
  const D = (...p) => path.join(dataDir(), ...p);
  const prefixes = (env.STORE_PACKAGE_PREFIXES || 'app.zipcart.,app.mihrab.,org.tajweedsathi.').split(',').map(s => s.trim()).filter(Boolean);

  // ---- স্বাক্ষর-কী ----
  let key = null;
  function signingKey() {
    if (key) return key;
    let pem = env.STORE_SIGNING_KEY ? env.STORE_SIGNING_KEY.replace(/\\n/g, '\n') : null;
    const f = D('store-key.pem');
    if (!pem && fs.existsSync(f)) pem = fs.readFileSync(f, 'utf8');
    if (!pem) { pem = crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, pem, { mode: 0o600 }); }
    const priv = crypto.createPrivateKey(pem); const pub = crypto.createPublicKey(priv);
    const spki = pub.export({ type: 'spki', format: 'der' });
    key = { priv, pub, spkiB64: spki.toString('base64'), fingerprint: crypto.createHash('sha256').update(spki).digest('hex') };
    return key;
  }
  const sign = obj => { const k = signingKey(); return { ...obj, signature: crypto.sign(null, Buffer.from(canon(obj)), k.priv).toString('base64'), keyFingerprint: k.fingerprint }; };
  const verifySigned = (signed, spkiB64) => { const { signature, keyFingerprint, ...rest } = signed; return crypto.verify(null, Buffer.from(canon(rest)), crypto.createPublicKey({ key: Buffer.from(spkiB64, 'base64'), format: 'der', type: 'spki' }), Buffer.from(signature, 'base64')); };
  const publicKeyInfo = () => { const k = signingKey(); return { alg: 'Ed25519', spki: k.spkiB64, fingerprint: k.fingerprint }; };

  // ---- ডেটা ----
  // রিপোর্ট ও অনুমোদন (অ্যাপ-আইডি + ফাইলের SHA-256) জোড়ায় বাঁধা: এক অ্যাপের অনুমোদন একই ফাইলে অন্য অ্যাপে খাটে না
  const reportFile = (id, sha) => D('reports', id.replace(/[^a-z0-9-]/g, '') + '__' + sha.replace(/[^a-f0-9]/g, '') + '.json');
  const getReport = (id, sha) => (sha ? readJson(reportFile(id, sha), null) : null);
  const saveReport = r => atomicWrite(reportFile(r.appId, r.facts.sha256), JSON.stringify(r));
  const approvals = () => readJson(D('approvals.json'), {});
  const pins = () => readJson(D('pins.json'), {});
  const revoked = () => readJson(D('revoked.json'), {});
  const blocklist = () => readJson(D('blocklist.json'), { sha256: [], signers: [] });
  const getApproval = (id, sha) => approvals()[id + ':' + sha] || null;

  // ---- নীতি ----
  function policyFor(app, extra = {}) {
    const pin = pins()[app.id];
    return {
      declared: { package: app.package || undefined, permissions: app.declaredPermissions || [], restrictedJustification: app.restrictedJustification || '', hosts: app.declaredHosts || [] },
      allowedPackagePrefixes: prefixes, pinnedSigners: pin?.signers || [], prevVersionCode: extra.ignoreVersion ? undefined : pin?.versionCode,
      blocklist: blocklist(), strictHosts: false,
    };
  }

  // আপলোড-করা ফাইল (ডেটা-ফোল্ডার) আগে: রিপোর public/ থেকে একই নামের পুরনো ফাইল তাকে ঢেকে ফেলতে পারবে না
  const apkFile = rel => (rel ? [D(rel), path.join(pubDir, rel)].find(f => fs.existsSync(f)) : null);

  // ---- বিশ্লেষণ ----
  async function analyze(app, file, extra) { const rep = await analyzeApk(file, policyFor(app, extra)); rep.appId = app.id; rep.at = new Date().toISOString(); return rep; }
  async function ensureReport(app) {
    const a = app.platforms.android; if (!a.apk || !a.sha256) return null;
    const have = getReport(app.id, a.sha256); if (have) return have;
    const file = apkFile(a.apk); if (!file) return null;
    const rep = await analyze(app, file, { ignoreVersion: true }); if (rep.facts.sha256 === a.sha256) saveReport(rep); return rep;
  }

  // ---- অবস্থা ----
  // state: none | scanning | blocked | review | approved | safe | revoked
  function trustOf(app) {
    const a = app.platforms.android;
    if (!a.apk) return { state: 'none', downloadable: false };
    const rv = revoked()[a.sha256]; if (rv) return { state: 'revoked', downloadable: false, reason: rv.reason, report: getReport(app.id, a.sha256) };
    const rep = getReport(app.id, a.sha256); if (!rep) return { state: 'scanning', downloadable: false };
    if (rep.verdict === 'blocked') return { state: 'blocked', downloadable: false, report: rep };
    const ap = getApproval(app.id, a.sha256);
    if (rep.verdict === 'safe') return { state: 'safe', downloadable: true, report: rep, approval: ap };
    if (ap) return { state: 'approved', downloadable: true, report: rep, approval: ap };
    return { state: 'review', downloadable: false, report: rep };
  }
  const publicTrust = app => { const t = trustOf(app); return { state: t.state, downloadable: t.downloadable, reason: t.reason, label: t.report ? publicLabel(t.report, t.approval) : null }; };

  // নিরাপদ বা অনুমোদিত হলে সাইনার ও সংস্করণ পিন করা (ট্রাস্ট-অন-ফার্স্ট-ইউজ)
  function pinIfTrusted(app) {
    const t = trustOf(app); if (!t.downloadable || !t.report) return false;
    const p = pins(); const s = t.report.facts.signing?.signers?.map(x => x.sha256) || []; if (!s.length) return false;
    const old = p[app.id];
    if (old && JSON.stringify(old.signers) === JSON.stringify(s) && old.versionCode >= Number(t.report.facts.versionCode)) return false;
    p[app.id] = { signers: s, versionCode: Number(t.report.facts.versionCode) || 0, package: t.report.facts.package, at: new Date().toISOString() };
    atomicWrite(D('pins.json'), JSON.stringify(p, null, 1)); return true;
  }
  const resetPin = id => { const p = pins(); delete p[id]; atomicWrite(D('pins.json'), JSON.stringify(p, null, 1)); };
  const getPin = id => pins()[id] || null;

  function approve(app, who, note) {
    const sha = app.platforms.android.sha256; const rep = getReport(app.id, sha);
    if (!rep) throw Object.assign(new Error('আগে স্ক্যান শেষ হতে হবে'), { code: 409 });
    if (rep.verdict === 'blocked') throw Object.assign(new Error('ব্লক-করা ফাইল অনুমোদন করা যায় না'), { code: 409 });
    if (String(note || '').trim().length < 10) throw Object.assign(new Error('অনুমোদনের কারণ ১০+ অক্ষরে লিখুন'), { code: 400 });
    const a = approvals(); a[app.id + ':' + sha] = { at: new Date().toISOString(), by: who, note: String(note).trim().slice(0, 400), appId: app.id, score: rep.score, findings: rep.findings.filter(f => f.sev === 'high').map(f => f.id) };
    atomicWrite(D('approvals.json'), JSON.stringify(a, null, 1)); pinIfTrusted(app); return a[app.id + ':' + sha];
  }
  function revoke(app, reason) {
    const sha = app.platforms.android.sha256; if (!sha) throw Object.assign(new Error('APK নেই'), { code: 409 });
    if (String(reason || '').trim().length < 5) throw Object.assign(new Error('কারণ লিখুন'), { code: 400 });
    const r = revoked(); r[sha] = { at: new Date().toISOString(), reason: String(reason).trim().slice(0, 300), appId: app.id }; atomicWrite(D('revoked.json'), JSON.stringify(r, null, 1));
  }
  function unrevoke(app) { const r = revoked(); delete r[app.platforms.android.sha256]; atomicWrite(D('revoked.json'), JSON.stringify(r, null, 1)); }
  const revokedList = () => Object.entries(revoked()).map(([sha256, v]) => ({ sha256, ...v }));
  function addBlock(kind, value) { const b = blocklist(); b[kind] ||= []; if (!b[kind].includes(value)) b[kind].push(value); atomicWrite(D('blocklist.json'), JSON.stringify(b, null, 1)); }

  // ---- স্বাক্ষরিত রিলিজ-তথ্য ----
  function releaseOf(app, origin = '') {
    const t = trustOf(app); const a = app.platforms.android; if (!t.downloadable) return null;
    const f = t.report.facts;
    return sign({ id: app.id, name: app.name, package: f.package, versionName: f.versionName, versionCode: Number(f.versionCode) || 0, sha256: a.sha256, size: f.size, signerSha256: f.signing?.signers?.[0]?.sha256 || '', url: origin + '/' + a.apk, verdict: t.report.verdict, approved: t.state === 'approved', scannedAt: f.scannedAt, issuedAt: new Date().toISOString() });
  }

  // ---- ইনস্টল-করা অ্যাপ যাচাই (Play Protect-এর মতো) ----
  function checkInstalled(list, apps) {
    return list.slice(0, 60).map(x => {
      const pkg = String(x?.package || '').slice(0, 150), vc = Number(x?.versionCode) || 0, sg = String(x?.signer || '').toLowerCase().replace(/[^a-f0-9]/g, '');
      const app = apps.find(a => (a.package || trustOf(a).report?.facts.package) === pkg);
      if (!app) return { package: pkg, status: 'unknown', note: 'এই স্টোরের অ্যাপ নয়' };
      const t = trustOf(app); const pin = pins()[app.id]; const latest = t.report ? Number(t.report.facts.versionCode) || 0 : 0;
      const rv = revoked();
      if (x.sha256 && rv[String(x.sha256).toLowerCase()]) return { package: pkg, status: 'revoked', note: 'এই সংস্করণ প্রত্যাহার করা হয়েছে — মুছে ফেলুন', reason: rv[String(x.sha256).toLowerCase()].reason };
      if (sg && pin && !pin.signers.includes(sg)) return { package: pkg, status: 'signer-mismatch', note: 'সাইনার মেলেনি — নকল অ্যাপ হতে পারে, এখনই মুছুন' };
      if (t.state === 'revoked' && latest && vc >= latest) return { package: pkg, status: 'revoked', note: 'প্রত্যাহার করা হয়েছে', reason: t.reason };
      if (app.minVersionCode && vc < app.minVersionCode) return { package: pkg, status: 'update-required', note: 'জরুরি হালনাগাদ দরকার', latest };
      if (latest && vc < latest && t.downloadable) return { package: pkg, status: 'update', note: 'নতুন সংস্করণ আছে', latest, id: app.id };
      return { package: pkg, status: 'ok', note: 'ঠিক আছে' };
    });
  }

  // ---- ব্যবহারকারীর অভিযোগ ----
  const abuse = () => readJson(D('abuse.json'), []);
  function addAbuse(appId, reason, note, who) {
    const l = abuse(); if (l.filter(x => x.appId === appId && x.who === who && Date.now() - Date.parse(x.at) < 864e5).length) return false;
    l.push({ at: new Date().toISOString(), appId, reason: ABUSE_REASONS[reason] ? reason : 'other', note: String(note || '').slice(0, 300), who }); atomicWrite(D('abuse.json'), JSON.stringify(l.slice(-1000))); return true;
  }
  const abuseCount = appId => { const s = new Set(abuse().filter(x => x.appId === appId && Date.now() - Date.parse(x.at) < 7 * 864e5).map(x => x.who)); return s.size; };

  return { analyze, ensureReport, trustOf, publicTrust, pinIfTrusted, resetPin, getPin, approve, revoke, unrevoke, revokedList, addBlock, releaseOf, checkInstalled, getReport, saveReport, getApproval, publicKeyInfo, verifySigned, sign, addAbuse, abuse, abuseCount, apkFile, policyFor, prefixes };
}
