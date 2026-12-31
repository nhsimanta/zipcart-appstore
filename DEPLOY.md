# অ্যাপ-স্টোর আলাদা সাব-ডোমেইনে লাইভ করা (চলমান AWS সার্ভারেই)

লক্ষ্য: যে EC2 সার্ভারে ZipCart চলছে, সেখানেই **`store.zipcart.com.bd`** (বা আপনার পছন্দের নাম) নামে স্টোর চালু — ZipCart-এর কিছুই না বদলে।
স্টোরটি Node-এর একটি ছোট সার্ভার (কোনো ডেটাবেস নেই, ~১০০–২০০ MB RAM)। নিজস্ব পোর্ট **৪১০০**, আলাদা nginx `server` ফাইল, আলাদা pm2 প্রসেস, আলাদা ডেটা-ফোল্ডার `/var/lib/zipcart-store`।

## ধাপ ১ — DNS
ডোমেইনের DNS-এ `A` রেকর্ড: নাম `store` → সার্ভারের IP (ZipCart-এর যেটা)। Cloudflare হলে আপাতত "DNS only" (ধূসর মেঘ)।
`ping store.zipcart.com.bd` সঠিক IP দেখালে পরের ধাপ।
Security Group-এ ৮০ ও ৪৪৩ আগে থেকেই খোলা — নতুন কিছু লাগবে না।

## ধাপ ২ — সার্ভারে (SSH)
```bash
git clone https://github.com/nhsimanta/zipcart-appstore.git ~/zipcart-appstore
cd ~/zipcart-appstore
git checkout claude/zip-appstore-security-system-3emat4     # যতক্ষণ main-এ মার্জ না হয়
STORE_HOST=store.zipcart.com.bd CERT_EMAIL=আপনার@ই-মেইল bash deploy/setup-subdomain.sh
```
স্ক্রিপ্ট যা করে: ডেটা-ফোল্ডার বানায় → `/etc/zipcart-store.env`-এ `ADMIN_KEY` বানায় (chmod 600) → আলাদা nginx ফাইল বসায় (`nginx -t` পাস না হলে থামে) → pm2-তে চালায় → certbot দিয়ে HTTPS।
দরকার: Node ২০+, pm2, nginx (আপনার সার্ভারে আছে বলে ধরা হয়েছে; না থাকলে স্ক্রিপ্ট থেমে বলবে)।

## ধাপ ৩ — প্রথম সেটআপ
1. `grep ADMIN_KEY /etc/zipcart-store.env` → মানটি নিরাপদে রাখুন (চ্যাটে দেবেন না)।
2. `https://store.zipcart.com.bd/admin.html` → ADMIN_KEY দিয়ে ঢুকুন।
3. কী-র ফিঙ্গারপ্রিন্ট: `curl -s https://store.zipcart.com.bd/api/store-key` → `fingerprint` মানটি লিখে রাখুন। এটাই অ্যাপ বিল্ডের `STORE_KEY_FP`।
4. **`/var/lib/zipcart-store/store-key.pem` ব্যাকআপ নিন** (নিরাপদ জায়গায়)। হারালে বা বদলালে ইনস্টল-করা সব Zip Store অ্যাপ নতুন কী প্রত্যাখ্যান করবে।

## ধাপ ৪ — অ্যাপ বিল্ড ও আপলোড (আপনার কম্পিউটার/CI থেকে)
- Zip Store ক্লায়েন্ট: `STORE_URL=https://store.zipcart.com.bd STORE_KEY_FP=<ধাপ ৩-এর মান> node client/build.mjs build` তারপর `ADMIN_KEY=… node client/build.mjs publish` (বিস্তারিত `client/README.md`)।
- ৩৭টি অ্যাপ: `node factory/gen.mjs build` → `publish` (`factory/README.md`)। রিলিজ কীস্টোর **আপনার**, Git-এ নয়।
- GitHub Actions ব্যবহার করলে Secrets: `ZIP_KEYSTORE*`, `STORE_URL`, `STORE_KEY_FP`, `ADMIN_KEY`।
- আপলোডের পর অ্যাডমিন প্যানেলে প্রতিটি অ্যাপের স্ক্যান-রিপোর্ট দেখে অনুমোদন দিন। Zip Store নিজে "পর্যালোচনা দরকার" পাবে (অন্য অ্যাপ ইনস্টল করে বলে); কারণসহ মানব-অনুমোদন দিন।

