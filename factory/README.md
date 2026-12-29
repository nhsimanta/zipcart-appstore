# ZipCart অ্যাপ ফ্যাক্টরি

প্রতিটি প্রজেক্ট (ভার্টিক্যাল) থেকে একাধিক মোবাইল অ্যাপ (গ্রাহক / বিক্রেতা-সেবাদাতা / এজেন্ট …) — মোট ৩৭টি, সংজ্ঞা `apps.mjs`-এ। প্রতিটি অ্যাপ **একই হার্ডেন্ড টেমপ্লেট** (`template/`): ZipCart-এর নিজস্ব সাইটকে অ্যাপের মতো খোলে।

## টেমপ্লেটের নিরাপত্তা-নিয়ম (স্ক্যানারও এগুলো যাচাই করে)
- শুধু `https`, শুধু অনুমোদিত হোস্ট (`zipcart.com.bd` ও সাবডোমেইন); বাইরের লিংক ব্রাউজারে যায়।
- JS-সেতু (`addJavascriptInterface`) নেই, ফাইল-প্রবেশ বন্ধ, mixed-content বন্ধ, SSL ত্রুটিতে সংযোগ বাতিল, Safe Browsing চালু।
- `allowBackup=false`, `usesCleartextTraffic=false`, `debuggable=false`, R8 minify।
- অনুমতি: INTERNET + নেটওয়ার্ক অবস্থা; ক্যামেরা/অবস্থা/মাইক শুধু যে অ্যাপে `perms` দিয়ে ঘোষিত। কোনো SMS/কল-তালিকা/কন্টাক্ট/সব-ফাইল নয়।
- targetSdk 35, minSdk 24, v2 সাইনিং।

## নেটিভ অ্যাপ (`native/<vertical>/`)
যে ভূমিকায় `apps.mjs`-এ `native: '<flavor>'` আছে (এখন `jatra` → passenger, `jatra-driver` → crew), `build` টেমপ্লেট নয়, `native/<vertical>`-এর Gradle প্রজেক্টের `assemble<Flavor>Release` চালায় — একই রিলিজ কী, নাম `out/<id>-<NATIVE_VERSION>.apk` (এখন 1.1.0, versionCode কমপক্ষে `NATIVE_VERSION_CODE` = 2, তাই আগের WebView 1.0.0-এর ওপর আপডেট হিসেবে বসে)। `publish` আগে থেকে থাকা তালিকায় নেটিভ APK তোলার আগে তালিকার অনুমতি, ঘোষিত অনুমতি, বিবরণ ও শুরুর ঠিকানা হালনাগাদ করে (স্ক্যান-গেট ঘোষিত অনুমতি মেলায়); স্ট্যাটাস, ক্যাটাগরি ও অ্যাডমিনের অন্য সম্পাদনা যেমন আছে তেমন থাকে। দেখুন `native/jatra/README.md`।

## মিহরাব (আলাদা প্রজেক্ট, শুধু WebView)
`apps.mjs`-এর `STANDALONE` তালিকায় `mihrab` আছে: প্যাকেজ `app.mihrab.mosque`, শুরু `https://mihrab.zipcart.com.bd/`, অনুমোদিত হোস্ট শুধু `mihrab.zipcart.com.bd` (ও তার সাবডোমেইন), অনুমতি INTERNET + নেটওয়ার্ক অবস্থা। `catalog` কমান্ড এর হাতে-লেখা `catalog.json` এন্ট্রি ছোঁয় না। বিল্ড/আপলোড: `node factory/gen.mjs build mihrab` → `publish mihrab` (একই রিলিজ কী)। ক্যামেরা-অনুমতি নেই — মিহরাবে ক্যামেরায় QR-স্ক্যান লাগলে `perms: { camera: true }` ও `catalog.json`-এর `declaredPermissions` একসাথে বদলাতে হবে। আসল ফোনে চালানো হয়নি।

## ব্যবহার
```
node factory/gen.mjs catalog              # catalog.json এন্ট্রি + আইকন + OG ছবি (status "soon" থাকে)
export ZIP_KEYSTORE=… ZIP_KEYSTORE_PASSWORD=… ZIP_KEY_ALIAS=… ZIP_KEY_PASSWORD=… ANDROID_HOME=…
VERSION_CODE=2 node factory/gen.mjs build shop krishi   # ফাঁকা = সব; প্রতি রিলিজে versionCode বাড়ান
STORE_URL=https://… ADMIN_KEY=… node factory/gen.mjs publish shop krishi
```
`publish` স্টোরের স্ক্যান-গেটে আপলোড করে; ব্লক হলে 422, পর্যালোচনা হলে অ্যাডমিনের অনুমোদন লাগে। অ্যাপ "live" করা অ্যাডমিন প্যানেল থেকে (ইচ্ছা করেই স্বয়ংক্রিয় নয়)।
CI: `.github/workflows/factory.yml` (Secrets: `ZIP_KEYSTORE_B64`, `ZIP_KEYSTORE_PASSWORD`, `ZIP_KEY_ALIAS`, `ZIP_KEY_PASSWORD`, `STORE_URL`, `ADMIN_KEY`).

## রিলিজ কী — সবচেয়ে গুরুত্বপূর্ণ
`keytool -genkeypair -keystore zipcart-release.jks -alias zipcart -keyalg RSA -keysize 2048 -validity 10000` — **একটাই কী সব ফ্যাক্টরি-অ্যাপে**। `.jks` ও পাসওয়ার্ড হারালে কোনো অ্যাপ আর আপডেট করা যাবে না; একাধিক নিরাপদ জায়গায় রাখুন, রিপোতে কখনো নয় (`.gitignore`-এ আছে)। স্টোর প্রথম সংস্করণের সাইনার "পিন" করে; পরে অন্য কী-তে সাইন করা সংস্করণ ব্লক হয়।

## যাচাই হয়েছে / হয়নি
- ✓ **সব ৩৭টি অ্যাপ বিল্ড হয়েছে** (Linux, JDK 21, SDK 35; প্রতিটি ~১২ KB) এবং স্থানীয় স্টোরের গেটে সবকটি `safe`, গ্রেড A (স্কোর ০–৬)। ⚠ এগুলো একটি **অস্থায়ী টেস্ট কী**-তে সাইন করা — বিতরণের জন্য নয়, গিটেও নেই; আসল রিলিজ কী দিয়ে CI-তে আবার বিল্ড করুন।
- ✗ আসল ফোনে চালানো হয়নি: লগইন, ফাইল/ছবি আপলোড, ক্যামেরা/অবস্থার অনুমতি, ওয়েবের পেমেন্ট-পেজ WebView-তে — বাকি।
- Maven Central মাঝে মাঝে ৪২৯ দেয় — স্ক্রিপ্ট ৪ বার চেষ্টা করে।
- ✗ আইকন সরল জ্যামিতিক চিহ্ন (ডিজাইনারের আইকন নয়); প্রকাশের আগে প্রকৃত আইকন/স্ক্রিনশট দিন।
- ✗ iOS নেই (শুধু ওয়েব-অ্যাপ/PWA)।
