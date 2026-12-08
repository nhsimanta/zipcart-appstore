// স্ক্যান (সীমাবদ্ধ চাইল্ড প্রসেসে) + নীতি = রিপোর্ট
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assess } from './risk.js';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), 'scan-cli.js');

export function runScan(file, { timeoutMs = 120000, maxHeapMb = 512 } = {}) {
  return new Promise(resolve => {
    const fail = msg => resolve({ fatal: true, errors: [msg], sha256: safeSha(file), size: safeSize(file), scannedAt: new Date().toISOString(), engine: 'zipstore-scan/1' });
    execFile(process.execPath, [`--max-old-space-size=${maxHeapMb}`, CLI, file], { timeout: timeoutMs, maxBuffer: 16 * 1048576, env: { PATH: process.env.PATH } }, (err, out) => {
      if (err) return fail(err.killed ? 'স্ক্যান সময়সীমা পার হয়েছে (সন্দেহজনক ফাইল)' : 'স্ক্যান প্রসেস ব্যর্থ: ' + String(err.message).slice(0, 120));
      try { resolve(JSON.parse(out)); } catch { fail('স্ক্যানের ফল পড়া যায়নি'); }
    });
  });
}
const safeSize = f => { try { return fs.statSync(f).size; } catch { return 0; } };
const safeSha = f => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch { return ''; } };

export async function analyzeApk(file, policy) {
  const facts = await runScan(file);
  return assess(facts, policy);
}
