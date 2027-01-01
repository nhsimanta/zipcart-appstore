// অ্যাকাউন্ট: ইমেইলে ৬ সংখ্যার কোড দিয়ে লগইন; কম্পিউটার থেকে নিজের ফোনে ইনস্টল-অনুরোধ পাঠানো।
// ইমেইল যায় Resend দিয়ে (RESEND_API_KEY + MAIL_FROM); না থাকলে পুরো ফিচার বন্ধ। কুকি নেই (Bearer), টোকেন শুধু হ্যাশ হয়ে রাখা হয়।
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const CODE_TTL = 10 * 60e3, WEB_TTL = 30 * 86400e3, ASK_TTL = 7 * 86400e3;
const MAX_DEVICES = 10, MAX_QUEUE = 20;
const env = k => process.env[k];
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const token = () => crypto.randomBytes(32).toString('hex');
const fail = (code, msg) => Object.assign(new Error(msg), { code, expose: true });

export async function resendMail(to, subject, text) {
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env('RESEND_API_KEY'), 'content-type': 'application/json' }, body: JSON.stringify({ from: env('MAIL_FROM'), to: [to], subject, text }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('mail ' + r.status + ' ' + String((await r.json().catch(() => ({}))).name || '')); // উত্তরের বার্তায় ঠিকানা থাকতে পারে, তাই শুধু ধরন
}

