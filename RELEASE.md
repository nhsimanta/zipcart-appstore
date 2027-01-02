# রিলিজ কীস্টোর বানানো, বিল্ড ও আপলোড — কমান্ড-তালিকা

স্টোর: `https://store.zipcart.com.bd`। সব কমান্ড **আপনার নিজের কম্পিউটারে** (Linux/Mac; JDK 17+, Node 22, Android SDK 35, gradle) — সার্ভারে নয়। কীস্টোর কখনো সার্ভারে বা Git-এ যাবে না।

## ১. রিলিজ কীস্টোর বানান (একবারই)
```bash
mkdir -p ~/zipcart-keys && cd ~/zipcart-keys && chmod 700 .
keytool -genkeypair -v -keystore zipcart-release.jks -alias zipcart \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=ZipCart, O=ZipCart, C=BD"
chmod 600 zipcart-release.jks
keytool -list -v -keystore zipcart-release.jks -alias zipcart | grep SHA256   # সাইনার-ছাপ, লিখে রাখুন
```
দুটো পাসওয়ার্ড চাইবে (স্টোর ও কী) — দুটোই পাসওয়ার্ড-ম্যানেজারে রাখুন।
**একটাই কী সব ৩৮টি অ্যাপে** (৩৭ + Zip Store)। হারালে কোনো ইনস্টল-করা অ্যাপ আর হালনাগাদ হবে না (Android অন্য কী-র আপডেট নেয় না)।

**ব্যাকআপ (জরুরি):** `zipcart-release.jks` অন্তত দুই জায়গায় (এনক্রিপ্টেড পেন-ড্রাইভ + পাসওয়ার্ড-ম্যানেজার/এনক্রিপ্টেড ক্লাউড)। পাসওয়ার্ড আলাদা জায়গায়।

## ২. ভেরিয়েবল সাজান (প্রতি টার্মিনাল সেশনে)
```bash
cd ~ && git clone https://github.com/nhsimanta/zipcart-appstore.git 2>/dev/null; cd ~/zipcart-appstore
git checkout claude/zip-appstore-security-system-3emat4 && git pull
# (রাইড-চালক অ্যাপ মূল ব্রাঞ্চে মার্জ না হওয়া পর্যন্ত: git checkout claude/trusting-ride-uqan7s)
export ZIP_KEYSTORE=$HOME/zipcart-keys/zipcart-release.jks ZIP_KEY_ALIAS=zipcart
read -rs -p "keystore পাসওয়ার্ড: " ZIP_KEYSTORE_PASSWORD; echo; read -rs -p "key পাসওয়ার্ড: " ZIP_KEY_PASSWORD; echo
export ZIP_KEYSTORE_PASSWORD ZIP_KEY_PASSWORD ANDROID_HOME=/path/to/android-sdk
export STORE_URL=https://store.zipcart.com.bd
export STORE_KEY_FP=$(curl -s $STORE_URL/api/store-key | node -pe 'JSON.parse(require("fs").readFileSync(0)).fingerprint')
echo "$STORE_KEY_FP"          # ৬৪ হেক্স অক্ষর; সার্ভারের টার্মিনালের সঙ্গে মিলিয়ে নিন
read -rs -p "ADMIN_KEY: " ADMIN_KEY; echo; export ADMIN_KEY
```
(`read -s` ব্যবহারে পাসওয়ার্ড শেল-হিস্ট্রিতে থাকে না।)

## ৩. প্রথমে Zip Store ক্লায়েন্ট
```bash
VERSION_CODE=1 VERSION_NAME=1.0.0 node client/build.mjs build     # → client/out/zip-store-1.0.0.apk
VERSION_NAME=1.0.0 node client/build.mjs publish                  # স্ক্যান-গেটে আপলোড
```
- `STORE_KEY_FP` ছাড়া বিল্ড হয় ঠিকই, কিন্তু ফোনের অ্যাপ প্রথমবারে কী পিন করে (কম নিরাপদ) — তাই ছাড়বেন না।
- আপলোডের ফল সম্ভবত **"পর্যালোচনা, গ্রেড C"** (অন্য অ্যাপ ইনস্টল করে বলে) — স্বাভাবিক।

