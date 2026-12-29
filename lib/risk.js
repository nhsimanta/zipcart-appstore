// ঝুঁকি-নীতি: scan facts + নীতি (policy) → রায় (safe | review | blocked), স্কোর (০ সেরা … ১০০ সবচেয়ে খারাপ), বাংলা কারণ।
// নিয়ম: যা ব্যবহারকারীর টাকা/ফোনের জন্য বিপজ্জনক তা "block"; যা মানুষের চোখে দেখা দরকার তা "review"।

// প্রতিটি অনুমতি: [বাংলা নাম, ঝুঁকি-পয়েন্ট, restricted?]
export const PERMS = {
  'android.permission.INTERNET': ['ইন্টারনেট ব্যবহার', 0],
  'android.permission.ACCESS_NETWORK_STATE': ['নেটওয়ার্ক অবস্থা দেখা', 0],
  'android.permission.VIBRATE': ['কম্পন', 0],
  'android.permission.WAKE_LOCK': ['ফোন জাগিয়ে রাখা', 1],
  'android.permission.POST_NOTIFICATIONS': ['নোটিফিকেশন পাঠানো', 1],
  'android.permission.USE_BIOMETRIC': ['আঙুলের ছাপ/মুখ দিয়ে লগইন', 0],
  'android.permission.USE_FINGERPRINT': ['আঙুলের ছাপ', 0],
  'android.permission.RECEIVE_BOOT_COMPLETED': ['ফোন চালুর পর নিজে চালু হওয়া', 3],
  'android.permission.FOREGROUND_SERVICE': ['ব্যাকগ্রাউন্ডে কাজ চালানো', 1],
  'android.permission.FOREGROUND_SERVICE_LOCATION': ['নোটিফিকেশনসহ পেছনে অবস্থান-সেবা চালানো', 3],
  'android.permission.SCHEDULE_EXACT_ALARM': ['নির্দিষ্ট সময়ে অ্যালার্ম', 2],
  'android.permission.CAMERA': ['ক্যামেরা', 4],
  'android.permission.RECORD_AUDIO': ['মাইক্রোফোন (রেকর্ড)', 8],
  'android.permission.ACCESS_COARSE_LOCATION': ['আনুমানিক অবস্থান', 3],
  'android.permission.ACCESS_FINE_LOCATION': ['সঠিক অবস্থান (GPS)', 6],
  'android.permission.ACCESS_BACKGROUND_LOCATION': ['পেছনে চলা অবস্থায়ও অবস্থান', 15, true],
  'android.permission.READ_EXTERNAL_STORAGE': ['ফোনের ফাইল পড়া', 4],
  'android.permission.WRITE_EXTERNAL_STORAGE': ['ফোনে ফাইল লেখা', 4],
  'android.permission.READ_MEDIA_IMAGES': ['ছবি পড়া', 4],
  'android.permission.READ_MEDIA_VIDEO': ['ভিডিও পড়া', 4],
  'android.permission.READ_MEDIA_AUDIO': ['অডিও পড়া', 4],
  'android.permission.MANAGE_EXTERNAL_STORAGE': ['ফোনের সব ফাইলে প্রবেশ', 22, true],
  'android.permission.READ_CONTACTS': ['কন্টাক্ট পড়া', 12],
  'android.permission.WRITE_CONTACTS': ['কন্টাক্ট বদলানো', 12],
  'android.permission.READ_PHONE_STATE': ['ফোনের পরিচয়/অবস্থা পড়া', 10],
  'android.permission.READ_PHONE_NUMBERS': ['ফোন নম্বর পড়া', 10],
  'android.permission.CALL_PHONE': ['সরাসরি কল করা', 10],
  'android.permission.READ_CALENDAR': ['ক্যালেন্ডার পড়া', 8],
  'android.permission.BODY_SENSORS': ['শরীরের সেন্সর', 8],
  'android.permission.ACTIVITY_RECOGNITION': ['হাঁটা/চলাফেরা চেনা', 4],
  'android.permission.BLUETOOTH_CONNECT': ['ব্লুটুথ সংযোগ', 3],
  'android.permission.BLUETOOTH_SCAN': ['কাছের ব্লুটুথ ডিভাইস খোঁজা', 3],
  'android.permission.BLUETOOTH_ADVERTISE': ['কাছের ফোনে ব্লুটুথ সংকেত পাঠানো', 3],
  'android.permission.BLUETOOTH': ['ব্লুটুথ (পুরনো Android)', 2],
  'android.permission.BLUETOOTH_ADMIN': ['ব্লুটুথ চালু/খোঁজা (পুরনো Android)', 2],
  'android.permission.NFC': ['NFC', 2],
  'android.permission.READ_SMS': ['এসএমএস পড়া', 25, true],
  'android.permission.RECEIVE_SMS': ['এসএমএস আসা ধরা', 25, true],
  'android.permission.SEND_SMS': ['এসএমএস পাঠানো (খরচ হতে পারে)', 25, true],
  'android.permission.RECEIVE_MMS': ['এমএমএস ধরা', 20, true],
  'android.permission.READ_CALL_LOG': ['কল তালিকা পড়া', 25, true],
  'android.permission.WRITE_CALL_LOG': ['কল তালিকা বদলানো', 25, true],
  'android.permission.PROCESS_OUTGOING_CALLS': ['যাওয়া কল দেখা/বদলানো', 25, true],
  'android.permission.BIND_ACCESSIBILITY_SERVICE': ['স্ক্রিনের সব কিছু দেখা ও চাপা (অ্যাক্সেসিবিলিটি)', 35, true],
  'android.permission.BIND_DEVICE_ADMIN': ['ফোনের অ্যাডমিন নিয়ন্ত্রণ', 35, true],
  'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE': ['অন্য অ্যাপের নোটিফিকেশন পড়া', 25, true],
  'android.permission.REQUEST_INSTALL_PACKAGES': ['অন্য অ্যাপ ইনস্টলের অনুরোধ', 25, true],
  'android.permission.REQUEST_DELETE_PACKAGES': ['অ্যাপ মুছে ফেলার অনুরোধ', 15, true],
  'android.permission.INSTALL_PACKAGES': ['নিজে নিজে অ্যাপ ইনস্টল', 40, true],
  'android.permission.SYSTEM_ALERT_WINDOW': ['অন্য অ্যাপের ওপর ভেসে থাকা', 18, true],
  'android.permission.QUERY_ALL_PACKAGES': ['ফোনের সব অ্যাপের তালিকা দেখা', 15, true],
  'android.permission.WRITE_SETTINGS': ['ফোনের সেটিং বদলানো', 12],
  'android.permission.WRITE_SECURE_SETTINGS': ['নিরাপত্তা সেটিং বদলানো', 40, true],
  'android.permission.DISABLE_KEYGUARD': ['লক স্ক্রিন বন্ধ', 15],
  'android.permission.GET_ACCOUNTS': ['ফোনের অ্যাকাউন্ট তালিকা', 8],
};
const permInfo = n => PERMS[n] || (n.startsWith('android.permission.') || n.startsWith('com.android.') ? ['অন্য সিস্টেম অনুমতি (' + n.split('.').pop() + ')', 6] : null);

