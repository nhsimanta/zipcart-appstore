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
