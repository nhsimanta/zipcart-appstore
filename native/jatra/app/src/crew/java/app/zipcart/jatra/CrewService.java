package app.zipcart.jatra;

import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * চালক/কন্ডাক্টরের ডিউটি (docs/passenger-transport/CLAUDE.md §25 ধাপ ৩):
 *  ১) সার্ভার থেকে পরের ৫ মিনিটের major/minor এনে প্রতি মিনিটে বদলে বাসের ব্লুটুথ সংকেত পাঠায়;
 *  ২) প্রতি ১০ সেকেন্ডে গাড়ির GPS পাঠায় (স্ক্রিন বন্ধ থাকলেও)।
 * শুধু সেই গাড়ির মালিক বা নিযুক্ত ক্রু পারে — সার্ভার যাচাই করে।
 */
public class CrewService extends Service {
  static final long TICK_MS = 10_000, SCHEDULE_REFRESH_MS = 3 * 60_000;

  private final Handler main = new Handler(Looper.getMainLooper());
  private final ExecutorService net = Executors.newSingleThreadExecutor();
  private Api api; private byte[] uuid; private String vehicleId, reg;
  private long[] from = new long[0]; private int[][] ids = new int[0][]; private long fetchedAt; private boolean fetching, sending;
  private BluetoothLeAdvertiser adv; private long advKey = -1; private boolean btWarned;
  private LocationManager lm; private boolean gpsOn; private volatile Location last; private long lastSentFix;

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
    String v = intent == null ? null : intent.getStringExtra(Notes.EXTRA_VEHICLE);
    if (v == null) v = Notes.prefs(this).getString(Notes.K_VEHICLE, null);
    if (v == null) { stopSelf(); return START_NOT_STICKY; }
    String r = intent == null ? null : intent.getStringExtra(Notes.EXTRA_REG);
    if (r == null) r = Notes.prefs(this).getString(Notes.K_VEHICLE_REG, "");
    if (!v.equals(vehicleId)) { stopAdv(); from = new long[0]; ids = new int[0][]; fetchedAt = 0; }
    vehicleId = v; reg = r;
    if (!Notes.granted(this, android.Manifest.permission.BLUETOOTH_ADVERTISE)) {
      // অনুমতি তুলে নেওয়া হয়েছে — চলতে পারি না; অ্যাপ খুললে আবার চাওয়া হবে
      alive = false; Notes.prefs(this).edit().putBoolean(Notes.K_RUNNING, false).apply();
      stopSelf(); return START_NOT_STICKY;
    }
    try {
      android.app.Notification n = Notes.build(this, Notes.ONGOING, getString(R.string.duty_title, reg), getString(R.string.duty_starting), Notes.open(this, "/jatra/crew", 1), true);
      if (Build.VERSION.SDK_INT >= 29) startForeground(Notes.ID_SERVICE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
      else startForeground(Notes.ID_SERVICE, n);
    } catch (Exception e) {
      alive = false; Notes.prefs(this).edit().putBoolean(Notes.K_RUNNING, false).apply();
      stopSelf(); return START_NOT_STICKY;
    }
    alive = true;
    Notes.prefs(this).edit().putBoolean(Notes.K_RUNNING, true).putString(Notes.K_VEHICLE, vehicleId).putString(Notes.K_VEHICLE_REG, reg).apply();
    Notes.status(this, getString(R.string.duty_starting));
    gps(true);
    main.removeCallbacks(tick); main.post(tick);
    return START_STICKY;
  }

  @Override public void onDestroy() {
    alive = false;
    main.removeCallbacksAndMessages(null);
    stopAdv(); gps(false); net.shutdownNow();
    Notes.prefs(this).edit().putBoolean(Notes.K_RUNNING, false).apply();
    Notes.status(this, getString(R.string.duty_off));
    super.onDestroy();
  }

  private final Runnable tick = new Runnable() { @Override public void run() {
    main.postDelayed(this, TICK_MS);
    long now = System.currentTimeMillis();
    if (!fetching && (now - fetchedAt > SCHEDULE_REFRESH_MS || Beacon.current(from, now) < 0 || Beacon.current(from, now) == from.length - 1)) fetchSchedule();
    advertiseNow(now);
    sendFix(now);
  } };

