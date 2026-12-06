// ZipCart অ্যাপ স্টোর — শূন্য-নির্ভরতার Node সার্ভার (Node >= 18)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(root, 'public');
const env = k => process.env[k];
const DATA = () => env('STORE_DATA') || path.join(root, 'data');
const D = (...p) => path.join(DATA(), ...p);
const MAX_APK = (Number(env('MAX_APK_MB')) || 300) * 1048576;
const MAX_ICON = 512 * 1024;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.apk': 'application/vnd.android.package-archive', '.webmanifest': 'application/manifest+json' };
const STATUSES = ['live', 'soon', 'hidden'];

// ---------- ক্যাটালগ (data/catalog.json; প্রথমবার catalog.json থেকে বীজ) ----------
const atomicWrite = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = f + '.' + crypto.randomBytes(4).toString('hex') + '.tmp'; fs.writeFileSync(t, s); fs.renameSync(t, f); };
const loadCatalog = () => {
  const f = D('catalog.json');
  if (!fs.existsSync(f)) atomicWrite(f, fs.readFileSync(path.join(root, 'catalog.json'), 'utf8'));
  const c = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const a of c.apps) { const e = env('STORE_WEB_' + a.id.toUpperCase().replace(/-/g, '_')); if (e && !a.platforms.web.url) a.platforms.web.url = e; }
  return c;
};
const saveCatalog = c => atomicWrite(D('catalog.json'), JSON.stringify(c, null, 2));
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const bump = (id, kind) => { const f = D('stats.json'); const s = readJson(f, {}); s[id] ||= { web: 0, android: 0, ios: 0 }; s[id][kind]++; atomicWrite(f, JSON.stringify(s)); };
const audit = (who, what) => { const f = D('audit.json'); const l = readJson(f, []); l.push({ at: new Date().toISOString(), who, what }); atomicWrite(f, JSON.stringify(l.slice(-500))); };

// ---------- যাচাই ----------
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const safeUrl = u => { u = str(u, 500); if (!u) return ''; try { const x = new URL(u); return ['https:', 'http:'].includes(x.protocol) ? x.href : null; } catch { return null; } };
const lines = (v, n, max) => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map(x => str(x, max)).filter(Boolean).slice(0, n);
export function validateApp(inp, old) {
  const err = [];
  const id = str(inp.id, 40);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) err.push('আইডি: ছোট ইংরেজি অক্ষর, সংখ্যা ও হাইফেন');
  const name = str(inp.name, 60); if (!name) err.push('নাম লাগবে');
  const status = STATUSES.includes(inp.status) ? inp.status : 'soon';
  const web = safeUrl(inp.web), ios = safeUrl(inp.ios);
  if (web === null) err.push('ওয়েব লিংক সঠিক নয় (http/https)');
  if (ios === null) err.push('iOS লিংক সঠিক নয় (http/https)');
  const version = str(inp.version, 20) || '1.0.0';
  if (!/^[0-9A-Za-z._-]+$/.test(version)) err.push('সংস্করণে অচলিত অক্ষর');
  if (err.length) return { err };
  const a = old ? structuredClone(old) : { icon: '', color: '#0b5d3b', developer: 'ZipCart', roles: [], platforms: { web: { url: '' }, android: { apk: '', sha256: '', size: '', minVersion: 'Android 7' }, ios: { url: '' } }, changelog: [] };
  Object.assign(a, { id, name, tagline: str(inp.tagline, 120), description: str(inp.description, 3000), category: str(inp.category, 40), developer: str(inp.developer, 60) || 'ZipCart', version, status, updated: new Date().toISOString().slice(0, 10), features: lines(inp.features, 12, 120), permissions: lines(inp.permissions, 12, 60), roles: lines(inp.roles, 8, 40) });
  if (/^#[0-9a-fA-F]{6}$/.test(inp.color || '')) a.color = inp.color;
  a.platforms.web.url = web; a.platforms.ios.url = ios;
  a.platforms.android.minVersion = str(inp.minAndroid, 30) || a.platforms.android.minVersion;
  const note = str(inp.changeNote, 400);
  if (note && !a.changelog.some(c => c.version === version)) a.changelog.unshift({ version, date: a.updated, notes: note });
  else if (note) a.changelog.find(c => c.version === version).notes = note;
  a.changelog = a.changelog.slice(0, 30);
  return { app: a };
}

// ---------- অ্যাডমিন সেশন ----------
const sessions = new Map(); const fails = new Map();
const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const keyOk = k => { const real = env('ADMIN_KEY'); return !!real && real.length >= 8 && crypto.timingSafeEqual(sha(k), sha(real)); };
const ipOf = req => (env('TRUST_PROXY') ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '') || req.socket.remoteAddress || '?';
const bearer = req => (req.headers.authorization || '').replace(/^Bearer /, '');
const isAdmin = req => { const s = sessions.get(bearer(req)); if (!s) return false; if (s.exp < Date.now()) { sessions.delete(bearer(req)); return false; } return true; };

