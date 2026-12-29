import app.zipcart.jatra.Beacon;

/** চালান: bash native/jatra/test/run.sh — Android ছাড়াই Beacon.java যাচাই। */
public class BeaconTest {
  static int fails = 0, n = 0;
  static void ok(boolean c, String what) { n++; if (!c) { fails++; System.out.println("✗ " + what); } }

  public static void main(String[] a) throws Exception {
    String U = "6a617472-612d-4a61-7472-612d424c4531"; // সার্ভারের JATRA_BLE_UUID
    byte[] u = Beacon.uuidBytes(U);
    ok(new String(u, "US-ASCII").equals("jatra-Jatra-BLE1"), "UUID বাইট = \"jatra-Jatra-BLE1\"");

    byte[] d = Beacon.build(u, 0xBEEF, 0x0102);
    ok(d.length == 23 && d[0] == 0x02 && d[1] == 0x15 && d[22] == (byte) -59, "iBeacon কাঠামো ০২ ১৫ … txPower");
    int[] mm = Beacon.parse(d, u);
    ok(mm != null && mm[0] == 0xBEEF && mm[1] == 0x0102, "build → parse একই major/minor");
    ok(Beacon.parse(Beacon.build(u, 0, 0), u)[0] == 0 && Beacon.parse(Beacon.build(u, 65535, 65535), u)[1] == 65535, "সীমা ০ ও ৬৫৫৩৫");

    byte[] other = Beacon.uuidBytes("f7826da6-4fa2-4e98-8024-bc5b71e0893e");
    ok(Beacon.parse(Beacon.build(other, 1, 2), u) == null, "অন্য UUID-এর বিকন উপেক্ষা");
    ok(Beacon.parse(null, u) == null && Beacon.parse(new byte[5], u) == null, "ছোট/খালি ডেটা উপেক্ষা");
    byte[] bad = d.clone(); bad[1] = 0x16; ok(Beacon.parse(bad, u) == null, "iBeacon নয় এমন ডেটা উপেক্ষা");

    byte[] fd = Beacon.filterData(u), fm = Beacon.filterMask();
    boolean match = true; for (int i = 0; i < 23; i++) if ((d[i] & fm[i]) != (fd[i] & fm[i])) match = false;
    ok(match, "স্ক্যান-ফিল্টার যেকোনো major/minor ধরে");
    byte[] o = Beacon.build(other, 1, 2); int same = 0; for (int i = 0; i < 23; i++) if ((o[i] & fm[i]) == (fd[i] & fm[i])) same++;
    ok(same < 23, "স্ক্যান-ফিল্টার অন্য UUID ধরে না");

    try { Beacon.build(u, 70000, 1); ok(false, "major > 65535 প্রত্যাখ্যান"); } catch (IllegalArgumentException e) { ok(true, ""); }
    ok(Beacon.key(1, 2) == 65538L && Beacon.key(65535, 65535) == 4294967295L, "key = major·65536 + minor");

    long t = Beacon.isoMillis("2026-12-29T10:15:00.000Z");
    ok(t == 1798539300000L, "ISO সময় (মিলিসেকেন্ডসহ) " + t);
    ok(Beacon.isoMillis("2026-12-29T10:15:00Z") == 1798539300000L, "ISO সময় (মিলিসেকেন্ড ছাড়া)");
    ok(Beacon.isoMillis("junk") == -1, "ভুল সময় = -1");

    long[] from = { t, t + 60000, t + 120000, t + 180000, t + 240000 };
    ok(Beacon.current(from, t - 1) == -1, "সূচি শুরুর আগে কিছু নয়");
    ok(Beacon.current(from, t) == 0 && Beacon.current(from, t + 61000) == 1 && Beacon.current(from, t + 999999) == 4, "এখনকার মিনিটের এন্ট্রি");
    ok(Beacon.current(new long[] { -1, t }, t + 5) == 1, "ভুল এন্ট্রি বাদ");

    // সার্ভারের সঙ্গে মিল: node-এ beaconIds(secret, vehicle, window) থেকে আসা major/minor (run.sh দেয়)
    if (a.length == 2) {
      int[] p = Beacon.parse(Beacon.build(u, Integer.parseInt(a[0]), Integer.parseInt(a[1])), u);
      ok(p[0] == Integer.parseInt(a[0]) && p[1] == Integer.parseInt(a[1]), "সার্ভারের major/minor অপরিবর্তিত");
    }
    System.out.println((fails == 0 ? "✓ " : "✗ ") + (n - fails) + "/" + n + " Beacon টেস্ট পাস");
    System.exit(fails == 0 ? 0 : 1);
  }
}