  private void fetchSchedule() {
    fetching = true;
    final String v = vehicleId;
    net.execute(() -> {
      Api.Res r = api.get("/api/jatra/ble/advertise?vehicleId=" + android.net.Uri.encode(v));
      main.post(() -> {
        fetching = false;
        if (r.code == 401) { fail(getString(R.string.signin_again)); return; }
        if (r.code == 403) { fail(getString(R.string.duty_not_allowed)); return; }
        if (!r.ok()) return;
        JSONArray s = r.json.optJSONArray("schedule"); if (s == null) return;
        long[] f = new long[s.length()]; int[][] m = new int[s.length()][];
        for (int i = 0; i < s.length(); i++) { JSONObject e = s.optJSONObject(i); f[i] = e == null ? -1 : Beacon.isoMillis(e.optString("from")); m[i] = e == null ? null : new int[] { e.optInt("major", -1), e.optInt("minor", -1) }; }
        from = f; ids = m; fetchedAt = System.currentTimeMillis();
        advertiseNow(fetchedAt);
      });
    });
  }

  private void fail(String why) {
    Notes.alert(this, getString(R.string.duty_title, reg), why, "/jatra/crew");
    stopSelf();
  }

  // ---- ব্লুটুথ সংকেত ----
  private final AdvertiseCallback advCb = new AdvertiseCallback() {
    @Override public void onStartFailure(int code) { advKey = -1; show(getString(R.string.duty_no_bt)); }
  };
  private void advertiseNow(long now) {
    int i = Beacon.current(from, now);
    if (i < 0 || ids[i] == null || ids[i][0] < 0 || ids[i][1] < 0) return;
    long k = Beacon.key(ids[i][0], ids[i][1]);
    if (k == advKey) { show(getString(R.string.duty_on)); return; }
    stopAdv();
    try {
      BluetoothAdapter a = ((BluetoothManager) getSystemService(BLUETOOTH_SERVICE)).getAdapter();
      adv = a != null && a.isEnabled() ? a.getBluetoothLeAdvertiser() : null;
      if (adv == null) { show(getString(R.string.duty_no_bt)); if (!btWarned) { btWarned = true; Notes.alert(this, getString(R.string.duty_title, reg), getString(R.string.duty_no_bt), "/jatra/crew"); } return; }
      AdvertiseSettings s = new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
          .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM).setConnectable(false).setTimeout(0).build();
      AdvertiseData d = new AdvertiseData.Builder().setIncludeDeviceName(false).setIncludeTxPowerLevel(false)
          .addManufacturerData(Beacon.APPLE, Beacon.build(uuid, ids[i][0], ids[i][1])).build();
      adv.startAdvertising(s, d, advCb); advKey = k; btWarned = false;
      show(getString(R.string.duty_on));
    } catch (SecurityException | IllegalStateException e) { advKey = -1; show(getString(R.string.duty_no_bt)); }
  }
  private void stopAdv() {
    try { if (adv != null && advKey >= 0) adv.stopAdvertising(advCb); } catch (SecurityException | IllegalStateException e) { }
    advKey = -1;
  }

  // ---- গাড়ির GPS ----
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
      } else lm.removeUpdates(ll);
      gpsOn = on;
    } catch (SecurityException e) { gpsOn = false; }
  }
  private void sendFix(long now) {
    final Location l = last;
    if (l == null || sending || l.getTime() == lastSentFix || now - l.getTime() > 30_000) return;
    sending = true; lastSentFix = l.getTime();
    final String v = vehicleId;
    net.execute(() -> {
      JSONObject b = new JSONObject();
      try { b.put("vehicleId", v).put("lat", l.getLatitude()).put("lng", l.getLongitude()); if (l.hasAccuracy()) b.put("accuracy", (double) l.getAccuracy()); } catch (Exception e) { }
      Api.Res r = api.post("/api/jatra/vehicle/ping", b);
      main.post(() -> { sending = false; if (r.code == 401) fail(getString(R.string.signin_again)); else if (r.code == 403) fail(getString(R.string.duty_not_allowed)); });
    });
  }

  private String shown;
  private void show(String text) {
    if (text.equals(shown)) return; shown = text;
    Notes.status(this, text);
    Notes.ongoing(this, getString(R.string.duty_title, reg), text, "/jatra/crew");
  }
}
