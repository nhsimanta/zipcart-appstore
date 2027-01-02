package app.zipcart.store;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import android.util.Base64;
import java.util.List;

/** স্টোরের যুক্তি: তালিকা আনা, স্বাক্ষরিত রিলিজ যাচাই, নামানো + SHA-256 মেলানো, ইনস্টল-করা অ্যাপের যাচাই। */
final class Store {
    interface Progress { void on(long got, long total); }

    static final class Item {
        String id, name, tagline, description, color, pkg, version, status, verdict, grade, state;
        boolean downloadable;
        List<String> perms = new ArrayList<>();
        // ডিভাইস-পাশের তথ্য
        int installedCode = -1; String installedSigner = "", installedSha = "";
        // /api/check-এর রায়
        String checkStatus = "", checkNote = ""; int latest;
        boolean installed() { return installedCode >= 0; }
        boolean live() { return "live".equals(status) && downloadable; }
    }

    private final Context ctx; final Api api; private final SharedPreferences sp;
    Store(Context c, String baseUrl) { ctx = c.getApplicationContext(); api = new Api(baseUrl, "ZipStore/" + ctx.getString(R.string.app_ver), ctx.getResources().getBoolean(R.bool.allow_http)); sp = ctx.getSharedPreferences("zipstore", Context.MODE_PRIVATE); }