## ৩ক. ট্রেজারি (মালিকের একার অ্যাপ)
```bash
node factory/gen.mjs build treasury      # → factory/out/treasury-1.0.0.apk (রিলিজ কী দিয়ে সাইন)
node factory/gen.mjs publish treasury    # স্ক্যান-গেটে আপলোড; অবস্থা "তালিকার বাইরে" থাকবে
```
অ্যাডমিন প্যানেলে অবস্থা **তালিকার বাইরে**-ই রাখুন (সবার জন্য "লাইভ" নয়) এবং সরাসরি লিংক `https://store.zipcart.com.bd/a/treasury` শুধু নিজে ব্যবহার করুন। প্যাকেজ `app.zipcart.treasury`।

## ৪. ৩৭টি অ্যাপ
```bash
node factory/gen.mjs catalog                      # ক্যাটালগ ও আইকন
VERSION_CODE=1 VERSION_NAME=1.0.0 node factory/gen.mjs build              # ফাঁকা = সব (~১০–২০ মিনিট)
VERSION_CODE=1 VERSION_NAME=1.0.0 node factory/gen.mjs build shop krishi  # বা বেছে
VERSION_NAME=1.0.0 node factory/gen.mjs publish                           # সব আপলোড
```
প্রথমে ২টা দিয়ে দেখুন (`build shop krishi` → `publish shop krishi`), ঠিক থাকলে বাকিগুলো।
Maven ৪২৯ দিলে স্ক্রিপ্ট নিজে ৪ বার চেষ্টা করে।

## ৫. অ্যাডমিন প্যানেলে অনুমোদন
`https://store.zipcart.com.bd/admin.html` → ADMIN_KEY → প্রতিটি অ্যাপ:
1. স্ক্যান-রিপোর্ট (অনুমতি, সাইনার, রায়) পড়ুন। **ব্লক** (422) হলে আপলোডই হয় না; **পর্যালোচনা** হলে কারণ লিখে অনুমোদন।
2. প্রথম অনুমোদনে সাইনার **পিন** হয় — পরে অন্য কী-তে সাইন করা আপডেট স্টোর ফেরাবে।
3. অ্যাপের অবস্থা `live` করুন (এর আগে ডাউনলোড বন্ধ)।
4. Zip Store: কারণ লিখে অনুমোদন, তারপর live।

## ৬. যাচাই (ফোনে)
1. ফোনে ব্রাউজারে `https://store.zipcart.com.bd` → Zip Store APK নামান → "অজানা উৎস" অনুমতি → ইনস্টল।
2. Zip Store খুলে একটা অ্যাপ "যাচাই করে ইনস্টল" — স্বাক্ষর মিলেছে / SHA-256 মিলেছে ধাপ দেখাবে।
3. আসল ফোনে ইনস্টল, লগইন, ক্যামেরা/লোকেশন অনুমতি, ফাইল আপলোড — এগুলো এখনো কোনো আসল ডিভাইসে পরীক্ষা হয়নি; প্রতিটি ভার্টিক্যাল থেকে অন্তত একটা দেখুন।

## ৭. পরের রিলিজ
- **`VERSION_CODE` প্রতিবার বাড়ান** (২, ৩…); নইলে Android হালনাগাদ হিসেবে নেয় না।
- বদলানো অ্যাপই বিল্ড+আপলোড: `VERSION_CODE=2 VERSION_NAME=1.0.1 node factory/gen.mjs build shop` → `publish shop`।
- একই কীস্টোর, একই `STORE_KEY_FP` সবসময়।

