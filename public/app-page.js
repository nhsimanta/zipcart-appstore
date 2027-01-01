// অ্যাপ-পেইজের আচরণ: যাচাই-করে-ইনস্টল, ওয়েব গণনা, অভিযোগ ফর্ম। (কোনো বাহ্যিক লাইব্রেরি নেই)
(() => {
  const $ = id => document.getElementById(id), st = $('dlstatus');
  const say = (t, cls = '') => { st.textContent = t; st.className = 'm ' + cls; };
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const canon = o => Array.isArray(o) ? '[' + o.map(canon).join(',') + ']' : o && typeof o === 'object' ? '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}' : JSON.stringify(o);
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const mb = n => (n / 1048576).toFixed(1);

  // স্টোরের স্বাক্ষর মেলে কি না (ব্রাউজার Ed25519 সমর্থন করলে)
  async function sigOk(rel) {
    try {
      const k = await (await fetch('/api/store-key')).json(); const { signature, keyFingerprint, ...rest } = rel;
      if (keyFingerprint !== k.fingerprint) return false;
      const key = await crypto.subtle.importKey('spki', b64(k.spki), { name: 'Ed25519' }, false, ['verify']);
      return await crypto.subtle.verify({ name: 'Ed25519' }, key, b64(signature), new TextEncoder().encode(canon(rest)));
    } catch { return null; }
  }

  const dl = $('dl');
  if (dl) dl.addEventListener('click', async () => {
    const id = dl.dataset.id; dl.disabled = true;
    try {
      say('যাচাই-তথ্য আনা হচ্ছে…');
      const r = await fetch(`/api/apps/${id}/release`); if (!r.ok) throw new Error('এই অ্যাপের ডাউনলোড এখন চালু নেই');
      const rel = await r.json(); const sg = await sigOk(rel);
      if (sg === false) throw new Error('স্টোরের স্বাক্ষর মেলেনি — ডাউনলোড বন্ধ করা হলো');
      if (rel.size > 220 * 1048576) { say('ফাইল বড় — সরাসরি নামছে। নামার পর নিজে SHA-256 মিলিয়ে নিন: ' + rel.sha256); location.href = '/' + rel.url.replace(/^.*?\/apk\//, 'apk/'); return; }
      const resp = await fetch('/' + rel.url.replace(/^.*?\/apk\//, 'apk/')); if (!resp.ok) throw new Error('ডাউনলোড ব্যর্থ (' + resp.status + ')');
      const total = Number(resp.headers.get('content-length')) || rel.size, rd = resp.body.getReader(), chunks = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; say(`নামছে… ${mb(got)} / ${mb(total)} MB`); }
      say('SHA-256 মিলিয়ে দেখা হচ্ছে…');
      const blob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
      const h = hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
      if (h !== rel.sha256 || blob.size !== rel.size) throw new Error('✗ ফাইল মেলেনি (পথে বদলে যেতে পারে)। ইনস্টল করবেন না; আবার চেষ্টা করুন।');
      fetch(`/api/apps/${id}/get?k=android`, { method: 'POST' }).catch(() => {});
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${id}-${rel.versionName || rel.versionCode}.apk`; document.body.appendChild(a); a.click(); a.remove();
      say(`✓ SHA-256 মিলেছে${sg ? ' · ✓ স্টোরের স্বাক্ষর মিলেছে' : ''}। ফাইলটি খুলে ইনস্টল করুন।`, 'okc');
    } catch (e) { say(e.message || 'ব্যর্থ', 'errc'); } finally { dl.disabled = false; }
  });

  const web = $('web'); if (web) web.addEventListener('click', () => { try { navigator.sendBeacon(`/api/apps/${web.dataset.id}/get?k=web`); } catch {} });

  const f = $('repf');
  if (f) f.addEventListener('submit', async e => {
    e.preventDefault(); const id = location.pathname.split('/').pop(), m = $('repmsg'); const b = Object.fromEntries(new FormData(f));
    try { const r = await fetch(`/api/apps/${id}/report`, { method: 'POST', body: JSON.stringify(b) }); const j = await r.json(); m.textContent = r.ok ? j.note : (j.error || 'ব্যর্থ'); if (r.ok) f.reset(); } catch { m.textContent = 'সংযোগ হয়নি'; }
  });
})();
// কম্পিউটার থেকে নিজের ফোনে ইনস্টল: ইমেইল-কোডে লগইন → ফোন বাছাই → ফোনের Zip Store-এ অনুরোধ যায়।
(async () => {
  const box = document.getElementById('push'); if (!box) return;
  try { if (!(await (await fetch('/api/account/config')).json()).enabled) return; } catch { return; }
  const KEY = 'zs-account', appId = box.dataset.id;
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const msg = el('p', { className: 'm' }); msg.setAttribute('role', 'status');
  const say = (t, cls = '') => { msg.textContent = t; msg.className = 'm ' + cls; };
  async function api(path, body, method) {
    const r = await fetch('/api/account/' + path, { method: method || (body ? 'POST' : 'GET'), headers: { authorization: 'Bearer ' + (localStorage.getItem(KEY) || '') }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json(); if (!r.ok) { if (r.status === 401 && path !== 'verify') localStorage.removeItem(KEY); throw Object.assign(new Error(j.error || 'ব্যর্থ'), { status: r.status }); } return j;
  }
  const run = fn => async e => { e?.preventDefault(); say(''); try { await fn(); } catch (x) { if (x.status === 401 && !localStorage.getItem(KEY) && box.dataset.view !== 'login') login(); say(x.message, 'errc'); } };
  const show = (view, ...kids) => { box.dataset.view = view; box.replaceChildren(el('section', { className: 'box' }, el('h2', { textContent: '📲 আমার ফোনে ইনস্টল' }), ...kids, msg)); };
  const link = (text, fn) => el('button', { type: 'button', className: 'link', textContent: text, onclick: run(fn) });

  function login() {
    const email = el('input', { type: 'email', required: true, placeholder: 'আপনার ইমেইল', autocomplete: 'email' });
    const code = el('input', { inputMode: 'numeric', maxLength: 6, placeholder: '৬ সংখ্যার কোড', autocomplete: 'one-time-code', hidden: true });
    const btn = el('button', { className: 'btn sm', textContent: 'কোড পাঠান' });
    const form = el('form', {}, email, code, el('div', { className: 'row' }, btn));
    form.onsubmit = run(async () => {
      if (code.hidden) { await api('code', { email: email.value }); code.hidden = false; code.required = true; email.readOnly = true; btn.textContent = 'লগইন'; code.focus(); say('ইমেইলে কোড গেছে (স্প্যাম ফোল্ডারও দেখুন)।', 'okc'); return; }
      const r = await api('verify', { email: email.value, code: code.value }); localStorage.setItem(KEY, r.token); await devices();
    });
    show('login', el('p', { className: 'm', textContent: 'ফোনের Zip Store-এ যে ইমেইলে লগইন করেছেন, সেটি দিন। ইমেইলটি শুধু লগইন ও আপনার ফোন চেনার জন্য রাখা হয়।' }), el('p', {}, el('a', { href: '/privacy.html', textContent: 'গোপনীয়তা' })), form);
  }

  async function devices() {
    const me = await api('me');
    const list = me.devices.map(d => el('div', { className: 'row' },
      el('button', { type: 'button', className: 'btn sm', textContent: (d.waiting.includes(appId) ? '✓ অপেক্ষায়: ' : 'ইনস্টল করুন: ') + d.name, onclick: run(async () => {
        await api('install', { deviceId: d.id, appId }); await devices();
        say(`"${d.name}" ফোনে অনুরোধ গেছে। ১৫ মিনিটের মধ্যে নোটিফিকেশন আসার কথা; তখনই চাইলে ফোনে Zip Store খুলুন। ইনস্টল ফোনে আপনি নিশ্চিত করবেন।`, 'okc');
      }) }),
      link('ফোনটি সরান', async () => { if (confirm(`"${d.name}" সরাবেন?`)) { await api('remove-device', { deviceId: d.id }); await devices(); } })));
    const none = el('p', {}, 'এই ইমেইলে কোনো ফোন নেই। ফোনে ', el('a', { href: '/a/zip-store', textContent: 'Zip Store' }), ' ইনস্টল করে "👤 অ্যাকাউন্ট" থেকে একই ইমেইলে লগইন করুন, তারপর এই পেইজ আবার লোড করুন।');
    show('devices', el('p', { className: 'm', textContent: me.email }), ...(list.length ? list : [none]),
      el('div', { className: 'row' }, link('লগ আউট', async () => { await api('logout', {}); localStorage.removeItem(KEY); login(); }),
        link('অ্যাকাউন্ট মুছুন', async () => { if (confirm('আপনার ইমেইল ও ফোনের তালিকা স্থায়ীভাবে মুছবেন?')) { await api('me', null, 'DELETE'); localStorage.removeItem(KEY); login(); } })));
  }

  box.hidden = false;
  if (localStorage.getItem(KEY)) devices().catch(e => { login(); say(e.message, 'errc'); }); else login();
})();
