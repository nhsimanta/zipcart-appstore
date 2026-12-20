// APK সাইনিং ব্লক (v2/v3) পাঠ ও *আসল* সিগনেচার যাচাই (শুধু সার্টিফিকেট দেখানো নয়)।
// কাজ: APK-র বিষয়বস্তুর চাঙ্ক-ডাইজেস্ট নতুন করে বের করে সাইন-করা ডাইজেস্টের সঙ্গে মেলায়,
// তারপর সার্টিফিকেটের পাবলিক-কী দিয়ে সিগনেচার যাচাই করে। পরিবর্তিত APK এখানে ধরা পড়ে।
import fs from 'node:fs';
import crypto from 'node:crypto';

const MAGIC = 'APK Sig Block 42';
const ID_V2 = 0x7109871a, ID_V3 = 0xf05368c0, ID_V31 = 0x1b93ad61;
const ALGOS = {
  0x0101: { hash: 'sha256', pss: 32 }, 0x0102: { hash: 'sha512', pss: 64 },
  0x0103: { hash: 'sha256' }, 0x0104: { hash: 'sha512' },
  0x0201: { hash: 'sha256', ec: true }, 0x0202: { hash: 'sha512', ec: true },
};

const lp = (b, o) => { const n = b.readUInt32LE(o); if (o + 4 + n > b.length) throw new Error('দৈর্ঘ্য-উপসর্গ ভুল'); return { v: b.subarray(o + 4, o + 4 + n), next: o + 4 + n }; };
const seq = b => { const a = []; let o = 0; while (o < b.length) { const r = lp(b, o); a.push(r.v); o = r.next; } return a; };

export function readSigningBlock(z) {
  const { fd, cdOffset } = z;
  if (cdOffset < 32) return null;
  const f = Buffer.alloc(24); fs.readSync(fd, f, 0, 24, cdOffset - 24);
  if (f.toString('latin1', 8, 24) !== MAGIC) return null;
  const sz = Number(f.readBigUInt64LE(0));
  const start = cdOffset - sz - 8;
  if (start < 0 || sz < 32) return null;
  const buf = Buffer.alloc(sz - 24); fs.readSync(fd, buf, 0, buf.length, start + 8);
  const pairs = []; let o = 0;
  while (o + 12 <= buf.length) {
    const len = Number(buf.readBigUInt64LE(o)); if (len < 4 || o + 8 + len > buf.length) break;
    pairs.push({ id: buf.readUInt32LE(o + 8), value: buf.subarray(o + 12, o + 8 + len) });
    o += 8 + len;
  }
  return { start, pairs };
}

function parseSigners(value, v3) {
  const signers = [];
  for (const s of seq(lp(value, 0).v)) {
    const sd = lp(s, 0); let o = sd.next;
    if (v3) o += 8; // minSdk, maxSdk
    const sigs = lp(s, o); o = sigs.next;
    const pk = lp(s, o);
    const dg = lp(sd.v, 0), ce = lp(sd.v, dg.next);
    const digests = seq(dg.v).map(d => ({ algo: d.readUInt32LE(0), digest: lp(d, 4).v }));
    const certs = seq(ce.v);
    const signatures = seq(sigs.v).map(x => ({ algo: x.readUInt32LE(0), sig: lp(x, 4).v }));
    signers.push({ signedData: sd.v, digests, certs, signatures, publicKey: pk.v });
  }
  return signers;
}

// পুরো ফাইলের চাঙ্ক-ডাইজেস্ট (১ MB চাঙ্ক, তিন অঞ্চল)
function contentDigest(z, sigStart, hash) {
  const { fd, cdOffset, cdSize, eocdOffset, size } = z;
  const chunks = []; let count = 0;
  const CH = 1048576, buf = Buffer.alloc(CH);
  const region = (from, to, patch) => {
    for (let o = from; o < to; o += CH) {
      const n = Math.min(CH, to - o); fs.readSync(fd, buf, 0, n, o);
      const d = patch ? patch(o, buf, n) : buf.subarray(0, n);
      const h = crypto.createHash(hash); const hd = Buffer.alloc(5); hd[0] = 0xa5; hd.writeUInt32LE(d.length, 1);
      h.update(hd); h.update(d); chunks.push(h.digest()); count++;
    }
  };
  region(0, sigStart);
  region(cdOffset, cdOffset + cdSize);
  // EOCD: সূচির অবস্থান-ক্ষেত্র = সাইনিং-ব্লকের শুরু
  region(eocdOffset, size, (o, b, n) => { const c = Buffer.from(b.subarray(0, n)); c.writeUInt32LE(sigStart, 16); return c; });
  const top = crypto.createHash(hash); const th = Buffer.alloc(5); th[0] = 0x5a; th.writeUInt32LE(count, 1);
  top.update(th); for (const c of chunks) top.update(c);
  return top.digest();
}

