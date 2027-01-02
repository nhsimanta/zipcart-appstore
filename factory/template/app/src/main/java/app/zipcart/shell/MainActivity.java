package app.zipcart.shell;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import java.util.ArrayList;
import java.util.List;

/** ZipCart মোড়ক: শুধু অনুমোদিত হোস্টের https পেইজ, কোনো JS-সেতু নেই, ফাইল-প্রবেশ বন্ধ। */
public class MainActivity extends Activity {
  private WebView web; private ProgressBar bar; private ValueCallback<Uri[]> chooser; private String[] hosts; private PermissionRequest pendingWeb;

  private boolean lockable;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    hosts = getString(R.string.allowed_hosts).split(",");
    FrameLayout root = new FrameLayout(this);
    web = new WebView(this); bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    root.addView(web, new FrameLayout.LayoutParams(-1, -1)); root.addView(bar, new FrameLayout.LayoutParams(-1, 8));
    setContentView(root);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); s.setGeolocationEnabled(getResources().getBoolean(R.bool.allow_location));
    if (android.os.Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true); // Android 7-এ এই মেথড নেই (ক্র্যাশ করত)
    s.setSaveFormData(false);
    lockable = getResources().getBoolean(R.bool.allow_childlock);
    if (lockable) s.setUserAgentString(s.getUserAgentString() + " ZipLock/1"); // পাতা জানে যে "শিশু মোড" আছে
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (ok(u)) return false;
        // শিশু মোড: অনুমোদিত পাতা পুরো পাতার ঠিকানা childlock://on|off দিলে তবেই; ভিতরের ফ্রেম (ভিডিও) পারে না
        if (lockable && "childlock".equals(u.getScheme())) {
          if (r.isForMainFrame() && v.getUrl() != null && ok(Uri.parse(v.getUrl()))) childMode("on".equals(u.getHost()));
          return true;
        }
        // বাইরের লিংক বন্ধ (শিশুদের অ্যাপ): পুরো পাতা কোথাও যায় না; পাতার ভেতরের এমবেড (ভিডিও প্লেয়ার) চলতে পারে
        if (!getResources().getBoolean(R.bool.allow_external)) return r.isForMainFrame();
        if ("https".equals(u.getScheme()) || "tel".equals(u.getScheme()) || "mailto".equals(u.getScheme())) { try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { } }
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) v.loadData("<meta name=viewport content='width=device-width'><body style='font-family:sans-serif;text-align:center;padding:40px'><h3>ইন্টারনেট সংযোগ নেই</h3><p>সংযোগ ঠিক করে আবার চেষ্টা করুন।</p>", "text/html; charset=utf-8", "utf-8");
      }
      @Override public void onReceivedSslError(WebView v, SslErrorHandler h, android.net.http.SslError e) { h.cancel(); }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onProgressChanged(WebView v, int p) { bar.setVisibility(p >= 100 ? View.GONE : View.VISIBLE); bar.setProgress(p); }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (chooser != null) chooser.onReceiveValue(null); chooser = cb;
        try { startActivityForResult(p.createIntent(), 7); } catch (Exception e) { chooser = null; return false; } return true;
      }
      @Override public void onPermissionRequest(PermissionRequest r) {
        if (!ok(r.getOrigin())) { r.deny(); return; }
        List<String> res = new ArrayList<>(), need = new ArrayList<>();
        for (String x : r.getResources()) {
          if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x) && getResources().getBoolean(R.bool.allow_camera)) { res.add(x); need.add(Manifest.permission.CAMERA); }
          if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x) && getResources().getBoolean(R.bool.allow_mic)) { res.add(x); need.add(Manifest.permission.RECORD_AUDIO); }
        }
        if (res.isEmpty()) { r.deny(); return; }
        for (String n : need) if (checkSelfPermission(n) != PackageManager.PERMISSION_GRANTED) { pendingWeb = r; requestPermissions(need.toArray(new String[0]), 8); return; }
        r.grant(res.toArray(new String[0]));
      }
      @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback cb) {
        boolean allow = getResources().getBoolean(R.bool.allow_location) && ok(Uri.parse(o));
        if (allow && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, 9);
        cb.invoke(o, allow, false);
      }
    });
    Uri start = Uri.parse(getString(R.string.start_url));
    Uri link = getIntent() == null ? null : getIntent().getData();
    web.loadUrl(link != null && ok(link) ? link.toString() : start.toString());
    if (lockable && getPreferences(MODE_PRIVATE).getBoolean("child", false)) childMode(true); // ফোন রিস্টার্টের পর আবার পিন
  }
  /** Android-এর নিজের স্ক্রিন পিন: পিন থাকা অবস্থায় অন্য অ্যাপ, ব্রাউজার বা হোমে যাওয়া যায় না। */
  private void childMode(boolean on) {
    getPreferences(MODE_PRIVATE).edit().putBoolean("child", on).apply();
    try { if (on) startLockTask(); else stopLockTask(); } catch (RuntimeException e) { /* কিছু ফোনে পিন বন্ধ থাকতে পারে */ }
  }
  private boolean ok(Uri u) {
    if (u == null || !"https".equals(u.getScheme()) || u.getHost() == null) return false;
    String h = u.getHost().toLowerCase();
    for (String a : hosts) { a = a.trim().toLowerCase(); if (!a.isEmpty() && (h.equals(a) || h.endsWith("." + a))) return true; }
    return false;
  }
  @Override protected void onActivityResult(int c, int r, Intent d) {
    if (c == 7 && chooser != null) { chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r, d)); chooser = null; } else super.onActivityResult(c, r, d);
  }
  @Override public void onRequestPermissionsResult(int c, String[] p, int[] g) {
    if (c == 8 && pendingWeb != null) { boolean all = g.length > 0; for (int x : g) if (x != PackageManager.PERMISSION_GRANTED) all = false; if (all) pendingWeb.grant(pendingWeb.getResources()); else pendingWeb.deny(); pendingWeb = null; }
  }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
