// মার্কেটিং-বন্ধু লিস্টিং: বিবরণের স্কিমা যাচাই + সার্ভার-রেন্ডার করা অ্যাপ-পেইজ (SEO, ফেসবুক শেয়ার প্রিভিউ, JSON-LD)।
// কোনো বাহ্যিক স্ক্রিপ্ট/ফন্ট নেই; মোবাইল-ফার্স্ট; সব ব্যবহারকারীর লেখা escape করা।
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const lines = (v, n, max) => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map(x => str(x, max)).filter(Boolean).slice(0, n);
const httpsUrl = u => { u = str(u, 300); if (!u) return ''; try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
// "শিরোনাম | বর্ণনা" লাইন ↔ অবজেক্ট
const pairs = (v, n, a, b) => (Array.isArray(v) ? v.map(x => (x && typeof x === 'object' ? `${x.t ?? x.q ?? ''} | ${x.d ?? x.a ?? ''}` : String(x))) : String(v ?? '').split('\n')).map(l => { const i = l.indexOf('|'); return i < 0 ? null : [str(l.slice(0, i), a), str(l.slice(i + 1), b)]; }).filter(p => p && p[0] && p[1]).slice(0, n);
export const pairsToText = (arr, k1, k2) => (arr || []).map(x => `${x[k1]} | ${x[k2]}`).join('\n');

export const ROLE_NAMES = { customer: 'গ্রাহক', agent: 'এজেন্ট', seller: 'বিক্রেতা/সেবাদাতা', admin: 'পরিচালক', member: 'সদস্য', all: 'সবার জন্য' };

// অ্যাডমিন/ফ্যাক্টরির ইনপুট থেকে বিবরণ-ক্ষেত্র। ফেরত: { err:[], set:{…} }
export function parseListing(inp) {
  const err = [], set = {};
  if ('package' in inp) { const p = str(inp.package, 150); if (p && !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(p)) err.push('প্যাকেজ নাম সঠিক নয় (যেমন app.zipcart.shop)'); else set.package = p; }
  if ('declaredPermissions' in inp) { const l = lines(inp.declaredPermissions, 40, 100); if (l.some(x => !/^[A-Za-z0-9_.]+$/.test(x))) err.push('ঘোষিত অনুমতির নামে ভুল অক্ষর'); else set.declaredPermissions = l.map(x => (x.includes('.') ? x : 'android.permission.' + x)); }
  if ('declaredHosts' in inp) set.declaredHosts = lines(inp.declaredHosts, 20, 100).map(x => x.toLowerCase());
  if ('restrictedJustification' in inp) set.restrictedJustification = str(inp.restrictedJustification, 400);
  if ('highlights' in inp) set.highlights = pairs(inp.highlights, 6, 60, 200).map(([t, d]) => ({ t, d }));
  if ('howItWorks' in inp) set.howItWorks = lines(inp.howItWorks, 7, 160);
  if ('audience' in inp) set.audience = lines(inp.audience, 8, 100);
  if ('faq' in inp) set.faq = pairs(inp.faq, 8, 140, 500).map(([q, a]) => ({ q, a }));
  if ('keywords' in inp) set.keywords = lines(String(Array.isArray(inp.keywords) ? inp.keywords.join('\n') : inp.keywords).replace(/,/g, '\n'), 14, 30);
  for (const k of ['privacyUrl', 'supportUrl']) if (k in inp) { const u = httpsUrl(inp[k]); if (u === null) err.push(k + ' https হতে হবে'); else set[k] = u; }
  if ('vertical' in inp) { const v = str(inp.vertical, 30); if (v && !/^[a-z0-9-]+$/.test(v)) err.push('ভার্টিক্যাল আইডি ভুল'); else set.vertical = v; }
  if ('role' in inp) set.role = ROLE_NAMES[inp.role] ? inp.role : 'customer';
  if ('ageRating' in inp) set.ageRating = str(inp.ageRating, 30) || 'সবার জন্য';
  if ('priceNote' in inp) set.priceNote = str(inp.priceNote, 100);
  if ('minVersionCode' in inp) { const n = Number(inp.minVersionCode); set.minVersionCode = Number.isInteger(n) && n >= 0 ? n : 0; }
  if ('startUrl' in inp) { const u = httpsUrl(inp.startUrl); if (u === null) err.push('startUrl https হতে হবে'); else set.startUrl = u; }
  return { err, set };
}

const GRADE_TXT = { A: 'অতি নিরাপদ', B: 'নিরাপদ', C: 'সতর্কতা', D: 'ঝুঁকিপূর্ণ' };
const STATE_NOTE = {
  safe: 'এই ফাইল আমাদের স্বয়ংক্রিয় নিরাপত্তা-যাচাইয়ে উত্তীর্ণ।',
  approved: 'স্বয়ংক্রিয় যাচাইয়ে কিছু বিষয় ধরা পড়েছিল; স্টোর-অ্যাডমিন দেখে কারণসহ অনুমোদন দিয়েছেন।',
  review: 'নিরাপত্তা পর্যালোচনা চলছে — অনুমোদন না পেলে ডাউনলোড বন্ধ থাকে।',
  scanning: 'নিরাপত্তা যাচাই চলছে — একটু পরে দেখুন।',
  blocked: 'নিরাপত্তা যাচাইয়ে আটকেছে — এই ফাইল প্রকাশ করা হয়নি।',
  revoked: 'এই সংস্করণ প্রত্যাহার করা হয়েছে। ইনস্টল করা থাকলে মুছে ফেলুন।',
};
const fmtSize = n => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB';
const sevCls = { block: 'r', high: 'r', medium: 'y', low: 'g' };

function securityBox(a, sec) {
  if (!sec || sec.state === 'none') return `<section class="box" id="security"><h2>নিরাপত্তা</h2><p class="m">এই অ্যাপের জন্য এখনো APK নেই; ওয়েব-অ্যাপ হিসেবে ব্রাউজারের নিরাপত্তা-সুরক্ষায় চলে।</p></section>`;
  const l = sec.label; const note = STATE_NOTE[sec.state];
  let h = `<section class="box" id="security"><h2>নিরাপত্তা যাচাই</h2><p class="sec ${esc(sec.state)}"><b>${l ? esc(GRADE_TXT[l.grade] || '') + ' · গ্রেড ' + esc(l.grade) : ''}</b> — ${esc(note)}${sec.reason ? '<br>কারণ: ' + esc(sec.reason) : ''}</p>`;
  if (l) {
    const sg = l.signature;
    h += `<ul class="chk"><li class="${sg.verified ? 'ok' : 'no'}">${sg.verified ? 'সিগনেচার যাচাই হয়েছে: ফাইল সাইনের পর বদলায়নি' : 'সিগনেচার যাচাই করা যায়নি'}</li>
    <li class="${sg.debug ? 'no' : 'ok'}">${sg.debug ? 'পরীক্ষামূলক (ডিবাগ) কী দিয়ে সাইন করা' : 'নিজস্ব রিলিজ কী দিয়ে সাইন করা'}</li>
    <li class="${l.counts.high || l.counts.block ? 'no' : 'ok'}">${l.counts.high + l.counts.block ? (l.counts.high + l.counts.block) + 'টি গুরুতর বিষয় পাওয়া গেছে' : 'গুরুতর ঝুঁকি পাওয়া যায়নি'}</li>
    <li class="ok">লক্ষ্য Android API ${esc(l.targetSdk ?? '?')} · ন্যূনতম API ${esc(l.minSdk ?? '?')}</li></ul>`;
    h += `<details><summary>অ্যাপ কী কী অনুমতি চায় (${l.permissions.length})</summary><ul>${l.permissions.map(p => `<li${p.restricted ? ' class="warn"' : ''}>${esc(p.label)}${p.restricted ? ' <small>(সংবেদনশীল)</small>' : ''}</li>`).join('') || '<li>কোনো বিশেষ অনুমতি নয়</li>'}</ul></details>`;
    if (l.findings.length) h += `<details><summary>স্ক্যানের পর্যবেক্ষণ (${l.findings.length})</summary><ul>${l.findings.map(f => `<li class="${sevCls[f.sev] || ''}"><b>${esc(f.title)}</b>${f.detail ? '<br><small>' + esc(f.detail) + '</small>' : ''}</li>`).join('')}</ul></details>`;
    if (l.hosts.length) h += `<details><summary>যেসব সার্ভারের ঠিকানা কোডে আছে (${l.hosts.length})</summary><p class="m">${l.hosts.map(esc).join(', ')}</p></details>`;
    h += `<details><summary>নিজে যাচাই করুন (প্রযুক্তিগত)</summary><p>প্যাকেজ: <code>${esc(l.package)}</code> · versionCode ${esc(l.versionCode)}<br>SHA-256:<br><code>${esc(l.sha256)}</code><br>সাইনার সার্টিফিকেট SHA-256:<br><code>${esc(sg.signer || '—')}</code></p>
    <p class="m">কমান্ড: <code>sha256sum ${esc(a.id)}.apk</code> ও <code>apksigner verify --print-certs ${esc(a.id)}.apk</code> — ফল ওপরের সঙ্গে মিলতে হবে। স্টোরের স্বাক্ষরিত রিলিজ-তথ্য: <a href="/api/apps/${esc(a.id)}/release">/api/apps/${esc(a.id)}/release</a>।</p></details>
    <p class="m"><small>স্ক্যান: ${esc(String(l.scannedAt).slice(0, 10))} · ইঞ্জিন ${esc(l.engine)}${l.approved ? ' · অনুমোদন: ' + esc(String(l.approvedAt || '').slice(0, 10)) + (l.approvalNote ? ' — ' + esc(l.approvalNote) : '') : ''}</small></p>`;
  }
  return h + '</section>';
}

export function renderAppPage(a, { sec, origin, related = [], downloads = 0, abuseReasons = {} }) {
  const url = `${origin}/a/${a.id}`;
  const og = a.ogImage ? origin + '/' + a.ogImage : /\.(png|webp)$/.test(a.icon || '') ? origin + '/' + a.icon : origin + '/og-default.png';
  const title = `${a.name} — ${a.tagline || a.category} | ZipCart অ্যাপ স্টোর`;
  const desc = (a.description || a.tagline || '').replace(/\s+/g, ' ').slice(0, 200);
  const p = a.platforms, apk = p.android.apk, live = a.status === 'live' || a.status === 'unlisted', unlisted = a.status === 'unlisted';
  const dl = sec?.downloadable;
  const ld = { '@context': 'https://schema.org', '@type': 'MobileApplication', name: a.name, description: desc, applicationCategory: a.category, operatingSystem: 'ANDROID', softwareVersion: a.version, datePublished: a.updated, dateModified: a.updated, url, image: og, inLanguage: 'bn', author: { '@type': 'Organization', name: a.developer }, offers: { '@type': 'Offer', price: '0', priceCurrency: 'BDT' }, ...(a.keywords?.length ? { keywords: a.keywords.join(', ') } : {}) };
  const btn = [];
  if (live && apk && dl) btn.push(`<button class="btn" id="dl" data-id="${esc(a.id)}">⬇ নিরাপদে ইনস্টল (SHA-256 যাচাইসহ)</button>`);
  else if (live && apk) btn.push(`<button class="btn" disabled>ডাউনলোড আপাতত বন্ধ — ${esc(sec?.state === 'revoked' ? 'প্রত্যাহার' : sec?.state === 'blocked' ? 'নিরাপত্তায় আটকেছে' : 'নিরাপত্তা যাচাই চলছে')}</button>`);
  if (live && p.web.url) btn.push(`<a class="btn alt" id="web" data-id="${esc(a.id)}" href="${esc(p.web.url)}" rel="noopener">ওয়েবে খুলুন / হোম স্ক্রিনে যোগ করুন</a>`);
  if (live && p.ios.url) btn.push(`<a class="btn alt" href="${esc(p.ios.url)}" rel="noopener">iPhone-এ পান</a>`);
  if (!btn.length) btn.push('<p class="m">এই অ্যাপ শীঘ্রই আসছে।</p>');
  const shots = (a.screenshots || []).map(s => `<img src="/${esc(s.src)}" alt="${esc(s.caption || a.name + ' স্ক্রিনশট')}" loading="lazy" width="200" height="400">`).join('');
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="${esc(a.color)}">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(url)}">${unlisted ? '<meta name="robots" content="noindex,nofollow">' : ''}
${a.keywords?.length ? `<meta name="keywords" content="${esc(a.keywords.join(', '))}">` : ''}
<meta property="og:type" content="website"><meta property="og:site_name" content="ZipCart অ্যাপ স্টোর"><meta property="og:title" content="${esc(a.name + ' — ' + (a.tagline || ''))}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(og)}"><meta property="og:locale" content="bn_BD">
<meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/${esc(a.icon)}"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/page.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script></head><body>
<header><h1><a href="/">🛍️ ZipCart অ্যাপ স্টোর</a></h1></header><main class="ap" style="--ac:${esc(a.color)}">
<nav class="crumb"><a href="/">সব অ্যাপ</a> › <a href="/#/?c=${encodeURIComponent(a.category)}">${esc(a.category)}</a> › ${esc(a.name)}</nav>
<section class="hero"><img class="ic xl" src="/${esc(a.icon)}" alt="${esc(a.name)} আইকন" width="112" height="112"><div><h2>${esc(a.name)}</h2><p class="tl">${esc(a.tagline)}</p><p class="m">${esc(a.developer)} · ${esc(a.category)}${a.role && a.role !== 'all' ? ' · ' + esc(ROLE_NAMES[a.role] || '') + ' অ্যাপ' : ''}</p>
<ul class="facts"><li><b>${esc(a.priceNote || 'বিনামূল্যে')}</b><small>মূল্য</small></li><li><b>${esc(a.ageRating || 'সবার জন্য')}</b><small>বয়স</small></li><li><b>${apk ? esc(p.android.size || '—') : 'ওয়েব'}</b><small>আকার</small></li><li><b>${esc(a.version)}</b><small>সংস্করণ</small></li>${downloads ? `<li><b>${downloads}+</b><small>বার নেওয়া</small></li>` : ''}${sec?.label ? `<li class="gr g${esc(sec.label.grade)}"><b>${esc(sec.label.grade)}</b><small>নিরাপত্তা গ্রেড</small></li>` : ''}</ul></div></section>
<div class="row" id="actions">${btn.join('')}</div><div id="dlstatus" class="m" role="status" aria-live="polite"></div>
${live && apk && dl && a.id !== 'zip-store' ? `<div id="push" data-id="${esc(a.id)}" hidden></div>` : ''}
${shots ? `<section><h2>স্ক্রিনশট</h2><div class="shots">${shots}</div></section>` : ''}
<section class="box"><h2>এই অ্যাপ সম্পর্কে</h2><p class="pre">${esc(a.description)}</p>${(a.roles || []).length ? `<p>${a.roles.map(r => `<span class="tag">${esc(r)}</span>`).join('')}</p>` : ''}</section>
${(a.highlights || []).length ? `<section><h2>কেন এই অ্যাপ?</h2><div class="hl">${a.highlights.map(h => `<div class="box"><b>${esc(h.t)}</b><p>${esc(h.d)}</p></div>`).join('')}</div></section>` : ''}
${(a.features || []).length ? `<section class="box"><h2>মূল ফিচার</h2><ul>${a.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul></section>` : ''}
${(a.audience || []).length ? `<section class="box"><h2>কাদের জন্য</h2><ul>${a.audience.map(f => `<li>${esc(f)}</li>`).join('')}</ul></section>` : ''}
${(a.howItWorks || []).length ? `<section class="box"><h2>শুরু করবেন যেভাবে</h2><ol>${a.howItWorks.map(f => `<li>${esc(f)}</li>`).join('')}</ol></section>` : ''}
${securityBox(a, sec)}
${a.id === 'zip-store' ? '<section class="box"><h2>অ্যাপ পাওয়ার দুটি পথ</h2><ol><li><b>সরাসরি ইনস্টল (সহজ, সবার জন্য):</b> <a href="/">সব অ্যাপ</a> থেকে যেকোনো অ্যাপের পেইজে গিয়ে "নিরাপদে ইনস্টল" চাপুন। Zip Store লাগে না; ফাইলের SHA-256 ও স্বাক্ষর একইভাবে মেলানো হয়।</li><li><b>Zip Store দিয়ে:</b> এক জায়গা থেকে সব অ্যাপ ইনস্টল, হালনাগাদ ও মুছে ফেলা যায়। এটি অন্য অ্যাপ ইনস্টল করে, তাই Play Protect এতে বেশি কড়া সতর্কতা দিতে পারে। "ক্ষতিকর — ব্লক" এলে এটি ইনস্টল করবেন না; সরাসরি ইনস্টল পথটি ব্যবহার করুন।</li></ol></section>' : ''}
<section class="box"><h2>Play Protect সম্পর্কে সৎ কথা</h2><p class="m">এই অ্যাপ প্রতিটি ফাইলের SHA-256 ও স্বাক্ষর যাচাই করে দেয়। তবে Google Play-র বাইরের নতুন অ্যাপে Play Protect প্রায়ই সতর্কতা দেয়, কারণ নতুন স্বাক্ষরের "সুনাম" জমতে সময় লাগে। আমরা সতর্কতা এড়ানোর পরামর্শ দিই না; রিপোর্ট দেখে আপনি নিজে ঠিক করুন।</p></section>
<section class="box"><h2>কীভাবে ইনস্টল করবেন</h2><ol><li>"নিরাপদে ইনস্টল" চাপুন — ফাইল নামার পর আমরা SHA-256 মিলিয়ে দেখি; না মিললে ফাইল দিই না।</li><li>নামা ফাইলটি খুলুন। ফোন "অজানা উৎস" অনুমতি চাইলে শুধু আপনার ব্রাউজারকে অনুমতি দিন।</li><li>Google Play Protect "অচেনা অ্যাপ" সতর্কতা দেখাতে পারে, কারণ অ্যাপটি Google Play-র বাইরে। এই পেইজের নিরাপত্তা-রিপোর্ট দেখে নিজে সিদ্ধান্ত নিন। যদি "ক্ষতিকর (Harmful) — ব্লক" লেখা আসে, ইনস্টল করবেন না; আমাদের জানান।</li><li>ইনস্টলের পর অনুমতি-অনুরোধে শুধু যা দরকার তাই দিন।</li></ol><p class="m"><small>iPhone: Safari → শেয়ার → "হোম স্ক্রিনে যোগ করুন" (ওয়েব-অ্যাপ)।</small></p></section>
${(a.faq || []).length ? `<section class="box"><h2>প্রশ্ন ও উত্তর</h2>${a.faq.map(q => `<details><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join('')}</section>` : ''}
<section class="box"><h2>নতুন কী</h2>${(a.changelog || []).slice(0, 6).map(c => `<p><b>${esc(c.version)}</b> <small>${esc(c.date)}</small><br>${esc(c.notes)}</p>`).join('') || '<p class="m">—</p>'}</section>
${related.length ? `<section><h2>একই পরিবারের আরও অ্যাপ</h2><div class="grid">${related.map(r => `<a class="card" href="/a/${esc(r.id)}"><img class="ic" src="/${esc(r.icon)}" alt="" width="64" height="64" loading="lazy"><div><h3>${esc(r.name)}</h3><p>${esc(r.tagline)}</p><small>${esc(ROLE_NAMES[r.role] || r.category)}</small></div></a>`).join('')}</div></section>` : ''}
<section class="box"><h2>তথ্য ও যোগাযোগ</h2><p class="m">ডেভেলপার: ${esc(a.developer)}${a.privacyUrl ? ` · <a href="${esc(a.privacyUrl)}" rel="noopener">গোপনীয়তা নীতি</a>` : ''}${a.supportUrl ? ` · <a href="${esc(a.supportUrl)}" rel="noopener">সহায়তা</a>` : ''}<br>হালনাগাদ: ${esc(a.updated)}</p>
<details id="rep"><summary>এই অ্যাপ নিয়ে অভিযোগ জানান</summary><form id="repf"><label>কারণ</label><select name="reason">${Object.entries(abuseReasons).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select><label>বিস্তারিত (ঐচ্ছিক)</label><textarea name="note" maxlength="300"></textarea><button class="btn sm">পাঠান</button> <span id="repmsg" class="m"></span></form></details></section>
</main><footer class="ft">ZipCart অ্যাপ স্টোর · প্রতিটি APK প্রকাশের আগে স্বয়ংক্রিয়ভাবে যাচাই হয় · <a href="/safety.html">আমরা কীভাবে যাচাই করি</a> · <a href="/privacy.html">গোপনীয়তা</a></footer>
<script src="/app-page.js" defer></script></body></html>`;
}

export function renderSitemap(origin, apps) {
  const u = [`<url><loc>${esc(origin)}/</loc></url>`, `<url><loc>${esc(origin)}/safety.html</loc></url>`, ...apps.map(a => `<url><loc>${esc(origin)}/a/${esc(a.id)}</loc><lastmod>${esc(a.updated)}</lastmod></url>`)];
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${u.join('')}</urlset>`;
}
