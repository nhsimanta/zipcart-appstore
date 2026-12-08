#!/usr/bin/env node
// স্টোর-ক্লায়েন্ট "Zip Store"-এর catalog.json এন্ট্রি (idempotent; status/APK ছোঁয় না)। ব্যবহার: node client/gen-catalog.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { svg, vector, png } from '../factory/lib-icons.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), f = path.join(root, 'catalog.json'), c = JSON.parse(fs.readFileSync(f, 'utf8'));
fs.writeFileSync(path.join(root, 'public/icons/zip-store.svg'), svg('cart', '#0b5d3b'));
fs.writeFileSync(path.join(root, 'public/icons/og-zip-store.png'), png('cart', '#0b5d3b', 1200, 630, { rounded: false, fit: 630 }));
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'app/src/main/res/drawable/ic_fg.xml'), vector('cart', '#0b5d3b'));
const today = new Date().toISOString().slice(0, 10);
const e = {
  id: 'zip-store', name: 'Zip Store', tagline: 'ZipCart-এর সব অ্যাপ এক জায়গায় — যাচাই করে ইনস্টল ও হালনাগাদ',
  description: 'Zip Store দিয়ে ZipCart-এর সব অ্যাপ (ক্রেতা, বিক্রেতা, এজেন্ট) খুঁজে নিরাপদে ইনস্টল করুন। প্রতিটি অ্যাপ নামানোর পর ফোনেই ফাইলের SHA-256 ও স্টোরের ডিজিটাল স্বাক্ষর মেলানো হয়; না মিললে ইনস্টল শুরুই হয় না। ইনস্টল-করা অ্যাপগুলো স্টোরের সঙ্গে মিলিয়ে দেখে জানায় কোনটি প্রত্যাহার হয়েছে, কোনটির সাইনার বদলে নকল সন্দেহ, আর কোনটির নতুন সংস্করণ এসেছে।',
  category: 'টুলস', icon: 'icons/zip-store.svg', ogImage: 'icons/og-zip-store.png', color: '#0b5d3b', developer: 'ZipCart', version: '1.0.0', updated: today, status: 'soon', roles: ['সবাই'],
  vertical: 'store', role: 'all',
  features: ['যাচাই-করে-ইনস্টল', 'নকল ও প্রত্যাহার-করা অ্যাপের সতর্কতা', 'এক চাপে হালনাগাদ', 'বাংলায়, ছোট (৩০ KB-এর কাছাকাছি)'],
  permissions: ['ইন্টারনেট', 'অন্য অ্যাপ ইনস্টল (আপনার নিশ্চিতকরণ নিয়ে)'],
  highlights: [
    { t: 'ফোনেই যাচাই', d: 'নামানোর পর ফাইলের SHA-256 ও স্টোরের Ed25519 স্বাক্ষর মেলানো হয়। একটি বাইট বদলালেও ইনস্টল হয় না।' },
    { t: 'নকল ধরে', d: 'ফোনে আগে থেকে থাকা অ্যাপের সাইনার স্টোরের পিন-করা সাইনারের সঙ্গে মেলানো হয়; না মিললে মুছে ফেলার সতর্কতা দেখায়।' },
    { t: 'প্রত্যাহার ও হালনাগাদ', d: 'কোনো সংস্করণে সমস্যা ধরা পড়ে প্রত্যাহার হলে অ্যাপ খুললেই জানতে পারবেন; নতুন সংস্করণ এলে এক চাপে হালনাগাদ।' },
    { t: 'কোনো গোপন তথ্য সংগ্রহ নেই', d: 'ফোনের অন্য কোনো অ্যাপের তালিকা পড়ে না — শুধু ZipCart-এর নিজের অ্যাপগুলো আছে কি না দেখে। কোনো লগইন বা বিজ্ঞাপন নেই।' },
  ],
  audience: ['ZipCart-এর অ্যাপ ইনস্টল ও হালনাগাদ করতে চান যে কেউ', 'Google Play-র বাইরে থেকে অ্যাপ নিতে নিরাপত্তা-যাচাই চান যাঁরা'],
  howItWorks: ['Zip Store খুলে অ্যাপ বেছে নিন', '"যাচাই করে ইনস্টল" চাপুন', 'প্রথমবার ফোন একবার "এই উৎস থেকে ইনস্টলের অনুমতি" চাইবে — দিন', 'ফোনের নিশ্চিতকরণে "ইনস্টল" চাপুন'],
  keywords: ['ZipCart', 'অ্যাপ স্টোর', 'নিরাপদ ইনস্টল', 'APK যাচাই', 'অ্যাপ হালনাগাদ'],
  faq: [
    { q: 'কেন "অন্য অ্যাপ ইনস্টলের অনুমতি" চায়?', a: 'Google Play-র বাইরের কোনো স্টোর অ্যাপ নামিয়ে ইনস্টল করতে Android-এ এই অনুমতি লাগে। অনুমতি আপনি নিজে ফোনের সেটিংসে দেন, আর প্রতিটি ইনস্টলে ফোনের নিজস্ব নিশ্চিতকরণ পর্দায় আপনাকে "ইনস্টল" চাপতে হয় — Zip Store নিজে লুকিয়ে কিছু ইনস্টল করতে পারে না।' },
    { q: 'এটি কি Google Play Protect-এর বিকল্প?', a: 'না। এটি ZipCart স্টোরের অ্যাপগুলোর অতিরিক্ত যাচাই। Play Protect আলাদাভাবে কাজ করতে থাকে এবং Play-র বাইরের অ্যাপে সতর্কতা দেখাতে পারে।' },
    { q: 'আমার ফোনের কী কী তথ্য যায়?', a: 'শুধু স্টোরের নিজের অ্যাপগুলোর মধ্যে যেগুলো আপনার ফোনে আছে তার প্যাকেজ-নাম, সংস্করণ, সাইনারের ছাপ ও ফাইলের SHA-256 স্টোরে পাঠানো হয় যাচাইয়ের জন্য। কোনো ব্যক্তিগত তথ্য, কন্টাক্ট বা অন্য অ্যাপের তালিকা নয়।' },
  ],
  ageRating: 'সবার জন্য', priceNote: 'বিনামূল্যে',
  package: 'app.zipcart.store',
  declaredPermissions: ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.REQUEST_INSTALL_PACKAGES'],
  restrictedJustification: 'এটি অ্যাপ-স্টোরের ক্লায়েন্ট: ZipCart স্টোর থেকে যাচাই-করা অ্যাপ নামিয়ে PackageInstaller দিয়ে ইনস্টল করাই এর একমাত্র কাজ। ইনস্টলের আগে SHA-256 ও স্টোরের স্বাক্ষর মেলানো হয়, ফাইল শুধু স্টোরের নিজের https হোস্ট থেকে নামে, প্রতিটি ইনস্টলে ফোনের নিজস্ব নিশ্চিতকরণ লাগে।',
  declaredHosts: [process.env.STORE_HOST || 'store.zipcart.com.bd'],
  platforms: { web: { url: '' }, android: { apk: '', sha256: '', size: '', minVersion: 'Android 7' }, ios: { url: '' } },
  changelog: [{ version: '1.0.0', date: today, notes: 'প্রথম সংস্করণ।' }],
};
const i = c.apps.findIndex(x => x.id === e.id);
if (i < 0) c.apps.push(e); else { const o = c.apps[i]; c.apps[i] = { ...e, status: o.status, platforms: o.platforms || e.platforms, version: o.version, changelog: o.changelog || e.changelog, updated: o.updated, declaredHosts: o.declaredHosts || e.declaredHosts }; }
if (!c.categories.includes(e.category)) c.categories.push(e.category);
fs.writeFileSync(f, JSON.stringify(c, null, 2) + '\n'); console.log(i < 0 ? 'zip-store এন্ট্রি যোগ হলো' : 'zip-store এন্ট্রি হালনাগাদ');
