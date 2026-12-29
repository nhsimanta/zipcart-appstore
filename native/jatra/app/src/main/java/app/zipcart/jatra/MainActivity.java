package app.zipcart.jatra;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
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
 * যাত্রা অ্যাপ: ফ্যাক্টরির হার্ডেন্ড WebView-নিয়ম (শুধু অনুমোদিত হোস্টের https, কোনো JS-সেতু নেই, ফাইল-প্রবেশ বন্ধ)
 * + নিচে একটি নেটিভ বার — যাত্রী: হ্যান্ডস-ফ্রি চালু/বন্ধ; চালক/কন্ডাক্টর: ডিউটি শুরু/শেষ।
 * ওয়েবপেইজ অ্যাপের কিছু ডাকতে পারে না; বার শুধু সার্ভারের JSON API-র সঙ্গে কথা বলে।
 */
public class MainActivity extends Activity implements SharedPreferences.OnSharedPreferenceChangeListener {
  private WebView web; private ProgressBar bar; private ValueCallback<Uri[]> chooser; private String[] hosts; private PermissionRequest pendingWeb;
  private TextView status; private Button action; private boolean crew; private Api api;
  private final ExecutorService net = Executors.newSingleThreadExecutor();
  private final Handler main = new Handler(Looper.getMainLooper());
  private Runnable afterPerms; private String vehicleId, vehicleReg;
  private Boolean serverHandsFree; private boolean signedOut;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    crew = getResources().getBoolean(R.bool.crew_mode);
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
    CookieManager.getInstance().setAcceptCookie(true);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (ok(u)) return false;
        if ("https".equals(u.getScheme()) || "tel".equals(u.getScheme()) || "mailto".equals(u.getScheme())) { try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { } }
        return true;
      }
      @Override public void onPageFinished(WebView v, String url) { CookieManager.getInstance().flush(); sync(); }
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
        for (String x : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) res.add(x); // QR স্ক্যানের ক্যামেরা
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
    web.loadUrl(link != null && ok(link) ? link.toString() : getString(R.string.start_url));
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); if (i != null && i.getData() != null) open(i); }

  private boolean ok(Uri u) {
    if (u == null || !"https".equals(u.getScheme()) || u.getHost() == null) return false;
    String h = u.getHost().toLowerCase(java.util.Locale.ROOT);
    for (String a : hosts) { a = a.trim().toLowerCase(java.util.Locale.ROOT); if (!a.isEmpty() && (h.equals(a) || h.endsWith("." + a))) return true; }
    return false;
  }

  // ---- নিচের বার ----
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
  private boolean running() { return Tracker.alive(); }

  private void render() {
    boolean on = running();
    String st = Notes.prefs(this).getString(Notes.K_STATUS, null);
    if (crew) {
      String reg = Notes.prefs(this).getString(Notes.K_VEHICLE_REG, "");
      status.setText(on ? reg + " · " + (st == null ? getString(R.string.duty_on) : st) : getString(R.string.duty_off));
      action.setText(on ? R.string.duty_stop : R.string.duty_start);
    } else {
      status.setText(signedOut ? getString(R.string.hf_need_signin) : on ? (st == null ? getString(R.string.hf_searching) : st) : getString(R.string.hf_off));
      action.setText(on ? R.string.hf_turn_off : R.string.hf_turn_on);
    }
    action.setVisibility(signedOut ? View.GONE : View.VISIBLE);
  }

  @Override protected void onResume() {
    super.onResume();
    Notes.prefs(this).registerOnSharedPreferenceChangeListener(this);
    render(); sync();
  }
  @Override protected void onPause() {
    Notes.prefs(this).unregisterOnSharedPreferenceChangeListener(this);
    CookieManager.getInstance().flush();
    super.onPause();
  }
  @Override public void onSharedPreferenceChanged(SharedPreferences p, String k) { main.post(this::render); }

  /** যাত্রী: সার্ভারের সম্মতির সঙ্গে সেবা মেলানো (ওয়েবসাইট থেকে বন্ধ/চালু করলেও)। */
  private void sync() {
    if (crew) return;
    net.execute(() -> {
      Api.Res r = api.get("/api/jatra/ble/config");
      main.post(() -> {
        signedOut = r.code == 401;
        if (r.ok()) {
          serverHandsFree = r.json.optBoolean("handsFree", false);
          if (serverHandsFree && !running() && hasPerms()) startPassenger();
          if (!serverHandsFree && running()) stopService(new Intent(this, Tracker.service()));
        }
        render();
      });
    });
  }

  private void onAction() {
    if (crew) { if (running()) stopService(new Intent(this, Tracker.service())); else chooseVehicle(); return; }
    if (running()) { setHandsFree(false); return; }
    // সম্মতি আগেই দেওয়া (ওয়েবসাইট থেকে বা আগে), শুধু সেবা চলছিল না (অনুমতি/রিস্টার্ট) → শুধু চালু করা
    if (Boolean.TRUE.equals(serverHandsFree)) { withPerms(this::startPassenger); return; }
    new AlertDialog.Builder(this).setTitle(R.string.hf_consent_title).setMessage(R.string.hf_consent)
        .setPositiveButton(R.string.hf_agree, (d, w) -> withPerms(() -> setHandsFree(true)))
        .setNegativeButton(R.string.cancel, null).show();
  }

  private void setHandsFree(boolean on) {
    action.setEnabled(false);
    net.execute(() -> {
      Api.Res r;
      try { r = api.post("/api/jatra/ble/hands-free", new JSONObject().put("on", on)); } catch (Exception e) { r = new Api.Res(0, null); }
      final Api.Res res = r;
      main.post(() -> {
        action.setEnabled(true);
        if (res.code == 401) { signedOut = true; render(); return; }
        if (!res.ok()) { toast(getString(R.string.net_error)); return; }
        serverHandsFree = res.json.optBoolean("handsFree", on);
        if (serverHandsFree) startPassenger(); else stopService(new Intent(this, Tracker.service()));
        if (!serverHandsFree) Notes.status(this, getString(R.string.hf_off));
        render();
      });
    });
  }
  private void startPassenger() {
    if (!btOn()) toast(getString(R.string.bt_off));
    Intent i = new Intent(this, Tracker.service());
    if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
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
        if (vs == null || vs.length() == 0) { toast(getString(R.string.duty_no_vehicle)); return; }
        String[] names = new String[vs.length()], idList = new String[vs.length()], regs = new String[vs.length()];
        for (int i = 0; i < vs.length(); i++) {
          JSONObject v = vs.optJSONObject(i);
          idList[i] = v.optString("id"); regs[i] = v.optString("regNumber");
          String label = v.optString("label", ""); if ("null".equals(label)) label = "";
          names[i] = regs[i] + (label.isEmpty() ? "" : " — " + label) + (v.optBoolean("hasRoute") ? "" : " " + getString(R.string.duty_no_route));
        }
        new AlertDialog.Builder(this).setTitle(R.string.duty_pick).setItems(names, (d, w) -> {
          vehicleId = idList[w]; vehicleReg = regs[w];
          withPerms(this::startCrew);
        }).setNegativeButton(R.string.cancel, null).show();
      });
    });
  }
  private void startCrew() {
    if (!btOn()) toast(getString(R.string.bt_off));
    Intent i = new Intent(this, Tracker.service()).putExtra(Notes.EXTRA_VEHICLE, vehicleId).putExtra(Notes.EXTRA_REG, vehicleReg);
    if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
  }

  private boolean btOn() {
    try { android.bluetooth.BluetoothAdapter a = ((android.bluetooth.BluetoothManager) getSystemService(BLUETOOTH_SERVICE)).getAdapter(); return a != null && a.isEnabled(); }
    catch (Exception e) { return false; }
  }

  // ---- অনুমতি ----
  private String[] needed(boolean all) {
    List<String> p = new ArrayList<>();
    p.add(Manifest.permission.ACCESS_FINE_LOCATION); p.add(Manifest.permission.ACCESS_COARSE_LOCATION);
    if (Build.VERSION.SDK_INT >= 31) p.add(Tracker.bluetoothPermission());
    if (all && Build.VERSION.SDK_INT >= 33) p.add(Manifest.permission.POST_NOTIFICATIONS);
    return p.toArray(new String[0]);
  }
  private boolean hasPerms() {
    for (String p : needed(false)) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
    return true;
  }
  private void withPerms(Runnable then) {
    if (hasPerms() && (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)) { then.run(); return; }
    afterPerms = then; requestPermissions(needed(true), 10);
  }

  @Override protected void onActivityResult(int c, int r, Intent d) {
    if (c == 7 && chooser != null) { chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r, d)); chooser = null; } else super.onActivityResult(c, r, d);
  }
  @Override public void onRequestPermissionsResult(int c, String[] p, int[] g) {
    if (c == 8 && pendingWeb != null) { boolean all = g.length > 0; for (int x : g) if (x != PackageManager.PERMISSION_GRANTED) all = false; if (all) pendingWeb.grant(pendingWeb.getResources()); else pendingWeb.deny(); pendingWeb = null; }
    if (c == 10 && afterPerms != null) {
      Runnable t = afterPerms; afterPerms = null;
      if (hasPerms()) t.run(); else toast(getString(R.string.perm_needed));
    }
  }
  private void toast(String s) { android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_LONG).show(); }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
  @Override protected void onDestroy() { net.shutdownNow(); super.onDestroy(); }
}
