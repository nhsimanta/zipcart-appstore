const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const root = document.getElementById('app'); let T = ''; try { T = sessionStorage.getItem('t') || ''; } catch {}
let D = null, msg = '';
async function api(path, o = {}) {
  const r = await fetch('/api/admin/' + path, { ...o, headers: { ...(o.headers || {}), authorization: 'Bearer ' + T } });
  const j = await r.json().catch(() => ({})); if (r.status === 401 && T) { T = ''; try { sessionStorage.removeItem('t'); } catch {} login('সেশন শেষ, আবার ঢুকুন'); throw new Error('401'); }
  if (!r.ok) throw new Error(j.error || 'ত্রুটি'); return j;
}
const post = (p, b) => api(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
function login(e = '') {
  root.innerHTML = `<div class="box"><b>অ্যাডমিন কী দিন</b><form id="f"><label>কী</label><input id="k" type="password" autocomplete="current-password"><div class="err">${esc(e)}</div><button class="btn">ঢুকুন</button></form></div>`;
  document.getElementById('f').onsubmit = async ev => { ev.preventDefault(); try { const r = await fetch('/api/admin/login', { method: 'POST', body: JSON.stringify({ key: document.getElementById('k').value }) }); const j = await r.json(); if (!r.ok) return login(j.error); T = j.token; try { sessionStorage.setItem('t', T); } catch {} list(); } catch { login('সংযোগ হয়নি'); } };
}
async function list() {
  try { D = await api('apps'); } catch { return; }
  document.getElementById('who').innerHTML = '<a href="/" style="margin-right:12px">স্টোর</a><a href="#" id="out">বের হন</a>';
  document.getElementById('out').onclick = async e => { e.preventDefault(); await api('logout', { method: 'POST' }).catch(() => {}); T = ''; try { sessionStorage.removeItem('t'); } catch {} login(); };
  root.innerHTML = `${msg ? `<div class="ok">${esc(msg)}</div>` : ''}<div class="row"><button class="btn" id="new">+ নতুন অ্যাপ</button></div>
  ${D.apps.map(a => { const n = a.stats.web + a.stats.android + a.stats.ios; return `<div class="item"><img class="ic" src="${esc(a.icon)}" alt=""><div><b>${esc(a.name)}</b> <span class="st ${a.status}">${{ live: 'প্রকাশিত', soon: 'শীঘ্রই', hidden: 'লুকানো' }[a.status]}</span><br><small>v${esc(a.version)} · ${n} বার · ${a.platforms.android.apk ? 'APK আছে' : 'APK নেই'}</small></div><button class="btn alt sm" data-e="${esc(a.id)}">সম্পাদনা</button></div>`; }).join('')}
  <div class="box audit"><b>সাম্প্রতিক কাজ</b>${D.audit.map(l => `<p>${esc(l.at.slice(0, 16).replace('T', ' '))} — ${esc(l.what)}</p>`).join('') || '<p class="m">কিছু নেই</p>'}</div>`;
  msg = ''; document.getElementById('new').onclick = () => edit(null);
  root.querySelectorAll('[data-e]').forEach(b => b.onclick = () => edit(D.apps.find(a => a.id === b.dataset.e)));
}
function edit(a, e = '', ok = '') {
  const n = !a; a ||= { id: '', name: '', tagline: '', description: '', category: D.categories[0] || '', version: '1.0.0', status: 'soon', features: [], permissions: ['ইন্টারনেট'], roles: [], platforms: { web: { url: '' }, android: {}, ios: { url: '' } }, changelog: [], icon: '' };
  const v = (k, x) => `value="${esc(x)}"`;
  root.innerHTML = `<p><a href="#" id="back">← তালিকা</a></p><div class="box"><b>${n ? 'নতুন অ্যাপ' : esc(a.name)}</b><div class="err">${esc(e)}</div><div class="ok">${esc(ok)}</div>
  <form id="f"><div class="two"><div><label>আইডি (ইংরেজি, পরিবর্তন হয় না)</label><input name="id" ${v('', a.id)} ${n ? '' : 'readonly'} required></div><div><label>নাম</label><input name="name" ${v('', a.name)} required></div>
  <div><label>এক লাইনের পরিচিতি</label><input name="tagline" ${v('', a.tagline)}></div><div><label>ক্যাটাগরি</label><input name="category" list="cats" ${v('', a.category)}><datalist id="cats">${D.categories.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
  <div><label>সংস্করণ</label><input name="version" ${v('', a.version)}></div><div><label>অবস্থা</label><select name="status">${[['live', 'প্রকাশিত'], ['soon', 'শীঘ্রই আসছে'], ['hidden', 'লুকানো']].map(([k, t]) => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
  <div><label>ওয়েব-অ্যাপ লিংক (https://…)</label><input name="web" ${v('', a.platforms.web.url)}></div><div><label>iPhone লিংক (TestFlight/App Store)</label><input name="ios" ${v('', a.platforms.ios.url)}></div></div>
  <label>বিস্তারিত বিবরণ</label><textarea name="description">${esc(a.description)}</textarea>
  <div class="two"><div><label>ফিচার (প্রতি লাইনে একটি)</label><textarea name="features">${esc(a.features.join('\n'))}</textarea></div><div><label>অনুমতি (প্রতি লাইনে একটি)</label><textarea name="permissions">${esc(a.permissions.join('\n'))}</textarea></div></div>
  <label>এই সংস্করণে নতুন কী</label><input name="changeNote" ${v('', (a.changelog[0] && a.changelog[0].version === a.version ? a.changelog[0].notes : ''))}>
  <div class="row"><button class="btn">সংরক্ষণ</button>${n ? '' : '<button type="button" class="btn red" id="del">অ্যাপ মুছুন</button>'}</div></form></div>
  ${n ? '<p class="m">APK ও আইকন আপলোড করতে আগে সংরক্ষণ করুন।</p>' : `<div class="box"><b>আইকন</b> <small>(PNG/WebP, ≤৫১২ KB)</small><div class="row"><img class="ic" src="${esc(a.icon)}" alt=""><input type="file" id="ic" accept="image/png,image/webp"></div></div>
  <div class="box"><b>Android APK</b><p class="m">${a.platforms.android.apk ? `${esc(a.platforms.android.apk)} · ${esc(a.platforms.android.size)}<br><code>${esc(a.platforms.android.sha256)}</code>` : 'এখনো নেই'}</p><label>সংস্করণ নম্বর</label><input id="apkv" value="${esc(a.version)}"><label>APK ফাইল</label><input type="file" id="apk" accept=".apk"><div class="row"><button class="btn sm" id="up">আপলোড</button>${a.platforms.android.apk ? '<button class="btn red sm" id="rm">APK মুছুন</button>' : ''}</div><div id="prog" class="m"></div></div>`}`;
  document.getElementById('back').onclick = ev => { ev.preventDefault(); list(); };
  document.getElementById('f').onsubmit = async ev => { ev.preventDefault(); const f = Object.fromEntries(new FormData(ev.target)); try { const r = await post('apps', { ...f, isNew: n }); D = await api('apps'); edit(r.app, '', 'সংরক্ষিত'); } catch (x) { edit({ ...a, ...f, features: f.features.split('\n'), permissions: f.permissions.split('\n'), platforms: { ...a.platforms, web: { url: f.web }, ios: { url: f.ios } } }, x.message); } };
  const re = async r => { D = await api('apps'); edit(r.app, '', 'হয়েছে'); };
  if (!n) {
    document.getElementById('del').onclick = async () => { if (confirm(a.name + ' মুছবেন? APK-ও মুছে যাবে।')) { await api('apps/' + a.id, { method: 'DELETE' }); msg = 'মুছে গেছে'; list(); } };
    document.getElementById('ic').onchange = async ev => { const f = ev.target.files[0]; if (!f) return; const t = f.type === 'image/webp' ? 'webp' : 'png'; try { await re(await api(`apps/${a.id}/icon?t=${t}`, { method: 'POST', body: f })); } catch (x) { edit(a, x.message); } };
    document.getElementById('up').onclick = () => { const f = document.getElementById('apk').files[0]; if (!f) return; const x = new XMLHttpRequest(), pr = document.getElementById('prog');
      x.open('POST', `/api/admin/apps/${a.id}/apk?version=${encodeURIComponent(document.getElementById('apkv').value)}`); x.setRequestHeader('authorization', 'Bearer ' + T);
      x.upload.onprogress = e => pr.textContent = Math.round(e.loaded / e.total * 100) + '% আপলোড হচ্ছে…';
      x.onload = async () => { const j = JSON.parse(x.responseText || '{}'); x.status === 200 ? re(j) : edit(a, j.error || 'ব্যর্থ'); }; x.onerror = () => edit(a, 'সংযোগ হয়নি'); x.send(f); };
    const rm = document.getElementById('rm'); if (rm) rm.onclick = async () => { if (confirm('APK মুছবেন?')) re(await api(`apps/${a.id}/apk`, { method: 'DELETE' })); };
  }
}
T ? list() : login();
