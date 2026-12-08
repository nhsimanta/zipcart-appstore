// APK থেকে "তথ্য" (facts) বের করে — রায় দেয় না (রায় lib/risk.js-এ)।
import fs from 'node:fs';
import crypto from 'node:crypto';
import { openZip, structuralChecks, readEntry, readHead } from './zip.js';
import { parseAxml, walk } from './axml.js';
import { verifyApk } from './apksig.js';

// dex-এ যেসব ব্যবহার খুঁজি (শুধু সংকেত — একা প্রমাণ নয়)
const NEEDLES = [
  ['dyn-code', 'Ldalvik/system/DexClassLoader;'], ['dyn-code', 'Ldalvik/system/InMemoryDexClassLoader;'], ['dyn-code', 'Ldalvik/system/PathClassLoader;'],
  ['exec', 'Ljava/lang/Runtime;->exec'], ['su', '/system/bin/su'], ['su', '/system/xbin/su'], ['su', 'com.topjohnwu.magisk'],
  ['sms-api', 'Landroid/telephony/SmsManager;'], ['sms-api', 'content://sms'],
  ['accessibility', 'Landroid/accessibilityservice/AccessibilityService;'],
  ['installer', 'Landroid/content/pm/PackageInstaller;'], ['installer', 'application/vnd.android.package-archive'],
  ['overlay', 'TYPE_APPLICATION_OVERLAY'],
  ['webview-js-bridge', 'addJavascriptInterface'], ['webview-file-access', 'setAllowFileAccessFromFileURLs'], ['webview-file-access', 'setAllowUniversalAccessFromFileURLs'],
  ['ssl-bypass', 'onReceivedSslError'], ['trust-all', 'ALLOW_ALL_HOSTNAME_VERIFIER'], ['trust-all', 'setHostnameVerifier'],
  ['device-id', 'Landroid/telephony/TelephonyManager;->getImei'], ['device-id', 'Landroid/telephony/TelephonyManager;->getDeviceId'],
  ['clipboard', 'Landroid/content/ClipboardManager;'],
  ['reflection', 'Ljava/lang/reflect/Method;->invoke'],
].map(([id, s]) => [id, Buffer.from(s, 'latin1')]);

const HOST_IGNORE = /(^|\.)(schemas\.android\.com|w3\.org|xmlpull\.org|apache\.org|ns\.adobe\.com|java\.sun\.com|developer\.android\.com|developers\.google\.com|github\.com|goo\.gl|example\.(com|org)|localhost|xmlsoft\.org|mozilla\.org|slf4j\.org|jboss\.org|kotlinlang\.org|oracle\.com|eclipse\.org|bugs\.openjdk\.java\.net|openjdk\.java\.net|google-analytics\.com|play\.google\.com|support\.google\.com|firebase\.google\.com|firebase\.google\.com|plus\.google\.com|stackoverflow\.com|issuetracker\.google\.com|android\.com|a\.com|b\.com)$/i;

const sha256File = f => new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', c => h.update(c)).on('end', () => ok(h.digest('hex'))).on('error', no); });

function manifestFacts(root) {
  const f = { package: root.attrs.package, versionCode: root.attrs.versionCode, versionName: root.attrs.versionName, minSdk: null, targetSdk: null, permissions: [], customPermissions: [], features: [], app: {}, components: [], queriesAll: false };
  walk(root, (el, par) => {
    const a = el.attrs;
    if (el.tag === 'uses-sdk') { f.minSdk = a.minSdkVersion ?? null; f.targetSdk = a.targetSdkVersion ?? null; }
    else if (el.tag === 'uses-permission' || el.tag === 'uses-permission-sdk-23') { if (a.name) f.permissions.push(String(a.name)); }
    else if (el.tag === 'permission') { if (a.name) f.customPermissions.push({ name: a.name, protectionLevel: a.protectionLevel }); }
    else if (el.tag === 'uses-feature') f.features.push({ name: a.name, required: a.required !== false });
    else if (el.tag === 'application') f.app = { debuggable: a.debuggable === true, allowBackup: a.allowBackup, cleartext: a.usesCleartextTraffic, hasNetCfg: a.networkSecurityConfig !== undefined, name: a.name, label: typeof a.label === 'string' ? a.label : undefined, testOnly: a.testOnly === true, requestLegacyExternalStorage: a.requestLegacyExternalStorage === true };
    else if (['activity', 'activity-alias', 'service', 'receiver', 'provider'].includes(el.tag) && par?.tag === 'application') {
      const filters = el.children.filter(c => c.tag === 'intent-filter');
      const actions = filters.flatMap(c => c.children.filter(x => x.tag === 'action').map(x => x.attrs.name));
      const cats = filters.flatMap(c => c.children.filter(x => x.tag === 'category').map(x => x.attrs.name));
      const launcher = actions.includes('android.intent.action.MAIN') && cats.includes('android.intent.category.LAUNCHER');
      const exported = a.exported !== undefined ? a.exported === true : filters.length > 0;
      f.components.push({ kind: el.tag, name: a.name, exported, permission: a.permission, launcher, actions, browsable: cats.includes('android.intent.category.BROWSABLE'), grantUri: el.children.some(c => c.tag === 'grant-uri-permission') || a.grantUriPermissions === true, authorities: a.authorities });
    } else if (el.tag === 'queries') f.queriesAll = false;
  });
  return f;
}

