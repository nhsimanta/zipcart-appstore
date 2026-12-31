package app.zipcart.store;

import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** স্টোরের সার্ভারের সঙ্গে কথা: শুধু https, রিডাইরেক্ট অনুসরণ নেই, আকার-সীমা আছে। ব্যাকগ্রাউন্ড থ্রেড থেকে ডাকুন। */
final class Api {
    final String base, ua; final boolean allowHttp;
    /** লগইন-করা ফোনের টোকেন; শুধু নিজের হোস্টের JSON-অনুরোধে যায় */
    volatile String auth = "";
    /** allowHttp শুধু debug বিল্ডে (res/values-এর allow_http), রিলিজে সবসময় false */
    Api(String base, String ua, boolean allowHttp) { this.base = base.replaceAll("/+$", ""); this.ua = ua; this.allowHttp = allowHttp; }

    String host() { return URI(base).getHost(); }
    private static java.net.URI URI(String s) { return java.net.URI.create(s); }

    /** অ্যাপ যে ঠিকানা থেকে ফাইল নামাবে সেটি স্টোরের নিজের হোস্টের https কি না */
    boolean isOwnHttps(String url) {
        try { java.net.URI u = URI(url); return ("https".equals(u.getScheme()) || (allowHttp && "http".equals(u.getScheme()))) && host().equalsIgnoreCase(u.getHost()) && u.getUserInfo() == null; }
        catch (Exception e) { return false; }
    }

    HttpURLConnection open(String url, String method) throws Exception {
        if (!isOwnHttps(url)) throw new IllegalStateException("অনিরাপদ ঠিকানা — বন্ধ করা হলো");
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(15000); c.setReadTimeout(30000);
        c.setRequestMethod(method);
        c.setRequestProperty("User-Agent", ua);
        c.setRequestProperty("Accept", "application/json");
        return c;
    }

    private static byte[] readAll(InputStream in, int max) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[8192]; int n;
        while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > max) throw new IllegalStateException("উত্তর বেশি বড়"); }
        return o.toByteArray();
    }

    /** স্টোরের নিজের হোস্ট থেকে ছোট ছবি (আইকন) নামায়; সর্বোচ্চ ১ MB */
    byte[] bytes(String path) throws Exception {
        HttpURLConnection c = open(base + path, "GET");
        try {
            if (c.getResponseCode() >= 300) throw new IllegalStateException("ছবি নেই");
            return readAll(c.getInputStream(), 1 << 20);
        } finally { c.disconnect(); }
    }

    JSONObject json(String path, JSONObject body) throws Exception {
        HttpURLConnection c = open(base + path, body == null ? "GET" : "POST");
        try {
            if (!auth.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + auth);
            if (body != null) {
                c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/json");
                try (OutputStream os = c.getOutputStream()) { os.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
            }
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            String s = in == null ? "{}" : new String(readAll(in, 4 << 20), StandardCharsets.UTF_8);
            JSONObject j; try { j = new JSONObject(s); } catch (Exception e) { j = new JSONObject(); }
            if (code >= 300) throw new ApiError(code, j.optString("error", "সার্ভারে সমস্যা (" + code + ")"));
            return j;
        } finally { c.disconnect(); }
    }

    static final class ApiError extends Exception {
        final int code;
        ApiError(int code, String m) { super(m); this.code = code; }
    }
}
