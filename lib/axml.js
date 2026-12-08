// Android বাইনারি XML (AndroidManifest.xml ইত্যাদি) পাঠক — শূন্য-নির্ভরতা, সীমা-সচেতন
export class AxmlError extends Error {}

const RES_ATTR = { 0x01010003: 'name', 0x0101021b: 'versionCode', 0x0101021c: 'versionName', 0x0101020c: 'minSdkVersion', 0x01010270: 'targetSdkVersion', 0x0101000f: 'debuggable', 0x01010280: 'allowBackup', 0x010104ec: 'usesCleartextTraffic', 0x01010010: 'exported', 0x01010006: 'permission', 0x01010527: 'networkSecurityConfig' };

function readPool(b, o) {
  const hdr = b.readUInt16LE(o + 2), count = b.readUInt32LE(o + 8), flags = b.readUInt32LE(o + 16), sStart = b.readUInt32LE(o + 20);
  const utf8 = (flags & 0x100) !== 0;
  if (count > 500000) throw new AxmlError('স্ট্রিং-পুল অতি বড়');
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    let p = o + sStart + b.readUInt32LE(o + hdr + i * 4);
    if (utf8) {
      let l = b[p++]; if (l & 0x80) l = ((l & 0x7f) << 8) | b[p++];
      let bl = b[p++]; if (bl & 0x80) bl = ((bl & 0x7f) << 8) | b[p++];
      out[i] = b.toString('utf8', p, p + bl);
    } else {
      let l = b.readUInt16LE(p); p += 2;
      if (l & 0x8000) { l = ((l & 0x7fff) << 16) | b.readUInt16LE(p); p += 2; }
      out[i] = b.toString('utf16le', p, p + l * 2);
    }
  }
  return out;
}

// ফেরত: { tag, attrs:{}, children:[] }
export function parseAxml(b, maxElements = 100000) {
  if (b.length < 8 || b.readUInt16LE(0) !== 0x0003) throw new AxmlError('বাইনারি XML নয়');
  let o = b.readUInt16LE(2), pool = [], resMap = [], root = null, n = 0;
  const stack = [];
  while (o + 8 <= b.length) {
    const type = b.readUInt16LE(o), size = b.readUInt32LE(o + 4);
    if (size < 8 || o + size > b.length) throw new AxmlError('খণ্ডের মাপ ভুল');
    if (type === 0x0001) pool = readPool(b, o);
    else if (type === 0x0180) { for (let i = 8; i + 4 <= size; i += 4) resMap.push(b.readUInt32LE(o + i)); }
    else if (type === 0x0102) {
      if (++n > maxElements) throw new AxmlError('উপাদান অতি বেশি');
      const nameIdx = b.readUInt32LE(o + 20), aStart = b.readUInt16LE(o + 24), aSize = b.readUInt16LE(o + 26), aCount = b.readUInt16LE(o + 28);
      const el = { tag: pool[nameIdx] ?? '?', attrs: {}, children: [] };
      for (let i = 0; i < aCount; i++) {
        const a = o + 16 + aStart + i * aSize;
        const nm = b.readUInt32LE(a + 4), raw = b.readInt32LE(a + 8), dt = b[a + 15], data = b.readUInt32LE(a + 16);
        let key = pool[nm]; if (!key) key = RES_ATTR[resMap[nm]] || ('res' + (resMap[nm] || nm));
        let val;
        if (dt === 0x03) val = pool[data] ?? pool[raw]; else if (dt === 0x12) val = data !== 0; else if (dt === 0x10) val = data | 0; else if (dt === 0x11) val = data >>> 0; else if (dt === 0x01) val = '@ref:' + (data >>> 0).toString(16); else val = raw >= 0 ? pool[raw] : data;
        el.attrs[key] = val;
      }
      (stack.length ? stack[stack.length - 1].children : null)?.push(el);
      if (!root) root = el;
      stack.push(el);
    } else if (type === 0x0103) stack.pop();
    o += size;
  }
  if (!root) throw new AxmlError('মূল উপাদান নেই');
  return root;
}

export const walk = (el, fn, parent = null) => { fn(el, parent); for (const c of el.children) walk(c, fn, el); };
