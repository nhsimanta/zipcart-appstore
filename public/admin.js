const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const root = document.getElementById('app'); let T = ''; try { T = sessionStorage.getItem('t') || ''; } catch {}
let D = null, msg = '';
const TR = { none: 'APK নেই', scanning: 'স্ক্যান চলছে', blocked: 'ব্লক', review: 'অনুমোদন দরকার', approved: 'অনুমোদিত', safe: 'নিরাপদ', revoked: 'প্রত্যাহৃত' };
const T2 = (v, k1, k2) => Array.isArray(v) ? v.map(x => x[k1] + ' | ' + x[k2]).join('\n') : (v || '');
const L2 = v => Array.isArray(v) ? v.join('\n') : (v || '');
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
  ${D.apps.map(a => { const n = a.stats.web + a.stats.android + a.stats.ios; return `<div class="item"><img class="ic" src="${esc(a.icon)}" alt=""><div><b>${esc(a.name)}</b> <span class="st ${a.status}">${{ live: 'প্রকাশিত', soon: 'শীঘ্রই', hidden: 'লুকানো' }[a.status]}</span><br><small>v${esc(a.version)} · ${n} বার · ${a.platforms.android.apk ? 'APK আছে' : 'APK নেই'}${a.trust.abuse ? ' · <b class="errc">' + a.trust.abuse + ' অভিযোগ</b>' : ''}</small> ${a.platforms.android.apk ? `<span class="tr ${a.trust.state}">${TR[a.trust.state]}</span>` : ''}</div><button class="btn alt sm" data-e="${esc(a.id)}">সম্পাদনা</button></div>`; }).join('')}
  <div class="box"><b>স্টোরের স্বাক্ষর-কী</b><p class="m"><small>Ed25519 · ফিঙ্গারপ্রিন্ট:</small><br><code>${esc(D.key.fingerprint)}</code></p></div>
  ${D.abuse.length ? `<div class="box"><b>সাম্প্রতিক অভিযোগ</b>${D.abuse.map(x => `<p>${esc(x.at.slice(0, 16).replace('T', ' '))} — <b>${esc(x.appId)}</b>: ${esc(D.abuseReasons[x.reason] || x.reason)}${x.note ? ' — ' + esc(x.note) : ''}</p>`).join('')}</div>` : ''}
  <div class="box audit"><b>সাম্প্রতিক কাজ</b>${D.audit.map(l => `<p>${esc(l.at.slice(0, 16).replace('T', ' '))} — ${esc(l.what)}</p>`).join('') || '<p class="m">কিছু নেই</p>'}</div>`;
  msg = ''; document.getElementById('new').onclick = () => edit(null);
  root.querySelectorAll('[data-e]').forEach(b => b.onclick = () => edit(D.apps.find(a => a.id === b.dataset.e)));
}
function secBox(a) {
  const t = a.trust; if (!a.platforms.android.apk) return '';
  const r = t.report; const f = r && r.facts; const sg = f && f.signing;
  return `<div class="box"><b>নিরাপত্তা-যাচাই</b> <span class="tr ${t.state}">${TR[t.state]}</span>
  ${r ? `<p>রায়: <b>${esc(r.verdict)}</b> · স্কোর ${r.score}/100 (গ্রেড ${esc(r.grade)})<br><small>${esc(r.summary)}</small></p>
  <p class="m"><small>প্যাকেজ ${esc(f.package)} · versionCode ${esc(f.versionCode)} · target ${esc(f.targetSdk)} · সিগনেচার ${sg && sg.verified ? '✓ যাচাইকৃত' : '✗'} · সাইনার <code>${esc((sg && sg.signers[0] ? sg.signers[0].sha256 : '').slice(0, 16))}…</code>${t.pin ? ' · পিন করা' : ' · পিন নেই'}</small></p>
  <ul>${r.findings.map(x => `<li class="sv-${x.sev}"><b>${esc(x.title)}</b> <small>(${esc(x.sev)} · ${x.points})</small>${x.detail ? '<br><small>' + esc(x.detail) + '</small>' : ''}</li>`).join('') || '<li>কিছু নেই</li>'}</ul>` : '<p class="m">স্ক্যান শেষ হয়নি — নিচে "পুনঃস্ক্যান" চাপুন।</p>'}
  ${t.approval ? `<p class="okc">অনুমোদিত: ${esc(t.approval.at.slice(0, 10))} — ${esc(t.approval.note)}</p>` : ''}${t.reason ? `<p class="errc">প্রত্যাহারের কারণ: ${esc(t.reason)}</p>` : ''}
  <div class="row"><button class="btn alt sm" id="rescan">পুনঃস্ক্যান</button>${t.state === 'review' ? '<button class="btn sm" id="appr">অনুমোদন দিন…</button>' : ''}${t.state !== 'revoked' ? '<button class="btn red sm" id="revk">প্রত্যাহার…</button>' : '<button class="btn sm" id="unrevk">প্রত্যাহার তুলুন</button>'}${t.pin ? '<button class="btn alt sm" id="rpin">সাইনার-পিন রিসেট…</button>' : ''}</div></div>`;
}
function edit(a, e = '', ok = '') {
  const n = !a; a ||= { id: '', name: '', tagline: '', description: '', category: D.categories[0] || '', version: '1.0.0', status: 'soon', features: [], permissions: ['ইন্টারনেট'], roles: [], platforms: { web: { url: '' }, android: {}, ios: { url: '' } }, changelog: [], icon: '' };
  { const cur = a.id && D.apps.find(x => x.id === a.id); if (cur && !a.trust) a = { ...a, trust: cur.trust, stats: cur.stats }; }
  const v = (k, x) => `value="${esc(x)}"`;
  root.innerHTML = `<p><a href="#" id="back">← তালিকা</a></p><div class="box"><b>${n ? 'নতুন অ্যাপ' : esc(a.name)}</b><div class="err">${esc(e)}</div><div class="ok">${esc(ok)}</div>
  <form id="f"><div class="two"><div><label>আইডি (ইংরেজি, পরিবর্তন হয় না)</label><input name="id" ${v('', a.id)} ${n ? '' : 'readonly'} required></div><div><label>নাম</label><input name="name" ${v('', a.name)} required></div>
  <div><label>এক লাইনের পরিচিতি</label><input name="tagline" ${v('', a.tagline)}></div><div><label>ক্যাটাগরি</label><input name="category" list="cats" ${v('', a.category)}><datalist id="cats">${D.categories.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
  <div><label>সংস্করণ</label><input name="version" ${v('', a.version)}></div><div><label>অবস্থা</label><select name="status">${[['live', 'প্রকাশিত'], ['soon', 'শীঘ্রই আসছে'], ['unlisted', 'তালিকার বাইরে (শুধু সরাসরি লিংক)'], ['hidden', 'লুকানো']].map(([k, t]) => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
  <div><label>ওয়েব-অ্যাপ লিংক (https://…)</label><input name="web" ${v('', a.platforms.web.url)}></div><div><label>iPhone লিংক (TestFlight/App Store)</label><input name="ios" ${v('', a.platforms.ios.url)}></div></div>
  <label>বিস্তারিত বিবরণ (মার্কেটিং-বন্ধু: কী করে, কার কাজে লাগে, কেন ভালো)</label><textarea name="description" rows="6">${esc(a.description)}</textarea>
  <div class="two"><div><label>কেন এই অ্যাপ? (প্রতি লাইনে: শিরোনাম | বর্ণনা, ≤৬)</label><textarea name="highlights" rows="5">${esc(T2(a.highlights, 't', 'd'))}</textarea></div><div><label>প্রশ্ন ও উত্তর (প্রতি লাইনে: প্রশ্ন | উত্তর, ≤৮)</label><textarea name="faq" rows="5">${esc(T2(a.faq, 'q', 'a'))}</textarea></div>
  <div><label>কাদের জন্য (প্রতি লাইনে একটি)</label><textarea name="audience" rows="3">${esc(L2(a.audience))}</textarea></div><div><label>শুরু করবেন যেভাবে (ধাপ, প্রতি লাইনে একটি)</label><textarea name="howItWorks" rows="3">${esc(L2(a.howItWorks))}</textarea></div>
  <div><label>কীওয়ার্ড (খোঁজ ও SEO, কমা/লাইন)</label><textarea name="keywords" rows="2">${esc(L2(a.keywords))}</textarea></div><div><label>ভার্টিক্যাল (একই পরিবারের অ্যাপ জোড়া, যেমন shop)</label><input name="vertical" value="${esc(a.vertical || '')}"><label>ভূমিকা</label><select name="role">${[['customer', 'গ্রাহক'], ['agent', 'এজেন্ট'], ['seller', 'বিক্রেতা/সেবাদাতা'], ['admin', 'পরিচালক'], ['member', 'সদস্য'], ['all', 'সবার জন্য']].map(([k, t]) => `<option value="${k}" ${(a.role || 'customer') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
  <div><label>গোপনীয়তা নীতির লিংক (https)</label><input name="privacyUrl" value="${esc(a.privacyUrl || '')}"></div><div><label>সহায়তার লিংক (https)</label><input name="supportUrl" value="${esc(a.supportUrl || '')}"></div>
  <div><label>বয়স</label><input name="ageRating" value="${esc(a.ageRating || 'সবার জন্য')}"></div><div><label>মূল্য-নোট</label><input name="priceNote" value="${esc(a.priceNote || 'বিনামূল্যে')}"></div></div>
  <div class="box"><b>নিরাপত্তা-ঘোষণা</b> <small>(স্ক্যানার এর সঙ্গে আসল APK মেলায়)</small><div class="two"><div><label>প্যাকেজ নাম (প্রথম APK আপলোডে নিজে বসে)</label><input name="package" value="${esc(a.package || '')}"></div><div><label>ন্যূনতম versionCode (এর নিচেরগুলো জরুরি-হালনাগাদ চাইবে)</label><input name="minVersionCode" value="${esc(a.minVersionCode || 0)}"></div>
  <div><label>ঘোষিত অনুমতি (প্রতি লাইনে; CAMERA বা পূর্ণ নাম)</label><textarea name="declaredPermissions" rows="4">${esc(L2(a.declaredPermissions).replace(/android\.permission\./g, ''))}</textarea></div><div><label>ঘোষিত সার্ভার-হোস্ট</label><textarea name="declaredHosts" rows="4">${esc(L2(a.declaredHosts))}</textarea></div></div>
  <label>সংবেদনশীল অনুমতির (SMS, অ্যাক্সেসিবিলিটি…) কারণ — থাকলে অ্যাপ পেইজে প্রকাশ্য</label><input name="restrictedJustification" value="${esc(a.restrictedJustification || '')}"></div>
  <div class="two"><div><label>ফিচার (প্রতি লাইনে একটি)</label><textarea name="features">${esc(a.features.join('\n'))}</textarea></div><div><label>অনুমতি (প্রতি লাইনে একটি)</label><textarea name="permissions">${esc(a.permissions.join('\n'))}</textarea></div></div>
  <label>এই সংস্করণে নতুন কী</label><input name="changeNote" ${v('', (a.changelog[0] && a.changelog[0].version === a.version ? a.changelog[0].notes : ''))}>
  <div class="row"><button class="btn">সংরক্ষণ</button>${n ? '' : '<button type="button" class="btn red" id="del">অ্যাপ মুছুন</button>'}</div></form></div>
  ${n ? '<p class="m">APK ও আইকন আপলোড করতে আগে সংরক্ষণ করুন।</p>' : `<div class="box"><b>আইকন</b> <small>(PNG/WebP, ≤৫১২ KB)</small><div class="row"><img class="ic" src="${esc(a.icon)}" alt=""><input type="file" id="ic" accept="image/png,image/webp"></div></div>
  <div class="box"><b>Android APK</b><p class="m">${a.platforms.android.apk ? `${esc(a.platforms.android.apk)} · ${esc(a.platforms.android.size)}<br><code>${esc(a.platforms.android.sha256)}</code>` : 'এখনো নেই'}</p><label>সংস্করণ নম্বর</label><input id="apkv" value="${esc(a.version)}"><label>APK ফাইল</label><input type="file" id="apk" accept=".apk"><div class="row"><button class="btn sm" id="up">আপলোড</button>${a.platforms.android.apk ? '<button class="btn red sm" id="rm">APK মুছুন</button>' : ''}</div><div id="prog" class="m"></div></div>
  <div class="box"><b>স্ক্রিনশট</b> <small>(PNG/WebP, ≤১ MB, সর্বোচ্চ ৮)</small><div class="shotrow">${(a.screenshots || []).map((x, i) => `<span><img src="/${esc(x.src)}" alt="" height="90"><br><a href="#" data-sd="${i}">মুছুন</a></span>`).join('')}</div><input type="file" id="shot" accept="image/png,image/webp"></div>
  ${secBox(a)}`}`;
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
    const act = async (path, body) => { try { await re(await post(`apps/${a.id}/${path}`, body || {})); } catch (x) { edit(a, x.message); } };
    const $ = id => document.getElementById(id);
    if ($('rescan')) $('rescan').onclick = () => act('rescan');
    if ($('appr')) $('appr').onclick = () => { const n = prompt('কেন অনুমোদন দিচ্ছেন? (১০+ অক্ষর; অ্যাপ পেইজে প্রকাশ্য হবে)'); if (n) act('approve', { note: n }); };
    if ($('revk')) $('revk').onclick = () => { const n = prompt('প্রত্যাহারের কারণ (ডাউনলোড তখনই বন্ধ হবে):'); if (n) act('revoke', { reason: n }); };
    if ($('unrevk')) $('unrevk').onclick = () => act('unrevoke');
    if ($('rpin')) $('rpin').onclick = () => { const n = prompt('সাইনার-পিন রিসেটের কারণ (যেমন: ডিবাগ কী থেকে রিলিজ কীতে যাওয়া। ফোনে আগের সংস্করণ মুছে নতুন ইনস্টল করতে হবে):'); if (n) act('reset-pin', { reason: n }); };
    if ($('shot')) $('shot').onchange = async ev => { const f = ev.target.files[0]; if (!f) return; try { await re(await api(`apps/${a.id}/shot?t=${f.type === 'image/webp' ? 'webp' : 'png'}`, { method: 'POST', body: f })); } catch (x) { edit(a, x.message); } };
    root.querySelectorAll('[data-sd]').forEach(b => b.onclick = async ev => { ev.preventDefault(); try { await re(await api(`apps/${a.id}/shot?i=${b.dataset.sd}`, { method: 'DELETE' })); } catch (x) { edit(a, x.message); } });
    const rm = document.getElementById('rm'); if (rm) rm.onclick = async () => { if (confirm('APK মুছবেন?')) re(await api(`apps/${a.id}/apk`, { method: 'DELETE' })); };
  }
}
T ? list() : login();