    static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x)); return s.toString(); }

    // ---------- তালিকা ----------
    List<Item> load() throws Exception {
        JSONArray arr = api.json("/api/apps", null).getJSONArray("apps");
        List<Item> out = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject a = arr.getJSONObject(i), sec = a.optJSONObject("security"), lab = sec == null ? null : sec.optJSONObject("label");
            Item it = new Item();
            it.id = a.optString("id"); it.name = a.optString("name"); it.tagline = a.optString("tagline"); it.description = a.optString("description");
            it.color = a.optString("color", "#0b5d3b"); it.pkg = a.optString("package", labPkg(lab)); it.version = a.optString("version"); it.status = a.optString("status");
            it.state = sec == null ? "" : sec.optString("state"); it.downloadable = sec != null && sec.optBoolean("downloadable");
            it.verdict = lab == null ? "" : lab.optString("verdict"); it.grade = lab == null ? "" : lab.optString("grade");
            JSONArray p = a.optJSONArray("permissions"); if (p != null) for (int k = 0; k < p.length(); k++) it.perms.add(p.optString(k));
            if (it.id.isEmpty() || !it.id.matches("[a-z0-9-]+")) continue;
            out.add(it);
        }
        return out;
    }
    private static String labPkg(JSONObject l) { return l == null ? "" : l.optString("package"); }

    // ---------- ফোনে ইনস্টল-করা অবস্থা ----------
    void inspectInstalled(List<Item> items) {
        PackageManager pm = ctx.getPackageManager();
        for (Item it : items) {
            it.installedCode = -1; it.installedSigner = ""; it.installedSha = "";
            if (it.pkg.isEmpty()) continue;
            try {
                PackageInfo pi = Build.VERSION.SDK_INT >= 28 ? pm.getPackageInfo(it.pkg, PackageManager.GET_SIGNING_CERTIFICATES) : pm.getPackageInfo(it.pkg, PackageManager.GET_SIGNATURES);
                it.installedCode = (int) (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
                Signature[] sg = Build.VERSION.SDK_INT >= 28 ? (pi.signingInfo == null ? null : pi.signingInfo.getApkContentsSigners()) : pi.signatures;
                if (sg != null && sg.length > 0) it.installedSigner = hex(MessageDigest.getInstance("SHA-256").digest(sg[0].toByteArray()));
                it.installedSha = fileSha(new File(pi.applicationInfo.sourceDir));
            } catch (PackageManager.NameNotFoundException e) { /* ইনস্টল নেই */ } catch (Exception e) { /* এই অ্যাপ বাদ */ }
        }
    }

    /** ইনস্টল-করা অ্যাপগুলো স্টোরের /api/check-এ পাঠিয়ে রায় বসায় (প্রত্যাহার / নকল সাইনার / হালনাগাদ) */
    void check(List<Item> items) throws Exception {
        JSONArray apps = new JSONArray(); List<Item> sent = new ArrayList<>();
        for (Item it : items) if (it.installed()) {
            apps.put(new JSONObject().put("package", it.pkg).put("versionCode", it.installedCode).put("signer", it.installedSigner).put("sha256", it.installedSha)); sent.add(it);
        }
        if (sent.isEmpty()) return;
        JSONArray res = api.json("/api/check", new JSONObject().put("apps", apps)).getJSONArray("results");
        for (int i = 0; i < res.length() && i < sent.size(); i++) {
            JSONObject r = res.getJSONObject(i); Item it = sent.get(i);
            if (!it.pkg.equals(r.optString("package"))) continue;
            it.checkStatus = r.optString("status"); it.checkNote = r.optString("note"); it.latest = r.optInt("latest");
        }
    }

    static String fileSha(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) md.update(b, 0, n); }
        return hex(md.digest());
    }

    // ---------- স্টোরের কী (পিন) ----------
    /** কী-র ফিঙ্গারপ্রিন্ট সার্ভারের দাবি নয়, নিজে হিসাব করা। বিল্ডে দেওয়া থাকলে সেটির সঙ্গে মেলাতে হয়; না থাকলে প্রথমবার পিন, পরে বদলালে বন্ধ। */
    private byte[] trustedKey() throws Exception {
        JSONObject k = api.json("/api/store-key", null);
        if (!"Ed25519".equals(k.optString("alg"))) throw new SecurityException("স্টোরের কী চেনা গেল না");
        byte[] spki = Base64.decode(k.getString("spki"), Base64.DEFAULT);
        String fp = hex(MessageDigest.getInstance("SHA-256").digest(spki));
        String bundled = ctx.getString(R.string.store_key_fp).trim().toLowerCase();
        if (!bundled.isEmpty() && !bundled.equals(fp)) throw new SecurityException("স্টোরের কী অ্যাপে বাঁধা কী-র সঙ্গে মেলেনি — ডাউনলোড বন্ধ");
        String pinned = sp.getString("key_fp", "");
        if (pinned.isEmpty()) sp.edit().putString("key_fp", fp).apply();
        else if (!pinned.equals(fp)) throw new SecurityException("স্টোরের স্বাক্ষর-কী বদলে গেছে — নিরাপত্তার জন্য ডাউনলোড বন্ধ। স্টোর কর্তৃপক্ষের সঙ্গে যোগাযোগ করুন।");
        return spki;
    }

    // ---------- যাচাই-করা রিলিজ ----------
    JSONObject release(String id) throws Exception {
        if (!id.matches("[a-z0-9-]{2,60}")) throw new SecurityException("অ্যাপ-আইডি ভুল");
        JSONObject rel;
        try { rel = api.json("/api/apps/" + id + "/release", null); }
        catch (Api.ApiError e) { throw new IllegalStateException(e.code == 404 ? "এই অ্যাপের ডাউনলোড এখন চালু নেই" : e.getMessage()); }
        byte[] spki = trustedKey();
        String sig = rel.optString("signature"); JSONObject body = new JSONObject(rel.toString());
        body.remove("signature"); body.remove("keyFingerprint");
        if (sig.isEmpty() || !Ed25519.verify(spki, Canon.of(body).getBytes(StandardCharsets.UTF_8), Base64.decode(sig, Base64.DEFAULT)))
            throw new SecurityException("স্টোরের স্বাক্ষর মেলেনি — ডাউনলোড বন্ধ করা হলো");
        if (!id.equals(rel.optString("id")) || !rel.optString("sha256").matches("[a-f0-9]{64}") || rel.optLong("size") <= 0 || rel.optLong("size") > (400L << 20))
            throw new SecurityException("রিলিজ-তথ্য ভুল");
        if (!rel.optString("package").matches("[A-Za-z0-9_.]{3,150}")) throw new SecurityException("প্যাকেজ-নাম ভুল");
        return rel;
    }

    /** ইনস্টলের আগে ফাইলটির ভেতরের প্যাকেজ-নাম, সংস্করণ ও সাইনার স্বাক্ষরিত রিলিজ-তথ্যের সঙ্গে মেলায় (দ্বিতীয় স্তর) */
    private void verifyArchive(File f, JSONObject rel) throws Exception {
        android.content.pm.PackageManager pm = ctx.getPackageManager();
        boolean v28 = android.os.Build.VERSION.SDK_INT >= 28;
        android.content.pm.PackageInfo pi = pm.getPackageArchiveInfo(f.getPath(), v28 ? android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES : android.content.pm.PackageManager.GET_SIGNATURES);
        if (pi == null) throw new SecurityException("✗ ফাইলটি সঠিক APK নয় — ইনস্টল বন্ধ");
        if (!rel.getString("package").equals(pi.packageName)) throw new SecurityException("✗ ফাইলের প্যাকেজ-নাম রিলিজ-তথ্যের সঙ্গে মেলেনি — ইনস্টল বন্ধ");
        long vc = android.os.Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
        if (vc != rel.optLong("versionCode")) throw new SecurityException("✗ ফাইলের সংস্করণ রিলিজ-তথ্যের সঙ্গে মেলেনি — ইনস্টল বন্ধ");
        String want = rel.optString("signerSha256").toLowerCase();
        if (want.isEmpty()) throw new SecurityException("✗ রিলিজে সাইনার-তথ্য নেই — ইনস্টল বন্ধ");
        android.content.pm.Signature[] sg = v28 ? (pi.signingInfo == null ? null : pi.signingInfo.getApkContentsSigners()) : pi.signatures;
        if (sg == null || sg.length != 1 || !hex(MessageDigest.getInstance("SHA-256").digest(sg[0].toByteArray())).equals(want)) throw new SecurityException("✗ ফাইলের সাইনার স্টোরের যাচাই-করা সাইনারের সঙ্গে মেলেনি — ইনস্টল বন্ধ");
    }

    /** নামিয়ে SHA-256 ও আকার মেলায়। না মিললে ফাইল মুছে ব্যতিক্রম দেয়। */
    File download(JSONObject rel, Progress pr) throws Exception {
        String url = rel.getString("url"); long size = rel.getLong("size");
        File dir = new File(ctx.getCacheDir(), "apk"); dir.mkdirs();
        File part = new File(dir, rel.getString("id") + ".apk.part"), fin = new File(dir, rel.getString("id") + ".apk");
        part.delete(); fin.delete();
        HttpURLConnection c = api.open(url, "GET");
        try {
            if (c.getResponseCode() != 200) throw new IllegalStateException("ডাউনলোড ব্যর্থ (" + c.getResponseCode() + ")");
            MessageDigest md = MessageDigest.getInstance("SHA-256"); long got = 0;
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part)) {
                byte[] b = new byte[65536]; int n;
                while ((n = in.read(b)) > 0) {
                    got += n; if (got > size) throw new SecurityException("ফাইল প্রত্যাশার চেয়ে বড়");
                    md.update(b, 0, n); out.write(b, 0, n); pr.on(got, size);
                }
            }
            if (got != size || !hex(md.digest()).equals(rel.getString("sha256"))) { part.delete(); throw new SecurityException("✗ ফাইল মেলেনি (পথে বদলে যেতে পারে) — ইনস্টল করা হয়নি"); }
        } catch (Exception e) { part.delete(); throw e; } finally { c.disconnect(); }
        if (!part.renameTo(fin)) throw new IllegalStateException("ফাইল রাখা গেল না");
        Installer.mark(ctx, "নামানো APK-র সাইনার পড়া");
        try { verifyArchive(fin, rel); } catch (Exception e) { fin.delete(); throw e; }
        try { api.json("/api/apps/" + rel.getString("id") + "/get?k=android", new JSONObject()); } catch (Exception ignore) { /* গণনা জরুরি নয় */ }
        return fin;
    }

    void report(String id, String reason, String note) throws Exception {
        api.json("/api/apps/" + id + "/report", new JSONObject().put("reason", reason).put("note", note));
    }
}