const SEV_ORDER = { block: 5, high: 4, medium: 3, low: 2, info: 1 };
const F = (id, sev, points, title, detail, extra = {}) => ({ id, sev, points, title, detail, ...extra });

export const LABELS = { safe: 'নিরাপদ — যাচাই সম্পন্ন', review: 'পর্যালোচনা দরকার', blocked: 'ঝুঁকিপূর্ণ — প্রকাশ বন্ধ' };

/**
 * policy: {
 *  declared: { package?, permissions?: string[], restrictedJustification?: string, hosts?: string[] },
 *  allowedPackagePrefixes?: string[], pinnedSigners?: string[] (sha256), prevVersionCode?: number,
 *  blocklist?: { sha256?: string[], signers?: string[] }, strictHosts?: boolean
 * }
 */
export function assess(facts, policy = {}) {
  const fnd = []; const d = policy.declared || {};
  if (facts.fatal) {
    fnd.push(F('scan-failed', 'block', 100, 'ফাইল যাচাই করা যায়নি', (facts.errors || []).join('; ') || 'APK ফাইলটি পড়া যায়নি।'));
    return finish(facts, fnd, []);
  }
  const bl = policy.blocklist || {};
  if ((bl.sha256 || []).includes(facts.sha256)) fnd.push(F('blocklisted', 'block', 100, 'এই ফাইল কালো তালিকায়', 'Super Admin এই ফাইলটি আগেই নিষিদ্ধ করেছেন।'));

  // ----- ফাইল-কাঠামো -----
  for (const a of facts.zip.anomalies) {
    if (typeof a === 'string') { fnd.push(F('zip-anomaly', 'medium', 10, 'ZIP কাঠামোয় অসঙ্গতি', a)); continue; }
    if (a.id === 'zip-slip') fnd.push(F('zip-slip', 'block', 100, 'বিপজ্জনক ফাইল-পথ', `"${a.name}" — ফাইল অন্য জায়গায় লেখার কৌশল (zip-slip)।`));
    else if (a.id === 'dup-name') fnd.push(F('dup-name', 'block', 100, 'একই নামের দুই ফাইল', `"${a.name}" দুইবার আছে — সিগনেচার ফাঁকি দেওয়ার পরিচিত কৌশল।`));
    else if (a.id === 'bomb') fnd.push(F('bomb', 'block', 100, 'জিপ-বোমার সন্দেহ', `"${a.name}" খোলার পর ${a.ratio} গুণ বড় হয়।`));
    else if (a.id === 'encrypted-entry') fnd.push(F('encrypted-entry', 'high', 25, 'পাসওয়ার্ড-দেওয়া ফাইল ভেতরে', `"${a.name}" এনক্রিপ্টেড — স্ক্যান করা যায়নি।`));
    else if (a.id === 'odd-method') fnd.push(F('odd-method', 'medium', 8, 'অস্বাভাবিক কম্প্রেশন', `"${a.name}"`));
  }
  if (facts.zip.uncompressed > 2.5 * 1073741824) fnd.push(F('huge', 'block', 100, 'খোলার পর অতি বিশাল', 'প্যাকেজ খুললে ২.৫ GB-র বেশি হয়।'));

  // ----- সিগনেচার -----
  const sg = facts.signing; const m = facts.manifest;
  if (sg.verified === false) fnd.push(F('sig-invalid', 'block', 100, 'সিগনেচার অবৈধ বা অনুপস্থিত', (sg.errors || []).join('; ') + ' — ফাইলটি সাইনের পরে বদলানো হতে পারে।'));
  else if (sg.verified === null) fnd.push(F('sig-v1-only', 'high', 20, 'শুধু পুরনো (v1) সিগনেচার', 'আধুনিক v2/v3 সিগনেচার নেই; পুরো ফাইলের অখণ্ডতা প্রমাণ করা যায় না।'));
  if (sg.signers.length > 1) fnd.push(F('multi-signer', 'medium', 10, 'একাধিক সাইনার', `${sg.signers.length}টি সার্টিফিকেট।`));
  for (const s of sg.signers) {
    if (s.debug) fnd.push(F('debug-signed', 'high', 30, 'ডিবাগ কী দিয়ে সাইন করা', 'এই কী যে কোনো ডেভেলপারের কম্পিউটারে থাকে; নকল অ্যাপ বানিয়ে একই পরিচয় দেওয়া সম্ভব এবং এই কী পাল্টালে আপডেট ইনস্টল হয় না। নিজস্ব রিলিজ কী দিয়ে সাইন করুন।'));
    if (s.keyType === 'rsa' && s.keyBits && s.keyBits < 2048) fnd.push(F('weak-key', 'medium', 15, 'দুর্বল সাইনিং কী', `RSA ${s.keyBits}-bit।`));
    if (new Date(s.validTo) < new Date()) fnd.push(F('cert-expired', 'low', 3, 'সাইনিং সার্টিফিকেটের মেয়াদ শেষ', s.validTo));
  }
  const fps = sg.signers.map(s => s.sha256);
  if ((bl.signers || []).some(x => fps.includes(x))) fnd.push(F('signer-blocklisted', 'block', 100, 'সাইনার কালো তালিকায়', 'এই কী দিয়ে সাইন করা অ্যাপ নিষিদ্ধ।'));
  if ((policy.pinnedSigners || []).length && !fps.some(x => policy.pinnedSigners.includes(x))) fnd.push(F('signer-changed', 'block', 100, 'সাইনার বদলে গেছে', 'এই অ্যাপের আগের সংস্করণ অন্য কী দিয়ে সাইন করা। ফোনে আপডেট ইনস্টল হবে না, আর এটি নকল অ্যাপ হতে পারে।'));

  // ----- ম্যানিফেস্ট -----
  if (m.app.debuggable) fnd.push(F('debuggable', 'block', 100, 'ডিবাগ-মোড চালু', 'debuggable=true — অন্য কেউ অ্যাপের ভেতরের তথ্য পড়তে পারে।'));
  if (m.app.testOnly) fnd.push(F('test-only', 'block', 100, 'টেস্ট-অনলি অ্যাপ', 'android:testOnly=true'));
  if (d.package && m.package !== d.package) fnd.push(F('package-mismatch', 'block', 100, 'প্যাকেজ নাম মেলেনি', `ঘোষিত ${d.package}, আসলে ${m.package}।`));
  else if (!d.package && policy.allowedPackagePrefixes?.length && !policy.allowedPackagePrefixes.some(p => m.package?.startsWith(p))) fnd.push(F('package-not-allowed', 'high', 20, 'অনুমোদিত প্যাকেজ-পরিচয় নয়', `${m.package} — অনুমোদিত উপসর্গ: ${policy.allowedPackagePrefixes.join(', ')}`));
  if (policy.prevVersionCode != null && Number(m.versionCode) < policy.prevVersionCode) fnd.push(F('downgrade', 'block', 100, 'পুরনো সংস্করণে ফেরা', `versionCode ${m.versionCode} < আগের ${policy.prevVersionCode}।`));
  const tsdk = Number(m.targetSdk || 0), msdk = Number(m.minSdk || 0);
  if (tsdk && tsdk < 30) fnd.push(F('target-sdk-old', 'high', 20, 'অনেক পুরনো Android-এর জন্য বানানো', `targetSdk ${tsdk} — আধুনিক Android-এর নিরাপত্তা-সুরক্ষা এড়িয়ে চলে।`));
  else if (tsdk && tsdk < 34) fnd.push(F('target-sdk-old', 'medium', 10, 'পুরনো target SDK', `targetSdk ${tsdk}; ৩৪+ ভালো।`));
  else if (tsdk && tsdk < 35) fnd.push(F('target-sdk-old', 'low', 2, 'target SDK একটু পুরনো', `targetSdk ${tsdk}`));
  if (msdk && msdk < 23) fnd.push(F('min-sdk-low', 'low', 3, 'খুব পুরনো ফোনও সমর্থিত', `minSdk ${msdk} — পুরনো Android-এ নিরাপত্তা দুর্বল।`));
  if (m.app.cleartext === true) fnd.push(F('cleartext', 'medium', 15, 'সাধারণ (এনক্রিপ্ট-না-করা) ইন্টারনেট অনুমোদিত', 'usesCleartextTraffic=true — পথে কেউ তথ্য দেখতে বা বদলাতে পারে।'));
  else if (m.app.cleartext === undefined && tsdk && tsdk < 28) fnd.push(F('cleartext', 'medium', 10, 'পুরনো target-এ ডিফল্টে cleartext চালু', ''));
  if (m.app.allowBackup !== false) fnd.push(F('backup', 'low', 4, 'ব্যাকআপে অ্যাপের তথ্য বেরোতে পারে', 'allowBackup বন্ধ করা ভালো।'));
  if (m.app.requestLegacyExternalStorage) fnd.push(F('legacy-storage', 'low', 3, 'পুরনো স্টোরেজ-মোড', ''));
  const nc = facts.netConfig;
  if (nc.cleartextBase === true) fnd.push(F('netcfg-cleartext', 'medium', 12, 'নেটওয়ার্ক-কনফিগে cleartext অনুমোদিত', ''));
  if (nc.userCerts) fnd.push(F('netcfg-usercerts', 'medium', 12, 'ব্যবহারকারীর যোগ-করা সার্টিফিকেটে আস্থা', 'নেটওয়ার্ক আড়ি পাতার ঝুঁকি বাড়ায়।'));

  // এক্সপোর্টেড কম্পোনেন্ট (অন্য অ্যাপ থেকে ডাকা যায়)
  let expPts = 0;
  for (const c of m.components) {
    if (!c.exported || c.launcher || c.permission) continue;
    const prov = c.kind === 'provider', pts = prov ? 15 : c.kind === 'activity' || c.kind === 'activity-alias' ? (c.browsable ? 0 : 3) : 6;
    if (!pts || expPts >= 30) continue; expPts += pts;
    fnd.push(F('exported-' + c.kind, prov ? 'high' : 'medium', pts, `অন্য অ্যাপ থেকে ডাকা যায় (${c.kind})`, `${c.name} — সুরক্ষা-অনুমতি ছাড়া উন্মুক্ত।`));
  }

  // ----- অনুমতি -----
  const declaredSet = d.permissions ? new Set(d.permissions) : null; const ownNs = new Set([m.package]);
  const permsView = []; let restricted = [], undeclared = [];
  for (const p of [...new Set(m.permissions)]) {
    if (p.startsWith(m.package + '.')) continue; // নিজস্ব
    const info = permInfo(p); const [label, pts, rest] = info || ['অজানা অনুমতি (' + p + ')', 8];
    const isDeclared = declaredSet ? declaredSet.has(p) : null;
    permsView.push({ name: p, label, points: pts, restricted: !!rest, declared: isDeclared });
    if (rest) restricted.push(p);
    if (declaredSet && !isDeclared && pts > 0) undeclared.push(p);
    const eff = isDeclared ? Math.ceil(pts / 2) : pts;
    if (eff > 0) fnd.push(F('perm:' + p, rest && !isDeclared ? 'high' : pts >= 8 ? 'medium' : 'low', eff, `অনুমতি: ${label}`, rest ? 'সীমিত-ব্যবহারের অনুমতি (restricted)।' : '', { permission: p }));
  }
  if (undeclared.length) fnd.push(F('undeclared-perm', 'high', Math.min(30, 10 * undeclared.length), 'ঘোষণার বাইরের অনুমতি', 'ঘোষিত তালিকার বাইরে: ' + undeclared.map(x => x.split('.').pop()).join(', ')));
  if (restricted.length && !d.restrictedJustification) fnd.push(F('restricted-unjustified', 'high', 15, 'সীমিত-ব্যবহারের অনুমতির কারণ লেখা নেই', restricted.map(x => x.split('.').pop()).join(', ') + ' — কেন দরকার তা অ্যাপের ঘোষণায় লিখতে হবে।'));
  permsView.sort((a, b) => b.points - a.points);

  // ----- কোডে সংকেত -----
  const fl = facts.dex.flags; const has = p => m.permissions.includes('android.permission.' + p);
  if (fl['dyn-code']) fnd.push(F('dyn-code', 'high', 25, 'চলার সময় বাড়তি কোড লোড করতে পারে', 'DexClassLoader — নিরীক্ষার পরেও অন্য কোড ঢুকতে পারে।'));
  if (fl.su) fnd.push(F('root-strings', 'medium', 12, 'রুট (su) সংক্রান্ত কোড', 'রুট-শনাক্তকরণ বা রুট-ব্যবহার — যাচাই দরকার।'));
  if (fl.exec) fnd.push(F('exec', 'low', 5, 'কমান্ড চালানোর কোড (Runtime.exec)', ''));
  if (fl['trust-all']) fnd.push(F('trust-all', 'high', 25, 'সার্ভারের পরিচয় যাচাই এড়ানোর কোড', 'ALLOW_ALL_HOSTNAME_VERIFIER।'));
  if (fl['webview-file-access']) fnd.push(F('webview-file-access', 'medium', 10, 'WebView-তে ফাইল-প্রবেশ খোলা', ''));
  if (fl['webview-js-bridge']) fnd.push(F('webview-js-bridge', 'low', 5, 'WebView ↔ অ্যাপ জাভাস্ক্রিপ্ট সেতু', 'ওয়েব-পেইজ অ্যাপের ফাংশন ডাকতে পারে; শুধু নিজস্ব সাইটে সীমিত থাকলে ঠিক।'));
  if (fl['device-id']) fnd.push(F('device-id', 'medium', 8, 'ডিভাইস-আইডি (IMEI) পড়ার কোড', ''));
  if (fl.accessibility && has('BIND_ACCESSIBILITY_SERVICE')) fnd.push(F('accessibility-code', 'high', 20, 'অ্যাক্সেসিবিলিটি সেবা বাস্তবায়িত', 'স্ক্রিনের লেখা পড়া ও চাপা সম্ভব — ব্যাংকিং-ট্রোজানের পরিচিত পথ।'));
  if (fl.installer && has('REQUEST_INSTALL_PACKAGES')) fnd.push(F('installer-code', 'high', 20, 'অন্য অ্যাপ ইনস্টলের কোড', ''));
  if (fl['sms-api'] && !has('READ_SMS') && !has('RECEIVE_SMS') && !has('SEND_SMS')) fnd.push(F('sms-api-noperm', 'info', 0, 'এসএমএস লাইব্রেরি আছে কিন্তু অনুমতি নেই', ''));
  const hp = facts.dex.http;
  if (hp.length) fnd.push(F('http-urls', 'medium', 8, 'এনক্রিপ্ট-না-করা (http://) ঠিকানা কোডে', hp.slice(0, 6).join(', ')));
  if (policy.strictHosts && d.hosts) {
    const ok = h => d.hosts.some(x => h === x || h.endsWith('.' + x));
    const bad = facts.dex.https.filter(h => !ok(h));
    if (bad.length) fnd.push(F('hosts-undeclared', 'medium', 8, 'ঘোষণার বাইরের সার্ভারের ঠিকানা', bad.slice(0, 8).join(', ')));
  }
  for (const e of facts.embedded) {
    if (e.kind === 'nested-zip') fnd.push(F('hidden-apk', 'high', 30, 'ভেতরে লুকানো প্যাকেজ/আর্কাইভ', e.name));
    else if (e.kind === 'dex') fnd.push(F('hidden-dex', 'high', 30, 'ভেতরে লুকানো কোড-ফাইল (dex)', e.name));
    else if (e.kind === 'elf') fnd.push(F('hidden-elf', 'high', 25, 'ভেতরে লুকানো এক্সিকিউটেবল (ELF)', e.name));
    else if (e.kind === 'script') fnd.push(F('hidden-script', 'medium', 10, 'ভেতরে শেল-স্ক্রিপ্ট', e.name));
  }

  // ----- ওয়েব-মোড়ক অ্যাপের নিয়ম -----
  if (facts.wrapper?.config) {
    const c = facts.wrapper.config, s = c.server || {};
    if (s.url && !/^https:\/\//i.test(s.url)) fnd.push(F('wrapper-http', 'block', 100, 'মোড়ক অ্যাপ http সাইট খোলে', s.url));
    if (s.cleartext === true) fnd.push(F('wrapper-cleartext', 'block', 100, 'মোড়ক অ্যাপে cleartext চালু', ''));
    const nav = [...(s.allowNavigation || c.allowNavigation || [])];
    if (nav.includes('*')) fnd.push(F('wrapper-open-nav', 'high', 25, 'মোড়ক অ্যাপ যে কোনো সাইটে যেতে পারে', 'allowNavigation=*'));
  }
  if (!facts.nativeAbis.length || facts.nativeAbis.includes('arm64-v8a') || !facts.nativeAbis.includes('armeabi-v7a')) { /* ঠিক */ } else fnd.push(F('abi-32', 'low', 3, 'শুধু ৩২-বিট নেটিভ কোড', ''));

  return finish(facts, fnd, permsView, restricted, !!d.restrictedJustification);
}

function finish(facts, fnd, permsView, restricted = [], justified = false) {
  const merged = []; const seen = new Set();
  for (const f of fnd) { if (seen.has(f.id + f.detail)) continue; seen.add(f.id + f.detail); merged.push(f); }
  merged.sort((a, b) => SEV_ORDER[b.sev] - SEV_ORDER[a.sev] || b.points - a.points);
  const score = Math.min(100, merged.reduce((s, f) => s + f.points, 0));
  let verdict = 'safe';
  if (merged.some(f => f.sev === 'block')) verdict = 'blocked';
  else if (merged.some(f => f.sev === 'high') || score >= 30 || restricted.length) verdict = 'review';
  const grade = verdict === 'blocked' ? 'D' : score < 10 ? 'A' : score < 30 ? 'B' : score < 60 ? 'C' : 'D';
  const top = merged.filter(f => SEV_ORDER[f.sev] >= 3).slice(0, 3).map(f => f.title);
  const summary = verdict === 'safe' ? 'কোনো গুরুতর ঝুঁকি পাওয়া যায়নি।' : 'প্রধান কারণ: ' + (top.join('; ') || 'ছোটখাটো সতর্কতা');
  return {
    verdict, label: LABELS[verdict], score, grade, summary, findings: merged, permissions: permsView,
    counts: { block: merged.filter(f => f.sev === 'block').length, high: merged.filter(f => f.sev === 'high').length, medium: merged.filter(f => f.sev === 'medium').length, low: merged.filter(f => f.sev === 'low').length },
    facts: pickFacts(facts),
  };
}

// রিপোর্টে যা রাখি (ছোট; পাবলিক অংশ আলাদা করা হয় publicLabel-এ)
function pickFacts(f) {
  const m = f.manifest || {};
  return {
    sha256: f.sha256, size: f.size, scannedAt: f.scannedAt, engine: f.engine, package: m.package, versionCode: m.versionCode, versionName: m.versionName, minSdk: m.minSdk, targetSdk: m.targetSdk,
    signing: f.signing ? { schemes: f.signing.schemes, verified: f.signing.verified, signers: f.signing.signers, errors: f.signing.errors } : null,
    hosts: f.dex?.https || [], httpHosts: f.dex?.http || [], abis: f.nativeAbis || [], entries: f.zip?.entries, dexFlags: f.dex?.flags || {},
    exported: (m.components || []).filter(c => c.exported && !c.launcher).length,
  };
}

// জনসমক্ষে দেখানোর "নিরাপত্তা লেবেল" (প্রযুক্তিগত গোপন কিছু নেই)
export function publicLabel(rep, approval) {
  if (!rep) return null;
  const f = rep.facts;
  return {
    verdict: rep.verdict, label: rep.label, grade: rep.grade, score: rep.score, summary: rep.summary,
    approved: !!approval, approvedAt: approval?.at, approvalNote: approval?.note,
    scannedAt: f.scannedAt, engine: f.engine, sha256: f.sha256, size: f.size, package: f.package, versionCode: f.versionCode, versionName: f.versionName, targetSdk: f.targetSdk, minSdk: f.minSdk,
    signature: { verified: f.signing?.verified, schemes: f.signing?.schemes, signer: f.signing?.signers?.[0]?.sha256, debug: !!f.signing?.signers?.some(s => s.debug) },
    permissions: rep.permissions.map(p => ({ label: p.label, restricted: p.restricted, declared: p.declared })),
    hosts: f.hosts.slice(0, 20), counts: rep.counts,
    findings: rep.findings.filter(x => SEV_ORDER[x.sev] >= 2 && !x.id.startsWith('perm:')).slice(0, 12).map(x => ({ sev: x.sev, title: x.title, detail: x.detail })),
  };
}