## নিয়মিত
| কাজ | কমান্ড |
|---|---|
| নতুন কোড | `cd ~/zipcart-appstore && git pull && pm2 reload zipcart-store` |
| লগ | `pm2 logs zipcart-store --lines 100` |
| অবস্থা | `pm2 status`, `curl -s https://store.zipcart.com.bd/api/store-key` |
| সার্টিফিকেট | certbot নিজে নবায়ন করে (`sudo certbot renew --dry-run` দিয়ে দেখুন) |
| ব্যাকআপ | `/var/lib/zipcart-store` (কী + ক্যাটালগ + APK) নিয়মিত S3/অন্য জায়গায় কপি |

⚠ ক্যাটালগ (`catalog.json`) চালুর পর ডেটা-ফোল্ডারে থাকে; রিপোর `catalog.json` পরে বদলালে (নতুন অ্যাপ যোগ) তা নিজে থেকে মিশবে না — অ্যাডমিন প্যানেল দিয়ে যোগ করুন বা আমাকে জানান।

## আটকে গেলে
- `nginx -t` ব্যর্থ: আউটপুট দেখুন; স্ক্রিপ্ট শুধু `zipcart-store` ফাইলটি বসায়, তাই `sudo rm /etc/nginx/sites-enabled/zipcart-store` করলেই আগের অবস্থা।
- certbot ব্যর্থ: DNS ঠিক আছে কি, ৮০ খোলা কি।
- APK আপলোডে ৪১৩: nginx-এ `client_max_body_size` (স্ক্রিপ্ট ৩২০m দেয়) অন্য কোথাও ছোট করে ওভাররাইড হয়নি তো।
- ZipCart-এর মূল সাইটে কোনো প্রভাব পড়ার কথা নয়; পড়লে `sudo rm` উপরের লিংক ও `pm2 delete zipcart-store`।

## অ্যাকাউন্ট: কম্পিউটার থেকে ফোনে ইনস্টল
ইমেইলে ৬ সংখ্যার কোড দিয়ে লগইন। নিচের দুটি মান না থাকলে ফিচারটি পুরো বন্ধ থাকে।
1. resend.com-এ ডোমেইন যাচাই করুন (তারা যে DNS রেকর্ড দেয় সেগুলো Cloudflare-এ **যোগ** করুন; আগের কোনো রেকর্ড মুছবেন না), তারপর API key বানান।
2. সার্ভারে `sudo nano /etc/zipcart-store.env`-এ যোগ করুন: `RESEND_API_KEY=...` ও `MAIL_FROM=ZipCart <no-reply@আপনার-যাচাই-করা-ডোমেইন>`
3. `cd ~/zipcart-appstore && pm2 reload deploy/ecosystem.config.cjs --update-env`
4. Zip Store অ্যাপের নতুন সংস্করণ: GitHub Actions `zip-store-client` (version_code আগেরটির চেয়ে বড়, publish `true`), তারপর অ্যাডমিন প্যানেলে অনুমোদন।

রাখা তথ্য (`data/accounts.json`): ইমেইল, ফোনের মডেল-নাম, অপেক্ষমাণ ইনস্টল-অনুরোধ (৭ দিন)। টোকেন শুধু হ্যাশ হয়ে থাকে; ব্যবহারকারী নিজে অ্যাকাউন্ট মুছতে পারেন।
