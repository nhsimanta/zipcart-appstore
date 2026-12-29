package app.zipcart.jatra;

import android.content.Context;
import android.webkit.CookieManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * ZipCart সার্ভারের সঙ্গে কথা — শুধু https://<host>, ওয়েবভিউর লগইন-কুকি দিয়েই (আলাদা পাসওয়ার্ড/টোকেন নেই)।
 * নেটওয়ার্ক থ্রেড থেকে ডাকুন।
 */
final class Api {
  static final class Res {
    final int code; final JSONObject json;
    Res(int code, JSONObject json) { this.code = code; this.json = json; }
    boolean ok() { return code >= 200 && code < 300 && json != null; }
    String error() { return json == null ? "NETWORK" : json.optString("error", "HTTP_" + code); }
  }

  private final String base;
  Api(Context c) { base = "https://" + c.getString(R.string.host); }

  Res get(String path) { return call("GET", path, null); }
  Res post(String path, JSONObject body) { return call("POST", path, body); }

  private Res call(String method, String path, JSONObject body) {
    HttpURLConnection h = null;
    try {
      URL u = new URL(base + path);
      if (!"https".equals(u.getProtocol())) return new Res(0, null);
      h = (HttpURLConnection) u.openConnection();
      h.setRequestMethod(method); h.setConnectTimeout(10000); h.setReadTimeout(15000);
      h.setInstanceFollowRedirects(false);
      h.setRequestProperty("Accept", "application/json");
      String cookie = CookieManager.getInstance().getCookie(base);
      if (cookie != null) h.setRequestProperty("Cookie", cookie);
      if (body != null) {
        byte[] b = body.toString().getBytes(StandardCharsets.UTF_8);
        h.setDoOutput(true); h.setRequestProperty("Content-Type", "application/json");
        h.setFixedLengthStreamingMode(b.length);
        try (OutputStream o = h.getOutputStream()) { o.write(b); }
      }
      int code = h.getResponseCode();
      InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream();
      String text = "";
      if (in != null) try (InputStream i = in) {
        ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[4096]; int n; long total = 0;
        while ((n = i.read(buf)) > 0 && (total += n) < 1_000_000) bo.write(buf, 0, n);
        text = bo.toString("UTF-8");
      }
      JSONObject j; try { j = new JSONObject(text); } catch (Exception e) { j = null; }
      return new Res(code, j);
    } catch (Exception e) {
      return new Res(0, null);
    } finally { if (h != null) h.disconnect(); }
  }
}
