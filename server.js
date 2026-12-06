// ZipCart অ্যাপ স্টোর — শূন্য-নির্ভরতার Node সার্ভার (Node >= 18)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(root, 'public');
const STATS = process.env.STORE_STATS || path.join(root, 'data', 'stats.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.apk': 'application/vnd.android.package-archive', '.webmanifest': 'application/manifest+json' };
const catalog = () => {
  const c = JSON.parse(fs.readFileSync(path.join(root, 'catalog.json'), 'utf8'));
  // খালি লিংক = "শীঘ্রই"; ওয়েব লিংক env দিয়ে বসানো যায়: STORE_WEB_<ID>
  for (const a of c.apps) { const e = process.env['STORE_WEB_' + a.id.toUpperCase()]; if (e) a.platforms.web.url = e; }
  return c;
};
const readStats = () => { try { return JSON.parse(fs.readFileSync(STATS, 'utf8')); } catch { return {}; } };
const bump = (id, kind) => {
  const s = readStats(); s[id] ||= { web: 0, android: 0, ios: 0 }; s[id][kind] = (s[id][kind] || 0) + 1;
  fs.mkdirSync(path.dirname(STATS), { recursive: true }); fs.writeFileSync(STATS, JSON.stringify(s)); return s[id];
};
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
export const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const p = u.pathname;
  if (req.method === 'GET' && p === '/api/apps') { const s = readStats(); const c = catalog(); c.apps.forEach(a => a.downloads = Object.values(s[a.id] || {}).reduce((x, y) => x + y, 0)); return send(res, 200, c); }
  const m = p.match(/^\/api\/apps\/([a-z0-9-]+)\/get$/);
  if (req.method === 'POST' && m) {
    const kind = u.searchParams.get('k'); const a = catalog().apps.find(x => x.id === m[1]);
    if (!a || !['web', 'android', 'ios'].includes(kind)) return send(res, 404, { error: 'পাওয়া যায়নি' });
    bump(a.id, kind); return send(res, 200, { ok: true });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'অনুমোদিত নয়' });
  let f = path.normalize(path.join(PUB, p === '/' ? 'index.html' : p));
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, 'পাওয়া যায়নি', 'text/plain; charset=utf-8');
  const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'x-content-type-options': 'nosniff' };
  if (f.endsWith('.apk')) h['content-disposition'] = 'attachment';
  res.writeHead(200, h); fs.createReadStream(f).pipe(res);
});
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(process.env.PORT || 4100, () => console.log('অ্যাপ স্টোর চালু: http://localhost:' + (process.env.PORT || 4100)));