function netConfigFacts(z) {
  const r = { found: false, cleartextBase: null, userCerts: false, debugOverrides: false, domains: [] };
  let n = 0;
  for (const e of z.entries) {
    if (!/^res\/.+\.xml$/.test(e.name) || e.size > 20000 || ++n > 600) continue;
    let root; try { root = parseAxml(readEntry(z, e, 20000), 3000); } catch { continue; }
    if (root.tag !== 'network-security-config') continue;
    r.found = true;
    walk(root, el => {
      if (el.tag === 'base-config' && el.attrs.cleartextTrafficPermitted !== undefined) r.cleartextBase = el.attrs.cleartextTrafficPermitted === true;
      if (el.tag === 'certificates' && el.attrs.src === 'user') r.userCerts = true;
      if (el.tag === 'debug-overrides') r.debugOverrides = true;
      if (el.tag === 'domain' && typeof el.children === 'object') r.domains.push(el.attrs.res0 || '');
    });
  }
  return r;
}

function dexFacts(z) {
  const flags = {}; const http = new Set(); const https = new Set(); let bytes = 0, count = 0;
  for (const e of z.entries) {
    if (!/^classes\d*\.dex$/.test(e.name)) continue;
    if (bytes + e.size > 160 * 1048576) break;
    let buf; try { buf = readEntry(z, e, 80 * 1048576); } catch { continue; }
    count++; bytes += buf.length;
    for (const [id, nd] of NEEDLES) if (buf.indexOf(nd) >= 0) flags[id] = (flags[id] || 0) + 1;
    const s = buf.toString('latin1'); let m, k = 0;
    const re = /https?:\/\/[A-Za-z0-9._~:\/?#@!$&'()*+,;=%\-\[\]]{4,200}/g;
    while ((m = re.exec(s)) && k++ < 6000) {
      let u; try { u = new URL(m[0]); } catch { continue; }
      if (HOST_IGNORE.test(u.hostname)) continue;
      (u.protocol === 'http:' ? http : https).add(u.protocol === 'http:' ? u.hostname + u.pathname.slice(0, 40) : u.hostname);
    }
  }
  return { count, bytes, flags, https: [...https].slice(0, 60), http: [...http].slice(0, 40) };
}

function embeddedPayloads(z) {
  const out = [];
  for (const e of z.entries) {
    if (e.size < 8 || /^classes\d*\.dex$/.test(e.name) || e.name.endsWith('/')) continue;
    const isLib = /^lib\/[^/]+\/[^/]+\.so$/.test(e.name);
    const head = readHead(z, e, 8);
    if (head.length < 4) continue;
    if (!isLib && head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46) out.push({ kind: 'elf', name: e.name });
    else if (head.toString('latin1', 0, 3) === 'dex' && head[3] === 0x0a) out.push({ kind: 'dex', name: e.name });
    else if (head.toString('latin1', 0, 2) === '#!') out.push({ kind: 'script', name: e.name });
    else if (head.readUInt32LE(0) === 0x04034b50 && /^(assets|res\/raw)\//.test(e.name) && /\.(apk|jar|zip|dex|bin|dat)$/i.test(e.name)) out.push({ kind: 'nested-zip', name: e.name });
  }
  return out.slice(0, 40);
}

function capacitorFacts(z) {
  const e = z.entries.find(x => x.name === 'assets/capacitor.config.json' || x.name === 'assets/zipapp.json');
  if (!e) return null;
  try { return { file: e.name, config: JSON.parse(readEntry(z, e, 100000).toString('utf8')) }; } catch { return { file: e.name, config: null }; }
}

export async function scanApk(file) {
  const t0 = Date.now();
  const facts = { file: undefined, size: fs.statSync(file).size, sha256: await sha256File(file), scannedAt: new Date().toISOString(), engine: 'zipstore-scan/1', errors: [] };
  let z;
  try { z = openZip(file); } catch (e) { facts.errors.push('ZIP: ' + e.message); facts.fatal = true; return facts; }
  try {
    const st = structuralChecks(z);
    facts.zip = { entries: z.entries.length, uncompressed: st.uncompressedTotal, anomalies: [...z.anomalies, ...st.findings] };
    const names = z.entries.map(e => e.name);
    const mf = z.entries.find(e => e.name === 'AndroidManifest.xml');
    if (!mf) { facts.errors.push('AndroidManifest.xml নেই'); facts.fatal = true; return facts; }
    try { facts.manifest = manifestFacts(parseAxml(readEntry(z, mf, 8 * 1048576))); } catch (e) { facts.errors.push('ম্যানিফেস্ট পড়া যায়নি: ' + e.message); facts.fatal = true; return facts; }
    facts.signing = verifyApk(z, names);
    facts.netConfig = netConfigFacts(z);
    facts.dex = dexFacts(z);
    facts.embedded = embeddedPayloads(z);
    facts.nativeAbis = [...new Set(names.map(n => (n.match(/^lib\/([^/]+)\//) || [])[1]).filter(Boolean))];
    facts.wrapper = capacitorFacts(z);
    facts.ms = Date.now() - t0;
    return facts;
  } finally { z.close(); }
}