export function createAccounts({ dataDir }) {
  const file = () => path.join(dataDir(), 'accounts.json');
  const load = () => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; return { users: [], sessions: {} }; } };
  const save = d => { fs.mkdirSync(path.dirname(file()), { recursive: true }); const t = file() + '.tmp'; fs.writeFileSync(t, JSON.stringify(d), { mode: 0o600 }); fs.renameSync(t, file()); };

  const codes = new Map(), sent = new Map(); // মেমরিতে: রিস্টার্টে কোড বাতিল হয়
  let mail = resendMail, forced = false;
  const enabled = () => forced || !!(env('RESEND_API_KEY') && env('MAIL_FROM'));
  const recent = (k, ms) => (sent.get(k) || []).filter(t => Date.now() - t < ms);

  const clean = d => {
    const now = Date.now();
    for (const [k, s] of Object.entries(d.sessions)) if (s.exp < now) delete d.sessions[k];
    for (const u of d.users) for (const v of u.devices) v.queue = v.queue.filter(q => now - q.at < ASK_TTL);
    return d;
  };
  const webUser = (d, t) => { const s = d.sessions[sha(t)]; return s && s.exp > Date.now() ? d.users.find(u => u.id === s.uid) : null; };
  const deviceOf = (d, t) => { const h = sha(t); for (const u of d.users) { const v = u.devices.find(x => x.tokenHash === h); if (v) return { u, v }; } return null; };
  const needUser = (d, t) => { const u = t && webUser(d, t); if (!u) throw fail(401, 'লগইন করুন'); return u; };
  const needDevice = (d, t) => { const x = t && deviceOf(d, t); if (!x) throw fail(401, 'ফোনটি লগইন করা নেই'); return x; };

  return {
    enabled,
    /** শুধু পরীক্ষার জন্য: আসল ইমেইলের বদলে নিজের ফাংশন */
    useMailer(fn) { mail = fn; forced = true; },

    async sendCode(email) {
      if (!enabled()) throw fail(503, 'লগইন ব্যবস্থা এখনো চালু হয়নি');
      email = String(email || '').trim().toLowerCase();
      if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'সঠিক ইমেইল দিন');
      if (recent(email, 900e3).length >= 3 || recent('*', 3600e3).length >= 200) throw fail(429, 'অনেকবার কোড চাওয়া হয়েছে; কিছুক্ষণ পরে চেষ্টা করুন');
      for (const k of [email, '*']) sent.set(k, [...recent(k, 3600e3), Date.now()]);
      if (sent.size > 5000) for (const k of sent.keys()) if (!recent(k, 3600e3).length) sent.delete(k);
      for (const [k, c] of codes) if (c.exp < Date.now()) codes.delete(k);
      const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
      codes.set(email, { hash: sha(code), exp: Date.now() + CODE_TTL, tries: 0 });
      try { await mail(email, 'ZipCart অ্যাপ স্টোর: লগইন কোড ' + code, `আপনার লগইন কোড: ${code}\n\nকোডটি ১০ মিনিট চলবে। আপনি না চাইলে এই চিঠি উপেক্ষা করুন; কাউকে কোড বলবেন না।`); }
      catch (e) { console.error('ইমেইল পাঠানো ব্যর্থ:', e.message); codes.delete(email); throw fail(502, 'ইমেইল পাঠানো যায়নি; পরে চেষ্টা করুন'); }
    },

    /** কোড মিললে ওয়েব-সেশন, আর deviceName দিলে ফোন যুক্ত হয়। */
    verify(email, code, deviceName) {
      if (!enabled()) throw fail(503, 'লগইন ব্যবস্থা এখনো চালু হয়নি');
      email = String(email || '').trim().toLowerCase();
      const c = codes.get(email);
      if (!c || c.exp < Date.now() || ++c.tries > 5) { codes.delete(email); throw fail(401, 'কোডের মেয়াদ শেষ; নতুন কোড নিন'); }
      if (sha(String(code || '').trim()) !== c.hash) throw fail(401, 'কোড মেলেনি');
      codes.delete(email);
      const d = clean(load());
      let u = d.users.find(x => x.email === email);
      if (!u) { u = { id: token().slice(0, 16), email, devices: [] }; d.users.push(u); }
      const t = token();
      if (deviceName !== undefined) {
        if (u.devices.length >= MAX_DEVICES) u.devices.sort((a, b) => a.lastSeen - b.lastSeen).shift();
        u.devices.push({ id: token().slice(0, 16), name: String(deviceName).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) || 'Android ফোন', tokenHash: sha(t), lastSeen: Date.now(), queue: [] });
      } else d.sessions[sha(t)] = { uid: u.id, exp: Date.now() + WEB_TTL };
      save(d);
      return { token: t, email };
    },

    me(t) {
      const u = needUser(load(), t);
      return { email: u.email, devices: u.devices.map(v => ({ id: v.id, name: v.name, lastSeen: v.lastSeen, waiting: v.queue.map(q => q.appId) })) };
    },
    logout(t) { const d = load(); delete d.sessions[sha(t)]; save(d); },
    removeDevice(t, id) { const d = load(); const u = needUser(d, t); u.devices = u.devices.filter(v => v.id !== id); save(d); },
    remove(t) { const d = load(); const u = needUser(d, t); d.users = d.users.filter(x => x !== u); for (const [k, s] of Object.entries(d.sessions)) if (s.uid === u.id) delete d.sessions[k]; save(d); },

    ask(t, deviceId, appId) {
      const d = clean(load()); const u = needUser(d, t);
      const v = u.devices.find(x => x.id === deviceId); if (!v) throw fail(404, 'ফোনটি পাওয়া যায়নি');
      v.queue = [...v.queue.filter(q => q.appId !== appId), { appId, at: Date.now() }].slice(-MAX_QUEUE);
      save(d); return { device: v.name };
    },
    pending(t) {
      const d = clean(load()); const { u, v } = needDevice(d, t);
      v.lastSeen = Date.now(); save(d);
      return { email: u.email, queue: v.queue.map(q => q.appId) };
    },
    done(t, appId) { const d = load(); const { v } = needDevice(d, t); v.queue = v.queue.filter(q => q.appId !== appId); save(d); },
    forgetDevice(t) { const d = load(); const { u, v } = needDevice(d, t); u.devices = u.devices.filter(x => x !== v); save(d); },
  };
}
