package app.zipcart.store;

import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.Base64;

/** সার্ভারের আসল স্বাক্ষর (Node/OpenSSL) ক্লায়েন্টের Java কোডে মেলে কি না। ব্যবহার: VerifyTest <fixture-dir> */
public class VerifyTest {
    static int fail = 0;
    static void ok(boolean c, String m) { System.out.println((c ? "✓ " : "✗ ") + m); if (!c) fail++; }

    public static void main(String[] a) throws Exception {
        Path d = Paths.get(a[0]);
        JSONObject rel = new JSONObject(new String(Files.readAllBytes(d.resolve("release.json")), StandardCharsets.UTF_8));
        JSONObject key = new JSONObject(new String(Files.readAllBytes(d.resolve("key.json")), StandardCharsets.UTF_8));
        byte[] spki = Base64.getDecoder().decode(key.getString("spki"));
        String sig = rel.getString("signature"); rel.remove("signature"); rel.remove("keyFingerprint");
        byte[] sg = Base64.getDecoder().decode(sig);

        ok(Ed25519.verify(spki, Canon.of(rel).getBytes(StandardCharsets.UTF_8), sg), "সার্ভারের আসল স্বাক্ষর মেলে (বিশেষ অক্ষর, ইমোজি, null সহ)");
        JSONObject t = new JSONObject(rel.toString()); t.put("sha256", "00".repeat(32));
        ok(!Ed25519.verify(spki, Canon.of(t).getBytes(StandardCharsets.UTF_8), sg), "sha256 বদলালে স্বাক্ষর ভাঙে");
        t = new JSONObject(rel.toString()); t.put("versionCode", 8);
        ok(!Ed25519.verify(spki, Canon.of(t).getBytes(StandardCharsets.UTF_8), sg), "versionCode বদলালে স্বাক্ষর ভাঙে");
        byte[] bad = sg.clone(); bad[10] ^= 1;
        ok(!Ed25519.verify(spki, Canon.of(rel).getBytes(StandardCharsets.UTF_8), bad), "স্বাক্ষরের এক বিট বদলালে ভাঙে");
        byte[] bad2 = sg.clone(); bad2[63] |= (byte) 0xf0;
        ok(!Ed25519.verify(spki, Canon.of(rel).getBytes(StandardCharsets.UTF_8), bad2), "S ≥ L হলে প্রত্যাখ্যান");
        byte[] other = spki.clone(); other[20] ^= 1;
        ok(!Ed25519.verify(other, Canon.of(rel).getBytes(StandardCharsets.UTF_8), sg), "অন্য কী-তে মেলে না");
        ok(!Ed25519.verify(spki, new byte[0], new byte[10]), "ভুল দৈর্ঘ্যের স্বাক্ষর প্রত্যাখ্যান");
        ok(Canon.of(new JSONObject("{\"b\":1,\"a\":[true,null,\"x\"]}")).equals("{\"a\":[true,null,\"x\"],\"b\":1}"), "canon: কী সাজানো");
        System.exit(fail == 0 ? 0 : 1);
    }
}
