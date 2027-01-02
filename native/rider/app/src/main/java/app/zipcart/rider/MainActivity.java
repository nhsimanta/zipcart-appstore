package app.zipcart.rider;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.webkit.*;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * ZipCart চালক: হার্ডেন্ড WebView (শুধু অনুমোদিত হোস্টের https, কোনো JS-সেতু নেই, ফাইল-প্রবেশ বন্ধ) — PIN, ছবি, কোড,
 * আয় ওয়েবের পাতাতেই — আর নিচে একটি নেটিভ বার: ডিউটি শুরু/শেষ।
 */
public class MainActivity extends Activity implements SharedPreferences.OnSharedPreferenceChangeListener {
  private WebView web; private ProgressBar bar; private ValueCallback<Uri[]> chooser; private String[] hosts; private PermissionRequest pendingWeb;
  private TextView status; private Button action; private Api api;
  private final ExecutorService net = Executors.newSingleThreadExecutor();
  private final Handler main = new Handler(Looper.getMainLooper());
  private String vehicleId, vehicleReg; private boolean startAfterPerms;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    api = new Api(this);
    Notes.channels(this);
    hosts = getString(R.string.allowed_hosts).split(",");

    LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
    FrameLayout webBox = new FrameLayout(this);
    web = new WebView(this); bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    webBox.addView(web, new FrameLayout.LayoutParams(-1, -1)); webBox.addView(bar, new FrameLayout.LayoutParams(-1, 8));
    root.addView(webBox, new LinearLayout.LayoutParams(-1, 0, 1f));
    root.addView(makeBar(), new LinearLayout.LayoutParams(-1, -2));
    setContentView(root);

    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); s.setGeolocationEnabled(true);
    if (Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true); // Android 7-এ এই মেথড নেই (ক্র্যাশ করত)
    s.setSaveFormData(false);
    s.setUserAgentString(s.getUserAgentString() + " ZipCartRider/1"); // ওয়েবের চালক-পর্দা বোঝে ডিউটি অ্যাপের হাতে
    CookieManager.getInstance().setAcceptCookie(true);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (ok(u)) return false;
        if ("https".equals(u.getScheme()) || "tel".equals(u.getScheme()) || "mailto".equals(u.getScheme())) { try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { } }
        return true;
      }
      @Override public void onPageFinished(WebView v, String url) { CookieManager.getInstance().flush(); }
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
        List<String> res = new ArrayList<>();
        for (String x : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) res.add(x); // ছবি তোলার ক্যামেরা
        if (res.isEmpty()) { r.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { pendingWeb = r; requestPermissions(new String[] { Manifest.permission.CAMERA }, 8); return; }
        r.grant(res.toArray(new String[0]));
      }
      @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback cb) {
        boolean allow = ok(Uri.parse(o));
        if (allow && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED)
          requestPermissions(new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, 9);
        cb.invoke(o, allow, false);
      }
    });
    open(getIntent());
  }

  private void open(Intent i) {
    Uri link = i == null ? null : i.getData();
    web.loadUrl(link != null && ok(link) ? link.toString() : "https://" + getString(R.string.host) + Notes.DRIVE_PATH);
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); if (i != null && i.getData() != null) open(i); }

  private boolean ok(Uri u) {
    if (u == null || !"https".equals(u.getScheme()) || u.getHost() == null) return false;
    String h = u.getHost().toLowerCase(java.util.Locale.ROOT);
    for (String a : hosts) { a = a.trim().toLowerCase(java.util.Locale.ROOT); if (!a.isEmpty() && (h.equals(a) || h.endsWith("." + a))) return true; }
    return false;
  }

  private View makeBar() {
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.HORIZONTAL); l.setGravity(Gravity.CENTER_VERTICAL);
    int pad = dp(10); l.setPadding(dp(14), pad, dp(10), pad); l.setBackgroundColor(getColor(R.color.brand));
    status = new TextView(this); status.setTextColor(Color.WHITE); status.setTextSize(14);
    action = new Button(this); action.setAllCaps(false);
    l.addView(status, new LinearLayout.LayoutParams(0, -2, 1f));
    l.addView(action, new LinearLayout.LayoutParams(-2, -2));
    action.setOnClickListener(v -> onAction());
    return l;
  }
  private int dp(int x) { return Math.round(x * getResources().getDisplayMetrics().density); }

  private void render() {
    boolean on = DutyService.alive;
    String st = Notes.prefs(this).getString(Notes.K_STATUS, null);
    String reg = Notes.prefs(this).getString(Notes.K_VEHICLE_REG, "");
    status.setText(on ? reg + " · " + (st == null ? getString(R.string.duty_starting) : st) : getString(R.string.duty_off));
    action.setText(on ? R.string.duty_stop : R.string.duty_start);
  }

  @Override protected void onResume() {
    super.onResume();
    Notes.prefs(this).registerOnSharedPreferenceChangeListener(this);
    render();
  }
  @Override protected void onPause() {
    Notes.prefs(this).unregisterOnSharedPreferenceChangeListener(this);
    CookieManager.getInstance().flush();
    super.onPause();
  }
  @Override public void onSharedPreferenceChanged(SharedPreferences p, String k) { main.post(this::render); }

  private void onAction() {
    if (!DutyService.alive) { chooseVehicle(); return; }
    if (!Notes.prefs(this).getBoolean(Notes.K_ACTIVE, false)) { stopDuty(); return; }
    new AlertDialog.Builder(this).setTitle(R.string.stop_in_ride_title).setMessage(R.string.stop_in_ride)
        .setPositiveButton(R.string.duty_stop, (d, w) -> stopDuty()).setNegativeButton(R.string.cancel, null).show();
  }
  private void stopDuty() {
    stopService(new Intent(this, DutyService.class));
    action.postDelayed(this::render, 300);
  }

  private void chooseVehicle() {
    action.setEnabled(false);
    net.execute(() -> {
      Api.Res r = api.get("/api/jatra/app/vehicles");
      main.post(() -> {
        action.setEnabled(true);
        if (r.code == 401) { toast(getString(R.string.signin_again)); return; }
        if (!r.ok()) { toast(getString(R.string.net_error)); return; }
        JSONArray vs = r.json.optJSONArray("vehicles");
        List<String> ids = new ArrayList<>(), regs = new ArrayList<>(), names = new ArrayList<>();
        for (int i = 0; vs != null && i < vs.length(); i++) {
          JSONObject v = vs.optJSONObject(i);
          if (v == null || !v.optBoolean("isRide")) continue; // রুটের বাস-লেগুনা ক্রু অ্যাপে
          String label = v.isNull("label") ? "" : v.optString("label", "");
          ids.add(v.optString("id")); regs.add(v.optString("regNumber"));
          names.add(v.optString("regNumber") + (label.isEmpty() ? "" : " — " + label));
        }
        if (ids.isEmpty()) { toast(getString(R.string.duty_no_vehicle)); return; }
        new AlertDialog.Builder(this).setTitle(R.string.duty_pick).setItems(names.toArray(new String[0]), (d, w) -> {
          vehicleId = ids.get(w); vehicleReg = regs.get(w);
          withPerms();
        }).setNegativeButton(R.string.cancel, null).show();
      });
    });
  }

  // ---- অনুমতি ----
  private boolean granted(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
  private void withPerms() {
    List<String> need = new ArrayList<>();
    if (!granted(Manifest.permission.ACCESS_FINE_LOCATION)) { need.add(Manifest.permission.ACCESS_FINE_LOCATION); need.add(Manifest.permission.ACCESS_COARSE_LOCATION); }
    if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS)) need.add(Manifest.permission.POST_NOTIFICATIONS);
    if (need.isEmpty()) { startDuty(); return; }
    startAfterPerms = true; requestPermissions(need.toArray(new String[0]), 10);
  }
  private void startDuty() {
    // নোটিফিকেশন বন্ধ থাকলে অফার বাজবে না — ডিউটি শুরুই করা হয় না
    NotificationManager nm = getSystemService(NotificationManager.class);
    if (!nm.areNotificationsEnabled()) { toast(getString(R.string.need_notifications)); return; }
    if (Build.VERSION.SDK_INT >= 34 && !nm.canUseFullScreenIntent()) { askFullScreen(); return; }
    launchService();
  }
  private void launchService() {
    Intent i = new Intent(this, DutyService.class).putExtra(DutyService.EXTRA_VEHICLE, vehicleId).putExtra(DutyService.EXTRA_REG, vehicleReg);
    if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
    action.postDelayed(this::render, 300);
  }
  /** Android ১৪+: লক-স্ক্রিনে পুরো পর্দার অফার আলাদা অনুমতি। না দিলেও ডিউটি চলে (শুধু রিং ও নোটিফিকেশন)। */
  private void askFullScreen() {
    new AlertDialog.Builder(this).setTitle(R.string.full_screen_title).setMessage(R.string.full_screen)
        .setPositiveButton(R.string.open_settings, (d, w) -> {
          try { startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName()))); }
          catch (Exception e) { toast(getString(R.string.net_error)); }
        })
        .setNegativeButton(R.string.start_without, (d, w) -> launchService()).show();
  }

  @Override protected void onActivityResult(int c, int r, Intent d) {
    if (c == 7 && chooser != null) { chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r, d)); chooser = null; } else super.onActivityResult(c, r, d);
  }
  @Override public void onRequestPermissionsResult(int c, String[] p, int[] g) {
    if (c == 8 && pendingWeb != null) { boolean all = g.length > 0; for (int x : g) if (x != PackageManager.PERMISSION_GRANTED) all = false; if (all) pendingWeb.grant(pendingWeb.getResources()); else pendingWeb.deny(); pendingWeb = null; }
    if (c == 10 && startAfterPerms) {
      startAfterPerms = false;
      if (granted(Manifest.permission.ACCESS_FINE_LOCATION)) startDuty(); else toast(getString(R.string.perm_needed));
    }
  }
  private void toast(String s) { android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_LONG).show(); }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
  @Override protected void onDestroy() { net.shutdownNow(); super.onDestroy(); }
}
