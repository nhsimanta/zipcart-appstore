package app.zipcart.jatra;

import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * যাত্রীর হ্যান্ডস-ফ্রি (docs/passenger-transport/CLAUDE.md §25 ধাপ ২): যাত্রার ব্লুটুথ সংকেত শোনে;
 * সংকেত পেলে বা যাত্রা চলাকালীন প্রতি ১০ সেকেন্ডে শোনা major/minor/RSSI ও GPS সার্ভারে পাঠায়।
 * ভাড়া কাটা/না-কাটা সব সিদ্ধান্ত সার্ভারের — এই সেবা শুধু দেখে আর জানায়।
 * যাত্রী নিজে চালু করলে তবেই চলে (সম্মতি সার্ভারেও রাখা), চলমান নোটিফিকেশন সবসময় দেখায়।
 */
public class PassengerService extends Service {
  static final long REPORT_MS = 10_000;
  /** সংকেত না শুনলে, যাত্রায় না থাকলে, এতক্ষণ পর GPS বন্ধ (ব্যাটারি বাঁচাতে)। */
  static final long GPS_IDLE_OFF_MS = 5 * 60_000;

  private final Handler main = new Handler(Looper.getMainLooper());
  private final ExecutorService net = Executors.newSingleThreadExecutor();
  private final Map<Long, int[]> heard = Collections.synchronizedMap(new HashMap<>());
  private byte[] uuid; private Api api;
  private BluetoothLeScanner scanner; private boolean scanning;
  private LocationManager lm; private boolean gpsOn; private volatile Location last;
  private volatile String state = "IDLE"; private long lastActiveAt; private String askedFor, boardedTrip;
  private boolean busy;

  /** প্রসেসের ভেতরে সত্যিই চলছে কি না (প্রসেস মরে গেলে নিজে থেকেই false)। */
  static volatile boolean alive;

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public void onCreate() {
    super.onCreate();
    Notes.channels(this);
    api = new Api(this);
    uuid = Beacon.uuidBytes(getString(R.string.ble_uuid));
    lm = (LocationManager) getSystemService(LOCATION_SERVICE);
  }

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    if (!Notes.granted(this, android.Manifest.permission.BLUETOOTH_SCAN)) {
      // অনুমতি তুলে নেওয়া হয়েছে — চলতে পারি না; অ্যাপ খুললে আবার চাওয়া হবে
      alive = false; Notes.prefs(this).edit().putBoolean(Notes.K_RUNNING, false).apply();
      stopSelf(); return START_NOT_STICKY;
    }
    try {
      android.app.Notification n = Notes.build(this, Notes.ONGOING, getString(R.string.hf_title), getString(R.string.hf_searching), Notes.open(this, "/jatra/ride", 1), true);
      if (Build.VERSION.SDK_INT >= 29) startForeground(Notes.ID_SERVICE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
      else startForeground(Notes.ID_SERVICE, n);
    } catch (Exception e) {
      // Android ১৪: পেছন থেকে অবস্থান-সেবা চালু নিষেধ — অ্যাপ খুললে আবার চালু হবে।
      alive = false; Notes.prefs(this).edit().putBoolean(Notes.K_RUNNING, false).apply();
      stopSelf(); return START_NOT_STICKY;
    }
    alive = true;
    Notes.prefs(this).edit().putBoolean(Notes.K_RUNNING, true).apply();
    Notes.status(this, getString(R.string.hf_searching));
    lastActiveAt = System.currentTimeMillis();
    startScan();
    main.removeCallbacks(tick); main.postDelayed(tick, REPORT_MS);
    return START_STICKY;
  }

  @Override public void onDestroy() {
    alive = false;
    main.removeCallbacksAndMessages(null);
    stopScan(); gps(false); net.shutdownNow();
    Notes.prefs(this).edit().putBoolean(Notes.K_RUNNING, false).apply();
    Notes.status(this, getString(R.string.hf_off));
    super.onDestroy();
  }