## ঐচ্ছিক — GitHub Actions দিয়ে
Settings → Secrets → Actions: `ZIP_KEYSTORE_B64` (`base64 -w0 zipcart-release.jks`), `ZIP_KEYSTORE_PASSWORD`, `ZIP_KEY_ALIAS` (`zipcart`), `ZIP_KEY_PASSWORD`, `STORE_URL`, `STORE_KEY_FP`, `ADMIN_KEY`। তারপর Actions → `factory` / `client` → Run workflow।
Secrets একবার বসালে GitHub তা আর দেখায় না; কীস্টোরের ব্যাকআপ তবু আলাদা রাখুন।

## আটকে গেলে
| লক্ষণ | কারণ |
|---|---|
| `ZIP_KEYSTORE সেট নেই` | ধাপ ২-এর export হয়নি (নতুন টার্মিনাল) |
| `keystore password was incorrect` | পাসওয়ার্ড ভুল |
| আপলোডে 401/403 | ADMIN_KEY ভুল |
| আপলোডে 413 | nginx-এ আকার সীমা (স্ক্রিপ্ট ৩২০m দেয়) |
| আপলোডে 422 | স্ক্যান-গেট ব্লক করেছে; বার্তা পড়ুন |
| ফোনে "স্টোরের কী মেলেনি" | `STORE_KEY_FP` ভুল বা সার্ভারের `store-key.pem` বদলে গেছে |

## মসজিদ ঘড়ি (`masjid-clock`) — যোগ হয়েছে ২০২৬-১২-২৬
- `factory/apps.mjs`-এর `STANDALONE`-এ, প্যাকেজ `app.zipcart.masjidclock`, শুরু `https://clock.zipcart.com.bd/app`, হোস্ট শুধু `clock.zipcart.com.bd`, অনুমতি INTERNET + নেটওয়ার্ক + আনুমানিক অবস্থান (মসজিদের অবস্থান বসাতে)। `catalog.json`-এ এন্ট্রি `status: "soon"` — APK আপলোড ও স্ক্যান-গেট পার হলে live করুন।
- বিল্ড ও আপলোড (ধাপ ২-এর ভেরিয়েবলসহ): `VERSION_CODE=1 node factory/gen.mjs build masjid-clock` → `node factory/gen.mjs publish masjid-clock` → `node factory/golive.mjs masjid-clock` (DRY=1 দিলে আগে দেখা যায়)। বা CI: Actions → app-factory → apps = `masjid-clock`।
- আসল রিলিজ কী ছাড়া সাইন করে আপলোড করবেন না: স্টোর প্রথম সংস্করণের সাইনার পিন করে।
- ⚠ APK এখনো বিল্ড/আপলোড হয়নি; আসল ফোনে চালানোও হয়নি। Android WebView-তে ওয়েব-পুশ (সদস্য-নোটিফিকেশন) কাজ নাও করতে পারে।

## ZipCart রাইড চালক (`rider`) — যোগ হয়েছে ২০২৭-০১-০২
- নেটিভ অ্যাপ (`native/rider`), প্যাকেজ `app.zipcart.rider`, অবস্থা `soon`।
- আগে লাগবে: মূল সাইটে চালকের API ডিপ্লয় (`/api/jatra/vehicle/ping`-এর `mode: "drive"`)।
- বিল্ড ও আপলোড (ধাপ ২-এর ভেরিয়েবলসহ): `node factory/gen.mjs build rider` → `node factory/gen.mjs publish rider`।
  বা CI: Actions → app-factory → apps = `rider`, golive = `false`।
- **আসল ফোনে পরীক্ষার আগে `live` করবেন না** (`native/rider/README.md`-এর তালিকা)।
- Zip Store ক্লায়েন্টের `<queries>`-এ প্যাকেজটি যোগ হয়েছে; ইনস্টল-করা স্টোর অ্যাপ এটি চিনবে ক্লায়েন্টের পরের রিলিজে।
