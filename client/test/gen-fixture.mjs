// স্বাক্ষরিত রিলিজ + কী বানায় (সার্ভারের আসল sign() দিয়ে), JVM টেস্টের জন্য। ব্যবহার: node gen-fixture.mjs <outdir>
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { createTrust } from '../../lib/trust.js';
const out = process.argv[2], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zs-'));
const t = createTrust({ dataDir: () => tmp, pubDir: () => tmp, env: {} });
const rel = t.sign({ id: 'shop', name: 'শপ "কোট" \\ \n tab\t ✓ 😀', package: 'app.zipcart.shop', versionName: '1.0.0', versionCode: 7, sha256: 'ab'.repeat(32), size: 12345, signerSha256: 'cd'.repeat(32), url: 'https://x/apk/shop.apk', verdict: 'safe', approved: false, scannedAt: '2026-12-08T00:00:00.000Z', issuedAt: '2026-12-08T00:00:01.000Z', note: null, ctl: '\u0001\u001f' });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'release.json'), JSON.stringify(rel));
fs.writeFileSync(path.join(out, 'key.json'), JSON.stringify(t.publicKeyInfo()));
