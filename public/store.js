const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ua = navigator.userAgent, OS = /android/i.test(ua) ? 'android' : /iphone|ipad|ipod/i.test(ua) ? 'ios' : 'desktop';
let C = null, cat = '', term = '';
const $ = id => document.getElementById(id), root = $('app');
const live = a => a.status === 'live';
const card = a => `<a class="card" href="#/app/${esc(a.id)}"><img class="ic" src="${esc(a.icon)}" alt=""><div><h3>${esc(a.name)}</h3><p>${esc(a.tagline)}</p><small>${esc(a.category)}${live(a) ? '' : ' · শীঘ্রই আসছে'}</small></div></a>`;
function home() {
  const list = C.apps.filter(a => (!cat || a.category === cat) && (a.name + a.tagline + a.category).includes(term));
  root.innerHTML = `<div class="chips">${['', ...C.categories].map(c => `<button class="${c === cat ? 'on' : ''}" data-c="${esc(c)}">${c || 'সব'}</button>`).join('')}</div>
  <div class="grid">${list.map(card).join('') || '<p class="m">কিছু পাওয়া যায়নি।</p>'}</div>`;
  root.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; home(); });
}
async function get(a, kind, url) { try { await fetch(`/api/apps/${a.id}/get?k=${kind}`, { method: 'POST' }); } catch {} if (url && /^(https?:\/\/|apk\/)/.test(url)) location.href = url; }
function detail(id) {
  const a = C.apps.find(x => x.id === id); if (!a) { root.innerHTML = '<p>অ্যাপ পাওয়া যায়নি। <a href="#/">ফিরে যান</a></p>'; return; }
  const p = a.platforms, apk = p.android.apk, web = p.web.url, ios = p.ios.url;
  const btns = [];
  if ((OS === 'android' || OS === 'desktop') && apk) btns.push(`<button class="btn" data-k="android" data-u="${esc(apk)}">${OS === 'android' ? '⬇ APK ডাউনলোড' : '⬇ APK ফাইল নামান (Android ফোনের জন্য)'}</button>`);
  if (web) btns.push(`<button class="btn ${btns.length ? 'alt' : ''}" data-k="web" data-u="${esc(web)}">${OS === 'desktop' ? 'ওয়েবে খুলুন' : 'অ্যাপ খুলে ইনস্টল করুন'}</button>`);
  if (OS === 'ios' && ios) btns.push(`<button class="btn" data-k="ios" data-u="${esc(ios)}">iPhone-এ পান</button>`);
  const how = !live(a) || !btns.length ? '<p class="m">এই অ্যাপের ডাউনলোড লিংক শীঘ্রই যোগ হবে।</p>' : '';
  root.innerHTML = `<p><a href="#/">← সব অ্যাপ</a></p><div class="hero"><img class="ic" src="${esc(a.icon)}" alt=""><div><h2 style="margin:0">${esc(a.name)}</h2><div class="m">${esc(a.tagline)}</div><small>${esc(a.developer)} · ${esc(a.category)}${a.downloads ? ' · ' + a.downloads + 'বার নেওয়া' : ''}</small></div></div>
  <div class="row">${btns.join('')}</div>${how}
  <div class="box"><b>পরিচিতি</b><p>${esc(a.description)}</p>${a.roles ? `<p>${a.roles.map(r => `<span class="tag">${esc(r)}</span>`).join('')}</p>` : ''}<ul>${(a.features || []).map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>
  <div class="box"><b>তথ্য</b><p>সংস্করণ ${esc(a.version)} · হালনাগাদ ${esc(a.updated)}${p.android.size ? ' · ' + esc(p.android.size) : ''}<br>অনুমতি: ${(a.permissions || []).map(esc).join(', ') || 'নেই'}</p>${p.android.sha256 ? `<p>APK SHA-256:<br><code>${esc(p.android.sha256)}</code></p>` : ''}</div>
  <div class="box"><b>কীভাবে ইনস্টল করবেন</b><p><b>Android:</b> APK নামিয়ে খুললে "অজানা উৎস থেকে ইনস্টল" অনুমতি চাইতে পারে — শুধু এই স্টোর থেকে নামানো ফাইলে অনুমতি দিন। অথবা ওয়েব-অ্যাপ খুলে ব্রাউজারের মেনু থেকে "হোম স্ক্রিনে যোগ করুন"।<br><b>iPhone:</b> Safari-তে খুলে শেয়ার → "হোম স্ক্রিনে যোগ করুন"।</p></div>
  <div class="box"><b>নতুন কী</b>${(a.changelog || []).map(c => `<p><b>${esc(c.version)}</b> <small>${esc(c.date)}</small><br>${esc(c.notes)}</p>`).join('')}</div>`;
  root.querySelectorAll('[data-k]').forEach(b => b.onclick = () => get(a, b.dataset.k, b.dataset.u));
}
function route() { const m = location.hash.match(/^#\/app\/([\w-]+)/); m ? detail(m[1]) : home(); window.scrollTo(0, 0); }
$('q').oninput = e => { term = e.target.value.trim(); if (location.hash.startsWith('#/app/')) location.hash = '#/'; else home(); };
addEventListener('hashchange', route);
fetch('/api/apps').then(r => r.json()).then(c => { C = c; route(); }).catch(() => root.textContent = 'স্টোর লোড করা যায়নি।');
