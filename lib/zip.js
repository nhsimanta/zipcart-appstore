// শূন্য-নির্ভরতার ZIP/APK পাঠক — সীমা-সচেতন (zip-bomb, zip-slip, duplicate-name শনাক্ত)
import fs from 'node:fs';
import zlib from 'node:zlib';

export class ZipError extends Error {}

export function openZip(file) {
  const fd = fs.openSync(file, 'r');
  const size = fs.fstatSync(fd).size;
  if (size < 22) { fs.closeSync(fd); throw new ZipError('ফাইল খুব ছোট'); }
  const tailLen = Math.min(size, 65557);
  const tail = Buffer.alloc(tailLen);
  fs.readSync(fd, tail, 0, tailLen, size - tailLen);
  let e = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) { fs.closeSync(fd); throw new ZipError('ZIP শেষ-রেকর্ড (EOCD) পাওয়া যায়নি'); }
  const eocdOffset = size - tailLen + e;
  const total = tail.readUInt16LE(e + 10);
  const cdSize = tail.readUInt32LE(e + 12);
  const cdOffset = tail.readUInt32LE(e + 16);
  if (cdOffset === 0xffffffff || total === 0xffff) { fs.closeSync(fd); throw new ZipError('ZIP64 সমর্থিত নয়'); }
  if (cdOffset + cdSize > eocdOffset) { fs.closeSync(fd); throw new ZipError('সূচি-অঞ্চল (central directory) ভুল'); }
  const cd = Buffer.alloc(cdSize);
  fs.readSync(fd, cd, 0, cdSize, cdOffset);
  const entries = []; const anomalies = [];
  let p = 0;
  while (p + 46 <= cdSize && entries.length < 200000) {
    if (cd.readUInt32LE(p) !== 0x02014b50) { anomalies.push('সূচির রেকর্ড ভাঙা'); break; }
    const flags = cd.readUInt16LE(p + 8), method = cd.readUInt16LE(p + 10);
    const crc = cd.readUInt32LE(p + 16), comp = cd.readUInt32LE(p + 20), unc = cd.readUInt32LE(p + 24);
    const n = cd.readUInt16LE(p + 28), x = cd.readUInt16LE(p + 30), c = cd.readUInt16LE(p + 32);
    const off = cd.readUInt32LE(p + 42);
    const name = cd.toString('utf8', p + 46, p + 46 + n);
    entries.push({ name, method, flags, crc, comp, size: unc, off });
    p += 46 + n + x + c;
  }
  if (entries.length !== total) anomalies.push(`সূচির সংখ্যা মিলছে না (${entries.length}/${total})`);
  return { fd, size, entries, anomalies, eocdOffset, cdOffset, cdSize, close: () => fs.closeSync(fd) };
}

// জিপ-স্লিপ, ডুপ্লিকেট নাম (Janus/মাস্টার-কী ধরনের কৌশল), জিপ-বোমা
export function structuralChecks(z) {
  const out = []; const seen = new Set(); let unc = 0;
  for (const e of z.entries) {
    unc += e.size;
    if (/(^|[\\/])\.\.([\\/]|$)|^[\\/]|\\|\0/.test(e.name)) out.push({ id: 'zip-slip', name: e.name });
    if (seen.has(e.name)) out.push({ id: 'dup-name', name: e.name }); else seen.add(e.name);
    if (e.flags & 1) out.push({ id: 'encrypted-entry', name: e.name });
    if (e.size > 1048576 && e.comp > 0 && e.size / e.comp > 150) out.push({ id: 'bomb', name: e.name, ratio: Math.round(e.size / e.comp) });
    if (e.method !== 0 && e.method !== 8) out.push({ id: 'odd-method', name: e.name });
  }
  return { findings: out, uncompressedTotal: unc };
}

function localDataStart(z, e) {
  const h = Buffer.alloc(30);
  fs.readSync(z.fd, h, 0, 30, e.off);
  if (h.readUInt32LE(0) !== 0x04034b50) throw new ZipError('ফাইলের স্থানীয় হেডার ভাঙা: ' + e.name);
  return e.off + 30 + h.readUInt16LE(26) + h.readUInt16LE(28);
}

// পুরো এন্ট্রি (সীমার মধ্যে)
export function readEntry(z, e, max = 64 * 1048576) {
  if (e.size > max) throw new ZipError('এন্ট্রি সীমার চেয়ে বড়: ' + e.name);
  const start = localDataStart(z, e);
  const raw = Buffer.alloc(e.comp);
  fs.readSync(z.fd, raw, 0, e.comp, start);
  if (e.method === 0) return raw;
  return zlib.inflateRawSync(raw, { maxOutputLength: Math.max(e.size, 1) + 1024 });
}

// শুধু শুরুর কয়েক বাইট (ম্যাজিক-নম্বর দেখতে)
export function readHead(z, e, n = 16) {
  const start = localDataStart(z, e);
  const want = e.method === 0 ? Math.min(n, e.comp) : Math.min(e.comp, 4096);
  const raw = Buffer.alloc(want);
  fs.readSync(z.fd, raw, 0, want, start);
  if (e.method === 0) return raw;
  try { return zlib.inflateRawSync(raw, { finishFlush: zlib.constants.Z_SYNC_FLUSH }).subarray(0, n); } catch { return Buffer.alloc(0); }
}