function certInfo(der) {
  const x = new crypto.X509Certificate(der);
  const k = x.publicKey; const det = k.asymmetricKeyDetails || {};
  return {
    sha256: x.fingerprint256.replace(/:/g, '').toLowerCase(),
    subject: x.subject.replace(/\n/g, ', '), issuer: x.issuer.replace(/\n/g, ', '),
    validFrom: new Date(x.validFrom).toISOString().slice(0, 10), validTo: new Date(x.validTo).toISOString().slice(0, 10),
    keyType: k.asymmetricKeyType, keyBits: det.modulusLength || (det.namedCurve ? det.namedCurve : null),
    debug: /CN=Android Debug/i.test(x.subject), selfSigned: x.subject === x.issuer,
  };
}

// ফেরত: { schemes:{v1,v2,v3}, signers:[certInfo], verified: true|false|null, errors:[] }
export function verifyApk(z, names) {
  const out = { schemes: { v1: names.some(n => /^META-INF\/.+\.(RSA|DSA|EC)$/i.test(n)) && names.includes('META-INF/MANIFEST.MF'), v2: false, v3: false }, signers: [], verified: null, errors: [] };
  const blk = readSigningBlock(z);
  if (!blk) { out.errors.push(out.schemes.v1 ? 'শুধু পুরনো v1 সিগনেচার: পূর্ণ যাচাই সম্ভব নয়' : 'কোনো সিগনেচার নেই'); out.verified = out.schemes.v1 ? null : false; return out; }
  let ok = true, checked = 0; const seen = new Set();
  for (const p of blk.pairs) {
    const v3 = p.id === ID_V3 || p.id === ID_V31;
    if (p.id !== ID_V2 && !v3) continue;
    out.schemes[v3 ? 'v3' : 'v2'] = true;
    let signers; try { signers = parseSigners(p.value, v3); } catch (e) { out.errors.push('সাইনার-ব্লক ভাঙা: ' + e.message); ok = false; continue; }
    if (!signers.length) { out.errors.push('কোনো সাইনার নেই'); ok = false; }
    for (const s of signers) {
      let cert; try { cert = certInfo(s.certs[0]); if (!seen.has(cert.sha256)) { seen.add(cert.sha256); out.signers.push(cert); } } catch { out.errors.push('সার্টিফিকেট পড়া যায়নি'); ok = false; continue; }
      let pub; try { pub = crypto.createPublicKey({ key: s.publicKey, format: 'der', type: 'spki' }); const cpk = new crypto.X509Certificate(s.certs[0]).publicKey; if (!pub.equals(cpk)) { out.errors.push('সাইনারের পাবলিক-কী সার্টিফিকেটের সঙ্গে মেলেনি'); ok = false; continue; } } catch { out.errors.push('পাবলিক-কী পড়া যায়নি'); ok = false; continue; }
      let any = false;
      for (const sg of s.signatures) {
        const a = ALGOS[sg.algo]; if (!a) continue;
        any = true; checked++;
        const opts = a.pss ? { key: pub, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: a.pss } : pub;
        let good = false; try { good = crypto.verify(a.hash, s.signedData, opts, sg.sig); } catch { good = false; }
        if (!good) { out.errors.push('সিগনেচার মেলেনি (algo 0x' + sg.algo.toString(16) + ')'); ok = false; continue; }
        const want = s.digests.find(d => d.algo === sg.algo)?.digest;
        if (!want) { out.errors.push('ডাইজেস্ট অনুপস্থিত'); ok = false; continue; }
        const got = contentDigest(z, blk.start, a.hash);
        if (!got.equals(want)) { out.errors.push('APK-র বিষয়বস্তু সাইনের পরে বদলানো হয়েছে (ডাইজেস্ট মেলেনি)'); ok = false; }
      }
      if (!any) { out.errors.push('সমর্থিত সিগনেচার-অ্যালগরিদম নেই'); ok = false; }
    }
  }
  if (!out.schemes.v2 && !out.schemes.v3) { out.errors.push('সাইনিং-ব্লকে v2/v3 নেই'); ok = false; }
  out.verified = ok && checked > 0;
  return out;
}
