package app.zipcart.jatra;

/**
 * iBeacon-এর বাইট — Android-নির্ভরতা ছাড়া, তাই সাধারণ javac-এ টেস্ট হয় (test/BeaconTest.java)।
 * Apple-এর manufacturer data (company 0x004C): 02 15 | UUID(16) | major(2) | minor(2) | txPower(1)।
 * যাত্রার একটাই স্থির UUID (সার্ভারের src/engine/transitBle.ts JATRA_BLE_UUID); major/minor প্রতি মিনিটে বদলায়।
 */
public final class Beacon {
  private Beacon() {}
  public static final int APPLE = 0x004C;
  /** বাসের ভেতরের দূরত্ব ১ মিটারে প্রত্যাশিত RSSI (সাধারণ ফোনের মান)। */
  public static final byte MEASURED_POWER = (byte) -59;

  public static byte[] uuidBytes(String uuid) {
    String h = uuid.replace("-", "");
    if (h.length() != 32) throw new IllegalArgumentException("uuid");
    byte[] b = new byte[16];
    for (int i = 0; i < 16; i++) b[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
    return b;
  }

  /** বিজ্ঞাপনের জন্য manufacturer data (company id বাদে, ২৩ বাইট)। */
  public static byte[] build(byte[] uuid, int major, int minor) {
    if (major < 0 || major > 0xffff || minor < 0 || minor > 0xffff) throw new IllegalArgumentException("major/minor");
    byte[] d = new byte[23];
    d[0] = 0x02; d[1] = 0x15;
    System.arraycopy(uuid, 0, d, 2, 16);
    d[18] = (byte) (major >> 8); d[19] = (byte) major;
    d[20] = (byte) (minor >> 8); d[21] = (byte) minor;
    d[22] = MEASURED_POWER;
    return d;
  }

  /** শোনা manufacturer data যাত্রার হলে {major, minor}, নইলে null। */
  public static int[] parse(byte[] d, byte[] uuid) {
    if (d == null || d.length < 23 || d[0] != 0x02 || d[1] != 0x15) return null;
    for (int i = 0; i < 16; i++) if (d[2 + i] != uuid[i]) return null;
    return new int[] { ((d[18] & 0xff) << 8) | (d[19] & 0xff), ((d[20] & 0xff) << 8) | (d[21] & 0xff) };
  }

  /** স্ক্যান-ফিল্টার: শুধু যাত্রার UUID মিললেই ফোন জাগে (স্ক্রিন বন্ধ থাকলেও Android-এ ফিল্টার লাগে)। */
  public static byte[] filterData(byte[] uuid) { return build(uuid, 0, 0); }
  public static byte[] filterMask() {
    byte[] m = new byte[23];
    for (int i = 0; i < 18; i++) m[i] = (byte) 0xff;
    return m;
  }

  /** major·65536 + minor — একই বাসের একই মিনিটের সংকেত এক চাবিতে। */
  public static long key(int major, int minor) { return major * 65536L + minor; }

  /** সার্ভারের ISO সময় ("2026-12-29T10:15:00.000Z") → epoch ms; ভুল হলে -1। */
  public static long isoMillis(String s) {
    try {
      java.text.SimpleDateFormat f = new java.text.SimpleDateFormat(s.indexOf('.') > 0 ? "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'" : "yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US);
      f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
      return f.parse(s).getTime();
    } catch (Exception e) { return -1; }
  }

  /** সূচির [from…] থেকে এখনকার এন্ট্রি: from ≤ now-এর মধ্যে সর্বশেষ; কোনোটি না হলে -1। */
  public static int current(long[] from, long now) {
    int best = -1;
    for (int i = 0; i < from.length; i++) if (from[i] >= 0 && from[i] <= now && (best < 0 || from[i] >= from[best])) best = i;
    return best;
  }
}
