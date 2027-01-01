// স্টোর হোম: খোঁজা + ক্যাটাগরি + অ্যাপ কার্ড। বিস্তারিত পেইজ সার্ভার-রেন্ডার করা (/a/<id>)।
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let C = null, cat = '', term = '';
const $ = id => document.getElementById(id), root = $('app');
const ROLE = { customer: 'গ্রাহক', agent: 'এজেন্ট', seller: 'বিক্রেতা/সেবাদাতা', admin: 'পরিচালক', member: 'সদস্য', all: '' };
const live = a => a.status === 'live';
const badge = a => { const s = a.security; if (!s || s.state === 'none') return a.platforms.web.url ? '<span class="chip">ওয়েব-অ্যাপ</span>' : ''; const g = s.label?.grade; return s.downloadable ? `<span class="chip g${esc(g)}" title="${esc(s.label?.label || '')}">✓ যাচাইকৃত · ${esc(g)}</span>` : `<span class="chip warn">${s.state === 'revoked' ? 'প্রত্যাহৃত' : 'যাচাই চলছে'}</span>`; };
const card = a => `<a class="card" href="/a/${esc(a.id)}"><img class="ic" src="${esc(a.icon)}" alt="" width="64" height="64" loading="lazy"><div class="cb"><h3>${esc(a.name)}</h3><p>${esc(a.tagline)}</p><small>${esc(a.category)}${ROLE[a.role] ? ' · ' + ROLE[a.role] : ''}${live(a) ? '' : ' · শীঘ্রই আসছে'}</small> ${live(a) ? badge(a) : ''}</div></a>`;
function home() {
  const t = term.toLowerCase();
  const list = C.apps.filter(a => (!cat || a.category === cat) && (!t || [a.name, a.tagline, a.category, ...(a.keywords || [])].join(' ').toLowerCase().includes(t)));
  root.innerHTML = `<div class="chips">${['', ...C.categories].map(c => `<button class="${c === cat ? 'on' : ''}" data-c="${esc(c)}">${c || 'সব'}</button>`).join('')}</div>
  <div class="grid">${list.map(card).join('') || '<p class="m">কিছু পাওয়া যায়নি।</p>'}</div>
  <p class="m trust">ℹ️ অ্যাপ পাওয়ার দুটি পথ: ১) যেকোনো অ্যাপ খুলে সরাসরি "নিরাপদে ইনস্টল"; ২) <a href="/a/zip-store">Zip Store</a> দিয়ে এক জায়গা থেকে (ঐচ্ছিক)।<br>🔒 এই স্টোরের প্রতিটি APK প্রকাশের আগে স্বয়ংক্রিয়ভাবে যাচাই হয় — <a href="/safety.html">কীভাবে?</a> · <a href="/privacy.html">গোপনীয়তা</a></p>`;
  root.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; home(); });
}
// পুরনো লিংক (#/app/<id>) → নতুন পেইজ; #/?c=ক্যাটাগরি
const old = location.hash.match(/^#\/app\/([\w-]+)/); if (old) location.replace('/a/' + old[1]);
const qc = location.hash.match(/^#\/\?c=(.+)$/); if (qc) cat = decodeURIComponent(qc[1]);
$('q').oninput = e => { term = e.target.value.trim(); if (C) home(); };
fetch('/api/apps').then(r => r.json()).then(c => { C = c; home(); }).catch(() => root.textContent = 'স্টোর লোড করা যায়নি।');
