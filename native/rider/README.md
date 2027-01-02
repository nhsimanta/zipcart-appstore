# ZipCart রাইড চালক — নেটিভ Android অ্যাপ (`app.zipcart.rider`)

অন-ডিমান্ড রাইড ও মালের চালকের অ্যাপ: ডিউটি চালু থাকলে স্ক্রিন বন্ধেও অবস্থান পাঠায়, অফার এলে রিং করে ও লক-স্ক্রিনে
"গ্রহণ/বাতিল" দেখায়; PIN, ছবি, কোড, আয় ভেতরের ওয়েব পাতা `/jatra/drive`-এ। বাস-ক্রুর অ্যাপ আলাদা (`native/jatra`)।

**মূল কোড `nhsimanta/ZipCart-Rider`-এর `android/`-এ; এটি তার কপি।** বদল আগে সেখানে করুন, তারপর এখানে কপি করুন।
`drawable/ic_fg.xml` বিল্ডের সময় ফ্যাক্টরি নিজে বানায়।

## সার্ভার (`ZipCart-Multi-Business-Model`)
`GET /api/jatra/app/vehicles`, `POST /api/jatra/vehicle/ping` (`mode: "drive"`), সেশন-কুকি। সার্ভারে এই বদল
ডিপ্লয় না হলে অ্যাপ অনলাইন হতে পারে না।

## বিল্ড ও প্রকাশ
```
bash native/rider/test/run.sh
node factory/gen.mjs build rider       # রিলিজ কী env লাগে — factory/README.md
node factory/gen.mjs publish rider     # স্টোরের স্ক্যান-গেটে
```
অনুমতি বদলালে ম্যানিফেস্ট, `apps.mjs`-এর `rider.perms` ও `gen.mjs`-এর `PERM_ID` একসাথে বদলান, তারপর
`node factory/gen.mjs catalog rider`।

## যাচাই
আসল ফোনে চালানো হয়নি (২০২৭-০১-০২ পর্যন্ত)। `live` করার আগে: স্ক্রিন বন্ধে অফার-রিং, লক-স্ক্রিন থেকে গ্রহণ,
১৫–৩০ মিনিট পর আবার অফার, Xiaomi/Oppo/Vivo-র ব্যাটারি-সেভার, Android ১৪+-এর full-screen অনুমতি।