const HDR = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'self'; img-src 'self' data:; connect-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'" };
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { ...HDR, 'content-type': type, 'cache-control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const readBody = (req, max) => new Promise((ok, no) => { const ch = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { no(Object.assign(new Error('big'), { code: 413 })); req.destroy(); } else ch.push(c); }); req.on('end', () => ok(Buffer.concat(ch))); req.on('error', no); });
const json = async (req, max = 100000) => { try { return JSON.parse((await readBody(req, max)).toString('utf8') || '{}'); } catch (e) { if (e.code === 413) throw e; return null; } };

async function saveApk(req, app, version) {
  fs.mkdirSync(D('apk'), { recursive: true });
  const name = `${app.id}-${version}.apk`, tmp = D('apk', name + '.part'), h = crypto.createHash('sha256');
  let n = 0, head = Buffer.alloc(0);
  await new Promise((ok, no) => {
    const out = fs.createWriteStream(tmp);
    req.on('data', c => { n += c.length; if (head.length < 4) head = Buffer.concat([head, c]).subarray(0, 4); if (n > MAX_APK) { req.destroy(); out.destroy(); no(Object.assign(new Error('big'), { code: 413 })); } else { h.update(c); out.write(c); } });
    req.on('end', () => out.end(ok)); req.on('error', no);
  }).catch(e => { fs.rmSync(tmp, { force: true }); throw e; });
  if (n < 1024 || head.toString('latin1') !== 'PK\x03\x04') { fs.rmSync(tmp, { force: true }); throw Object.assign(new Error('bad'), { code: 400 }); }
  fs.renameSync(tmp, D('apk', name));
  return { apk: 'apk/' + name, sha256: h.digest('hex'), size: (n / 1048576).toFixed(1) + ' MB' };
}

const publicApp = a => ({ ...a });
export const server = http.createServer(async (req, res) => {
  try { await handle(req, res); } catch (e) { send(res, e.code === 413 ? 413 : 500, { error: e.code === 413 ? 'ফাইল বড় বেশি' : 'সার্ভারে সমস্যা' }); }
});
async function handle(req, res) {
  const u = new URL(req.url, 'http://x'); const p = u.pathname; const M = req.method;
  if (M === 'GET' && p === '/api/apps') {
    const s = readJson(D('stats.json'), {}); const c = loadCatalog();
    c.apps = c.apps.filter(a => a.status !== 'hidden').map(a => ({ ...publicApp(a), downloads: Object.values(s[a.id] || {}).reduce((x, y) => x + y, 0) }));
    return send(res, 200, c);
  }
  let m = p.match(/^\/api\/apps\/([a-z0-9-]+)\/get$/);
  if (M === 'POST' && m) {
    const kind = u.searchParams.get('k'); const a = loadCatalog().apps.find(x => x.id === m[1] && x.status !== 'hidden');
    if (!a || !['web', 'android', 'ios'].includes(kind)) return send(res, 404, { error: 'পাওয়া যায়নি' });
    bump(a.id, kind); return send(res, 200, { ok: true });
  }
  // ---- অ্যাডমিন ----
  if (p.startsWith('/api/admin/')) {
    if (M === 'POST' && p === '/api/admin/login') {
      const ip = ipOf(req), f = fails.get(ip) || { n: 0, t: Date.now() };
      if (Date.now() - f.t > 900000) { f.n = 0; f.t = Date.now(); }
      if (f.n >= 5) return send(res, 429, { error: 'অনেকবার ভুল; ১৫ মিনিট পরে চেষ্টা করুন' });
      const b = await json(req, 2000);
      if (!b || !keyOk(b.key)) { f.n++; fails.set(ip, f); return send(res, 401, { error: 'ভুল অ্যাডমিন কী (বা অ্যাডমিন চালু নেই)' }); }
      fails.delete(ip); const t = crypto.randomBytes(24).toString('hex'); sessions.set(t, { exp: Date.now() + 12 * 3600e3 });
      audit('admin', 'লগইন'); return send(res, 200, { token: t });
    }
    if (!isAdmin(req)) return send(res, 401, { error: 'লগইন করুন' });
    if (M === 'POST' && p === '/api/admin/logout') { sessions.delete(bearer(req)); return send(res, 200, { ok: true }); }
    if (M === 'GET' && p === '/api/admin/apps') { const c = loadCatalog(), s = readJson(D('stats.json'), {}); return send(res, 200, { categories: c.categories, apps: c.apps.map(a => ({ ...a, stats: s[a.id] || { web: 0, android: 0, ios: 0 } })), audit: readJson(D('audit.json'), []).slice(-30).reverse() }); }
    if (M === 'POST' && p === '/api/admin/apps') {
      const b = await json(req); if (!b) return send(res, 400, { error: 'ভুল অনুরোধ' });
      const c = loadCatalog(); const old = c.apps.find(a => a.id === b.id);
      if (b.isNew && old) return send(res, 409, { error: 'এই আইডি আগে থেকেই আছে' });
      if (!b.isNew && !old) return send(res, 404, { error: 'অ্যাপ পাওয়া যায়নি' });
      const r = validateApp(b, old); if (r.err) return send(res, 400, { error: r.err.join('; ') });
      if (r.app.category && !c.categories.includes(r.app.category)) c.categories.push(r.app.category);
      if (old) c.apps[c.apps.indexOf(old)] = r.app; else c.apps.push(r.app);
      saveCatalog(c); audit('admin', (old ? 'সম্পাদনা: ' : 'নতুন: ') + r.app.id); return send(res, 200, { app: r.app });
    }
    m = p.match(/^\/api\/admin\/apps\/([a-z0-9-]+)(?:\/(apk|icon))?$/);
    if (m) {
      const c = loadCatalog(); const a = c.apps.find(x => x.id === m[1]); if (!a) return send(res, 404, { error: 'অ্যাপ পাওয়া যায়নি' });
      if (M === 'DELETE' && !m[2]) {
        c.apps = c.apps.filter(x => x !== a); saveCatalog(c);
        for (const f of fs.existsSync(D('apk')) ? fs.readdirSync(D('apk')) : []) if (f.startsWith(a.id + '-')) fs.rmSync(D('apk', f), { force: true });
        audit('admin', 'মুছেছে: ' + a.id); return send(res, 200, { ok: true });
      }
      if (M === 'POST' && m[2] === 'apk') {
        const ver = str(u.searchParams.get('version') || a.version, 20);
        if (!/^[0-9A-Za-z._-]+$/.test(ver)) return send(res, 400, { error: 'সংস্করণ সঠিক নয়' });
        let r; try { r = await saveApk(req, a, ver); } catch (e) { return send(res, e.code === 413 ? 413 : 400, { error: e.code === 413 ? 'APK সীমার চেয়ে বড়' : 'এটা সঠিক APK ফাইল নয়' }); }
        const old = a.platforms.android.apk; Object.assign(a.platforms.android, r); a.version = ver; a.updated = new Date().toISOString().slice(0, 10);
        if (old && old !== r.apk) fs.rmSync(D(old), { force: true });
        saveCatalog(c); audit('admin', `APK আপলোড: ${a.id} ${ver} ${r.sha256.slice(0, 12)}`); return send(res, 200, { app: a });
      }
      if (M === 'DELETE' && m[2] === 'apk') { if (a.platforms.android.apk) fs.rmSync(D(a.platforms.android.apk), { force: true }); Object.assign(a.platforms.android, { apk: '', sha256: '', size: '' }); saveCatalog(c); audit('admin', 'APK মুছেছে: ' + a.id); return send(res, 200, { app: a }); }
      if (M === 'POST' && m[2] === 'icon') {
        const buf = await readBody(req, MAX_ICON), type = u.searchParams.get('t');
        const ok = (type === 'png' && buf.subarray(1, 4).toString() === 'PNG') || (type === 'webp' && buf.subarray(0, 4).toString() === 'RIFF');
        if (!ok) return send(res, 400, { error: 'শুধু PNG বা WebP আইকন (৫১২ KB পর্যন্ত)' });
        fs.mkdirSync(D('icons'), { recursive: true }); const name = `${a.id}-${Date.now()}.${type}`; fs.writeFileSync(D('icons', name), buf);
        if (a.icon.startsWith('icons/') && fs.existsSync(D(a.icon))) fs.rmSync(D(a.icon), { force: true });
        a.icon = 'icons/' + name; saveCatalog(c); audit('admin', 'আইকন: ' + a.id); return send(res, 200, { app: a });
      }
    }
    return send(res, 404, { error: 'পাওয়া যায়নি' });
  }
  if (M !== 'GET' && M !== 'HEAD') return send(res, 405, { error: 'অনুমোদিত নয়' });
  // ---- ফাইল ----
  let f = path.normalize(path.join(PUB, p === '/' ? 'index.html' : p));
  const ok = x => x.startsWith(PUB + path.sep) && fs.existsSync(x) && fs.statSync(x).isFile();
  if (!ok(f) && /^\/(apk|icons)\/[\w.-]+$/.test(p)) {
    f = path.join(D(), p);
    if (p.startsWith('/apk/')) { const pub = loadCatalog().apps.some(a => a.status === 'live' && a.platforms.android.apk === p.slice(1)); if (!pub) return send(res, 404, 'পাওয়া যায়নি', 'text/plain; charset=utf-8'); }
    if (!fs.existsSync(f)) return send(res, 404, 'পাওয়া যায়নি', 'text/plain; charset=utf-8');
  } else if (!ok(f)) return send(res, 404, 'পাওয়া যায়নি', 'text/plain; charset=utf-8');
  const h = { ...HDR, 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'content-length': fs.statSync(f).size };
  if (f.endsWith('.apk')) h['content-disposition'] = 'attachment';
  res.writeHead(200, h); if (M === 'HEAD') return res.end(); fs.createReadStream(f).pipe(res);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!env('ADMIN_KEY')) console.log('সতর্কতা: ADMIN_KEY (৮+ অক্ষর) সেট নেই — অ্যাডমিন প্যানেল বন্ধ।');
  server.listen(env('PORT') || 4100, () => console.log('অ্যাপ স্টোর চালু: http://localhost:' + (env('PORT') || 4100)));
}
