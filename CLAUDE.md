# ZipCart অ্যাপ স্টোর (নিজস্ব অ্যাপ-মার্কেটপ্লেস)

আলাদা রিপো (owner 2026-12-06): ZipCart-এর মূল রিপো থেকে স্বাধীন। ZipCart-এর অ্যাপ, মিহরাব ও ভবিষ্যতের অন্য অ্যাপ এই ক্যাটালগের এক-একটি এন্ট্রি।

- পরিকল্পনা ও ধাপ: `PLAN.md`। বর্তমান অবস্থা: ধাপ ১ (ক্যাটালগ, স্টোর পেইজ, ডাউনলোড গণনা) তৈরি; প্রথম অ্যাপ মিহরাব ("শীঘ্রই", লিংক/APK বসেনি)।
- শূন্য-নির্ভরতার Node ≥18 (ESM), `npm start` (পোর্ট ৪১০০), `npm test`।
- নতুন অ্যাপ = `catalog.json` এন্ট্রি + `public/icons/`; কোড বদলাতে হয় না।
- **স্থায়ী নিয়ম:** প্রতিটি পেইজ প্রথম কমিট থেকেই মোবাইল-ফার্স্ট (৩৬০–৪০০px, পাশে স্ক্রল নেই) এবং বাংলা-প্রথম; Playwright-এ ৩৯০×৮৪৪ ও ১৪৪০×৯০০-এ দেখে তবে সম্পন্ন।
- নিরাপত্তা: APK-র SHA-256 দেখানো, শুধু HTTPS, কোনো গোপন তথ্য কমিট নয়, তৃতীয় পক্ষের অ্যাপ নেওয়ার আগে আইনজীবীর মত।
- ব্যবহারকারীর কাছ থেকে অনুমতি ছাড়া PR/মার্জ নয়।
- অ্যাডমিন: `public/admin.html|js|css`, API `/api/admin/*` (Bearer সেশন, কুকি নেই)। `ADMIN_KEY` env ছাড়া বন্ধ। লাইভ ক্যাটালগ `data/catalog.json` (প্রথমবার `catalog.json` থেকে বীজ)। `STORE_DATA` = ডেটা ফোল্ডার।
- **নিরাপত্তা-গেট (২০২৬-১২-০৮):** প্রতিটি APK `lib/`-এর স্ক্যান + নীতি পার হয়ে তবে ডাউনলোডযোগ্য (safe বা কারণসহ অনুমোদিত); `/apk/` গেট এড়িয়ে কখনো সরাসরি সার্ভ করবেন না। রিপোর্ট/অনুমোদন (অ্যাপ-আইডি + SHA-256) জোড়ায় বাঁধা। নতুন নিয়ম = `lib/risk.js` + `test-scan.mjs`। বিস্তারিত `PLAN.md`; অ্যাপ ফ্যাক্টরি `factory/README.md` (রিলিজ `.jks` রিপোতে নয়)। `npm test` = স্ক্যানার + স্টোর।
- অ্যাকাউন্ট (`lib/account.js`): ইমেইল-কোডে লগইন, ওয়েব থেকে ফোনে ইনস্টল-অনুরোধ; ফোনের অ্যাপ ~১৫ মিনিটে দেখে, নিজে কিছু ইনস্টল করে না। `RESEND_API_KEY`+`MAIL_FROM` ছাড়া বন্ধ (`DEPLOY.md`)। গোপনীয়তার পাতা ও তথ্য-সুরক্ষা আইন আইনজীবীকে দেখানো দরকার।
- Env: `ADMIN_KEY`, `STORE_DATA`, `STORE_ORIGIN`, `STORE_SIGNING_KEY` (Ed25519 PEM), `STORE_PACKAGE_PREFIXES`, `TRUST_PROXY`, `MAX_APK_MB`, `PORT`, `RESEND_API_KEY`, `MAIL_FROM`।

## Zip Store ক্লায়েন্ট (`client/`)
- নেটিভ Java, লাইব্রেরি-হীন, প্যাকেজ `app.zipcart.store`। `QUERY_ALL_PACKAGES` চাওয়া যাবে না: স্টোরের অ্যাপ যোগ হলে `node client/gen-manifest.mjs` চালিয়ে `<queries>` হালনাগাদ করুন।
- স্বাক্ষর-যাচাইয়ের `Canon.java` সার্ভারের `canon()`-এর (lib/trust.js) সঙ্গে হুবহু মিলতে হবে; সার্ভারের স্বাক্ষর-ফরম্যাট বদলালে `bash client/test/run.sh` চালান।
- ডাউনলোড শুধু স্টোরের নিজের https হোস্ট থেকে; `STORE_KEY_FP` রিলিজ বিল্ডে দিন।

## যাত্রা নেটিভ অ্যাপ (`native/jatra/`, ২০২৬-১২-২৯)
- হ্যান্ডস-ফ্রি ব্লুটুথ + GPS: `jatra` (যাত্রী) ও `jatra-driver` (চালক/কন্ডাক্টর) ফ্যাক্টরির WebView নয়, এই নেটিভ প্রজেক্ট থেকে বিল্ড হয় (`apps.mjs`-এ `native: 'passenger'|'crew'`; `gen.mjs build` নিজেই বেছে নেয়)। বিস্তারিত `native/jatra/README.md`।
- অনুমতি বদলালে ম্যানিফেস্ট, `apps.mjs`-এর `JATRA_*` ও `gen.mjs`-এর `PERM_ID` একসাথে বদলান, তারপর `node factory/gen.mjs catalog` (নইলে স্ক্যান-গেট "ঘোষণার বাইরের অনুমতি" ধরে)।
- বিকনের UUID (`strings.xml` `ble_uuid`) মূল রিপোর `JATRA_BLE_UUID`-এর সঙ্গে হুবহু; প্রকাশের পর কখনো বদলাবেন না। `bash native/jatra/test/run.sh`।
- মূল রিপোর API: `/api/jatra/ble/{config,report,advertise,hands-free}`, `/api/jatra/app/vehicles`, `/api/jatra/vehicle/ping` — সেশন-কুকি।

## ট্রেজারি (`treasury`, ২০২৬-১২-৩০)
- মূল রিপোর মালিক-একার "AI Personal Treasury OS" (`/treasury`, শুধু Super Admin; উত্তরাধিকার বিভাগ ডিফল্টে বন্ধ) — `factory/apps.mjs`-এর `VERTICALS`-এ `treasury` (শুধু WebView, অনুমতি INTERNET + নেটওয়ার্ক অবস্থা, ক্যামেরা নেই), প্যাকেজ `app.zipcart.treasury`, শুরু `https://zipcart.com.bd/treasury`।
- অবস্থা **`unlisted`** (তালিকার বাইরে, সরাসরি লিংক `/a/treasury`, noindex) — সবার জন্য নয়; অন্য কেউ খুললেও মূল সাইট তাকে ফেরত পাঠায়। **`live` করবেন না** (ইচ্ছা করে)।
- APK এখনো নেই: রিলিজ কী ছাড়া বিল্ড হয় না। মালিক নিজের কম্পিউটারে `RELEASE.md` ধরে `build treasury` → `publish treasury`; এর আগে পর্যন্ত পেইজের "ওয়েবে খুলুন / হোম স্ক্রিনে যোগ করুন" চলে।
- মূল রিপোতে Treasury-র বাকি মানুষ-নির্ভর ধাপগুলো: `docs/treasury-os/NEXT_STEPS.md`।
