#!/usr/bin/env node
// AndroidManifest.xml বানায়। Android 11+-এ অ্যাপ অন্য অ্যাপ দেখতে <queries> লাগে; সব অ্যাপের তালিকা (QUERY_ALL_PACKAGES) চাই না —
// তাই শুধু স্টোরের নিজের অ্যাপগুলোর প্যাকেজ-নাম এখানে (catalog.json + factory/apps.mjs থেকে) বসে। নতুন অ্যাপ যোগ হলে আবার চালান।
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { expand } from '../factory/apps.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const cat = JSON.parse(fs.readFileSync(path.join(here, '../catalog.json'), 'utf8'));
const pk = new Set([...cat.apps.map(a => a.package).filter(Boolean), ...expand().map(a => a.package)]);
const q = [...pk].filter(x => /^[A-Za-z0-9_.]{3,150}$/.test(x)).sort().map(x => `    <package android:name="${x}"/>`).join('\n');
const xml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.INTERNET"/>
  <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>
  <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>
  <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
  <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED"/>
  <queries>
${q}
  </queries>
  <application android:label="@string/app_name" android:icon="@mipmap/ic_launcher" android:allowBackup="false"
      android:usesCleartextTraffic="false" android:networkSecurityConfig="@xml/network_security" android:supportsRtl="true"
      android:theme="@android:style/Theme.DeviceDefault.Light.NoActionBar">
    <activity android:name="app.zipcart.store.MainActivity" android:exported="true" android:launchMode="singleTop" android:windowSoftInputMode="adjustResize" android:configChanges="orientation|screenSize|keyboardHidden">
      <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
    </activity>
    <receiver android:name="app.zipcart.store.Installer" android:exported="false"/>
    <service android:name="app.zipcart.store.SyncJob" android:permission="android.permission.BIND_JOB_SERVICE" android:exported="false"/>
  </application>
</manifest>
`;
fs.writeFileSync(path.join(here, 'app/src/main/AndroidManifest.xml'), xml); console.log(`manifest: ${pk.size} প্যাকেজ queries-এ`);