  // ---- ব্লুটুথ ----
  private final ScanCallback cb = new ScanCallback() {
    @Override public void onScanResult(int type, ScanResult r) { take(r); }
    @Override public void onBatchScanResults(java.util.List<ScanResult> rs) { for (ScanResult r : rs) take(r); }
    @Override public void onScanFailed(int code) { scanning = false; }
  };
  private void take(ScanResult r) {
    ScanRecord rec = r.getScanRecord(); if (rec == null) return;
    int[] mm = Beacon.parse(rec.getManufacturerSpecificData(Beacon.APPLE), uuid); if (mm == null) return;
    long k = Beacon.key(mm[0], mm[1]);
    synchronized (heard) { int[] old = heard.get(k); if (old == null || r.getRssi() > old[2]) heard.put(k, new int[] { mm[0], mm[1], r.getRssi() }); }
  }
  private void startScan() {
    if (scanning) return;
    try {
      BluetoothAdapter a = ((BluetoothManager) getSystemService(BLUETOOTH_SERVICE)).getAdapter();
      if (a == null || !a.isEnabled()) { scanner = null; return; }
      scanner = a.getBluetoothLeScanner(); if (scanner == null) return;
      ScanFilter f = new ScanFilter.Builder().setManufacturerData(Beacon.APPLE, Beacon.filterData(uuid), Beacon.filterMask()).build();
      ScanSettings s = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_POWER).build();
      scanner.startScan(Collections.singletonList(f), s, cb); scanning = true;
    } catch (SecurityException | IllegalStateException e) { scanning = false; }
  }
  private void stopScan() {
    try { if (scanning && scanner != null) scanner.stopScan(cb); } catch (SecurityException | IllegalStateException e) { }
    scanning = false;
  }

  // ---- GPS (শুধু সংকেত শুনলে বা যাত্রায়) ----
  private final LocationListener ll = new LocationListener() {
    @Override public void onLocationChanged(Location l) { last = l; }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }
    @Override public void onProviderEnabled(String p) { }
    @Override public void onProviderDisabled(String p) { }
  };
  private void gps(boolean on) {
    if (on == gpsOn || lm == null) return;
    try {
      if (on) {
        if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 5000, 0, ll, Looper.getMainLooper());
        if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 10000, 0, ll, Looper.getMainLooper());
      } else { lm.removeUpdates(ll); last = null; }
      gpsOn = on;
    } catch (SecurityException e) { gpsOn = false; }
  }

  // ---- প্রতি ১০ সেকেন্ডে ----
  private final Runnable tick = new Runnable() { @Override public void run() {
    main.postDelayed(this, REPORT_MS);
    if (!scanning) startScan(); // ব্লুটুথ পরে চালু হলে
    final JSONArray beacons = new JSONArray();
    synchronized (heard) { for (int[] b : heard.values()) { try { beacons.put(new JSONObject().put("major", b[0]).put("minor", b[1]).put("rssi", b[2])); } catch (Exception e) { } } heard.clear(); }
    long now = System.currentTimeMillis();
    boolean active = beacons.length() > 0 || "ON_TRIP".equals(state) || "CANDIDATE".equals(state) || "BOARDED".equals(state);
    if (active) lastActiveAt = now;
    gps(now - lastActiveAt < GPS_IDLE_OFF_MS);
    if (!active || busy) return;
    final Location l = last; busy = true;
    net.execute(() -> {
      JSONObject body = new JSONObject();
      try {
        body.put("beacons", beacons);
        if (l != null && System.currentTimeMillis() - l.getTime() < 30_000) {
          JSONObject fix = new JSONObject().put("lat", l.getLatitude()).put("lng", l.getLongitude());
          if (l.hasAccuracy()) fix.put("accuracy", (double) l.getAccuracy());
          if (l.hasSpeed()) fix.put("speed", (double) l.getSpeed());
          body.put("fix", fix);
        }
      } catch (Exception e) { }
      Api.Res r = api.post("/api/jatra/ble/report", body);
      main.post(() -> { busy = false; handle(r); });
    });
  } };

  private void handle(Api.Res r) {
    if (r.code == 401) { Notes.alert(this, getString(R.string.hf_title), getString(R.string.signin_again), "/login"); stopSelf(); return; }
    if (!r.ok()) return; // নেটওয়ার্ক — পরের বার আবার
    String s = r.json.optString("state", "IDLE");
    if ("THROTTLED".equals(s)) return;
    state = s;
    switch (s) {
      case "OFF":
        // ওয়েবসাইট থেকে হ্যান্ডস-ফ্রি বন্ধ করা হয়েছে
        stopSelf(); return;
      case "BOARDED": {
        String trip = r.json.optString("tripId");
        if (!trip.equals(boardedTrip)) { boardedTrip = trip; Notes.alert(this, getString(R.string.hf_boarded_title), getString(R.string.hf_boarded), "/jatra/ride"); }
        show(getString(R.string.hf_on_trip)); break;
      }
      case "ON_TRIP": show(getString(R.string.hf_on_trip)); break;
      case "CANDIDATE": {
        String v = r.json.optString("vehicleId");
        if ("ASK".equals(r.json.optString("decision")) && !v.equals(askedFor)) { askedFor = v; Notes.alert(this, getString(R.string.hf_ask_title), getString(R.string.hf_ask), "/jatra/ride"); }
        show(getString(R.string.hf_candidate)); break;
      }
      case "NO_BALANCE": {
        String v = r.json.optString("vehicleId");
        if (!v.equals(askedFor)) { askedFor = v; Notes.alert(this, getString(R.string.hf_title), getString(R.string.hf_no_balance), "/jatra/wallet"); }
        show(getString(R.string.hf_no_balance)); break;
      }
      default: askedFor = null; show(getString(R.string.hf_searching));
    }
  }
  private void show(String text) {
    Notes.status(this, text);
    Notes.ongoing(this, getString(R.string.hf_title), text, "/jatra/ride");
  }
}
