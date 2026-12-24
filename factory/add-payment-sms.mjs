#!/usr/bin/env node
// "ZipCart Payment SMS" অ্যাপের স্টোর-এন্ট্রি বানায় (অবস্থা: তালিকার বাইরে — শুধু সরাসরি লিংক)। APK আপলোডের আগে একবার চালান।
//   STORE_URL=https://store.zipcart.com.bd ADMIN_KEY=… node factory/add-payment-sms.mjs
const base = (process.env.STORE_URL || '').replace(/\/$/, ''), key = process.env.ADMIN_KEY;
if (!base || !key) { console.error('STORE_URL ও ADMIN_KEY দরকার'); process.exit(2); }
const tok = (await (await fetch(base + '/api/admin/login', { method: 'POST', body: JSON.stringify({ key }) })).json()).token;
if (!tok) { console.error('অ্যাডমিন লগইন ব্যর্থ'); process.exit(2); }
const entry = {
  id: 'payment-sms', isNew: true, name: 'ZipCart Payment SMS', status: 'unlisted', version: '1.0', color: '#0b5d3b', category: 'ফিনান্স টুল',
  tagline: 'বিকাশ/নগদ/রকেটে টাকা পাওয়ার SMS নিজে নিজে আপনার হিসাবের খাতায়',
  description: 'ক্যাশিয়ারের ফোনে বিকাশ, নগদ বা রকেটের "টাকা পেয়েছেন" SMS এলে এই অ্যাপ শুধু সেই SMS-এর লেখা আপনার নিজের সার্ভারে (যেমন মসজিদের মিহরাব খাতা) পাঠায়, যাতে চাঁদা বা পেমেন্ট নিজে নিজে খাতায় ওঠে।\n\nযা করে না: টাকা পাঠায় না, আপনার PIN বা পাসওয়ার্ড জানে না, আপনার অ্যাকাউন্টে ঢোকে না। প্রেরকের নাম bkash/nagad/rocket না হলে কোনো SMS (পরিবার, ব্যাংক, OTP) ফোন থেকে বের হয় না। টাকা সরাসরি আপনার অ্যাকাউন্টে আসে; এই অ্যাপ বা স্টোর টাকা ধরে না।\n\nসেটআপ: সার্ভারের পাতা থেকে নেওয়া QR স্ক্যান করুন (অ্যাপ সার্ভারের নাম দেখিয়ে আপনার অনুমতি নেয়) অথবা ঠিকানা ও গোপন কী হাতে বসান। অ্যাপে কোনো ঠিকানা বা কী আগে থেকে বসানো নেই।',
  features: 'শুধু বিকাশ/নগদ/রকেটের SMS পাঠায়\nইন্টারনেট না থাকলে নিজে আবার চেষ্টা করে (প্রায় একদিন)\nশেষ SMS ও শেষ সমস্যা অ্যাপেই দেখা যায়\nQR স্ক্যানে সেটআপ — আপনার "হ্যাঁ" ছাড়া কিছু বসে না\nটাকা বা PIN ধরে না',
  permissions: 'SMS পড়া (শুধু টাকা-পাওয়ার SMS)\nইন্টারনেট\nব্যাকগ্রাউন্ডে চলা',
  declaredPermissions: 'android.permission.RECEIVE_SMS\nandroid.permission.INTERNET\nandroid.permission.ACCESS_NETWORK_STATE\nandroid.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  changeNote: 'প্রথম সংস্করণ',
};
const r = await fetch(base + '/api/admin/apps', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify(entry) });
const j = await r.json(); if (!r.ok) { console.error('✗', j.error); process.exit(1); }
console.log('✓ এন্ট্রি তৈরি:', j.app?.id, j.app?.status);
