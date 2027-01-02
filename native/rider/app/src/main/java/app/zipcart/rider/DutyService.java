package app.zipcart.rider;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * চালকের ডিউটি: প্রতি ৪ সেকেন্ডে অবস্থান পাঠায় (স্ক্রিন বন্ধ থাকলেও), উত্তরে আসা অফার বাজায়, গ্রহণ/বাতিল পাঠায়।
 * কে অফার পাবে, ভাড়া কত, কে গাড়ি চালাতে পারে — সব সার্ভার ঠিক করে (lib/transitRideService.ts)।
 */
public class DutyService extends Service {
  static final String ACT_ACCEPT = "app.zipcart.rider.ACCEPT", ACT_DECLINE = "app.zipcart.rider.DECLINE";
  static final String EXTRA_VEHICLE = "vehicleId", EXTRA_REG = "reg", EXTRA_RIDE = "rideId",
      EXTRA_PICKUP = "pickup", EXTRA_DROP = "drop", EXTRA_FARE = "fare", EXTRA_SECONDS = "seconds";
  private static final String PING = "/api/jatra/vehicle/ping";

  /** প্রসেসের ভেতরে সত্যিই চলছে কি না (প্রসেস মরে গেলে নিজে থেকেই false)। */
  static volatile boolean alive;
  /** এখন যে অফারটি বাজছে; OfferActivity এটি দেখে নিজেকে বন্ধ করে। */
  static volatile String ringing;

  private final Handler main = new Handler(Looper.getMainLooper());
  // অবস্থান ও "অফলাইন" একই সারিতে (ক্রম ঠিক থাকে); গ্রহণ/বাতিল আলাদা সারিতে, যেন ধীর পিং-এর পেছনে না আটকায়
  private final ExecutorService net = Executors.newSingleThreadExecutor();
  private final ExecutorService answers = Executors.newSingleThreadExecutor();
  private Api api; private String vehicleId, reg, shown;
  private LocationManager lm; private boolean gpsOn; private Location last;
  private PowerManager.WakeLock wake; private boolean sending, stopped;

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public void onCreate() {
    super.onCreate();
    Notes.channels(this);
    api = new Api(this);
    lm = (LocationManager) getSystemService(LOCATION_SERVICE);
    wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "zipcart:duty");
    wake.setReferenceCounted(false);
  }

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    String action = intent == null ? null : intent.getAction();
    if (ACT_ACCEPT.equals(action) || ACT_DECLINE.equals(action)) {
      if (!alive) { Notes.cancel(this, Notes.ID_OFFER); stopSelf(); return START_NOT_STICKY; }
      answer(ACT_ACCEPT.equals(action) ? "accept" : "decline", intent.getStringExtra(EXTRA_RIDE));
      return START_STICKY;
    }
    String v = intent == null ? null : intent.getStringExtra(EXTRA_VEHICLE);
    if (v == null) v = Notes.prefs(this).getString(Notes.K_VEHICLE, null);
    String r = intent == null ? null : intent.getStringExtra(EXTRA_REG);
    if (r == null) r = Notes.prefs(this).getString(Notes.K_VEHICLE_REG, "");
    vehicleId = v; reg = r;
    // অনুমতি নেই বা গাড়ি জানা নেই — চলা যাবে না; অ্যাপ খুললে আবার চাওয়া হবে
    if (v == null || checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) { stopSelf(); return START_NOT_STICKY; }
    try {
      Notification n = Notes.ongoingNote(this, getString(R.string.duty_title, reg), getString(R.string.duty_starting));
      if (Build.VERSION.SDK_INT >= 29) startForeground(Notes.ID_SERVICE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
      else startForeground(Notes.ID_SERVICE, n);
    } catch (Exception e) {
      Notes.info(this, getString(R.string.duty_title, reg), getString(R.string.duty_restart_failed));
      stopSelf(); return START_NOT_STICKY;
    }
    alive = true;
    Notes.prefs(this).edit().putString(Notes.K_VEHICLE, vehicleId).putString(Notes.K_VEHICLE_REG, reg).apply();
    shown = null;
    show(getString(R.string.duty_starting));
    gps(true);
    main.removeCallbacks(tick); main.post(tick);
    return START_STICKY;
  }

  @Override public void onDestroy() {
    boolean wasOn = alive;
    alive = false; stopped = true;
    main.removeCallbacksAndMessages(null);
    gps(false); clearOffer();
    if (wake.isHeld()) wake.release();
    Notes.status(this, getString(R.string.duty_off));
    Notes.prefs(this).edit().remove(Notes.K_ACTIVE).apply();
    final String v = vehicleId;
    // অফলাইন জানানো; না পৌঁছালেও সার্ভার ২ মিনিট পুরনো অবস্থানে আর অফার দেয় না
    if (wasOn && v != null) net.execute(() -> api.post(PING, body(v, false, null)));
    net.shutdown(); answers.shutdown();
    super.onDestroy();
  }

  private final Runnable tick = new Runnable() { @Override public void run() {
    main.postDelayed(this, Duty.TICK_MS);
    wake.acquire(60_000);
    gps(true);
    if (sending) return;
    sending = true;
    Location l = last;
    final Location fix = l != null && Duty.freshFix(l.getElapsedRealtimeNanos() / 1_000_000, SystemClock.elapsedRealtime()) ? l : null;
    final String v = vehicleId;
    net.execute(() -> {
      Api.Res r = api.post(PING, body(v, true, fix));
      main.post(() -> { sending = false; if (!stopped) onView(r, fix != null); });
    });
  } };

  private static JSONObject body(String vehicleId, boolean online, Location l) {
    JSONObject b = new JSONObject();
    try {
      b.put("mode", "drive").put("vehicleId", vehicleId).put("online", online);
      if (l != null) { b.put("lat", l.getLatitude()).put("lng", l.getLongitude()); if (l.hasAccuracy()) b.put("accuracy", (double) l.getAccuracy()); }
    } catch (Exception e) { }
    return b;
  }

  private void onView(Api.Res r, boolean sentFix) {
    if (r.code == 401) { fail(getString(R.string.signin_again)); return; }
    if (r.code == 403) { fail(getString("VEHICLE_NOT_READY".equals(r.error()) ? R.string.duty_vehicle_not_ready : R.string.duty_not_allowed)); return; }
    JSONObject view = r.ok() ? r.json.optJSONObject("view") : null;
    if (view == null) { show(getString(R.string.duty_no_net)); return; }
    JSONObject active = view.optJSONObject("active"), offer = view.optJSONObject("offer");
    Notes.prefs(this).edit().putBoolean(Notes.K_ACTIVE, active != null).apply();
    boolean online = false;
    JSONArray on = view.optJSONArray("online");
    for (int i = 0; on != null && i < on.length(); i++) if (vehicleId.equals(on.optString(i))) online = true;
    show(getString(active != null ? R.string.duty_ride : !sentFix ? R.string.duty_no_gps : online ? R.string.duty_on : R.string.duty_starting));
    String id = offer == null ? null : offer.optString("id");
    int seconds = offer == null ? 0 : offer.optInt("secondsLeft");
    switch (Duty.offer(ringing, id, seconds, active != null)) {
      case RING: ring(offer, id, seconds); break;
      case CLEAR: clearOffer(); break;
      default: break;
    }
  }

  private void ring(JSONObject o, String id, int seconds) {
    clearOffer();
    ringing = id;
    String pickup = o.optString("pickup"), drop = o.optString("drop");
    double toPickup = o.optDouble("toPickupKm", -1);
    if (toPickup >= 0) pickup += " (" + getString(R.string.km_away, String.valueOf(toPickup)) + ")";
    drop += " · " + o.optDouble("estKm", 0) + " km";
    String fare = "৳" + Math.round(o.optDouble("fare", 0) * 100) / 100.0;
    if (o.optJSONObject("goods") != null) fare += " · " + getString(R.string.goods_job);
    Intent full = new Intent(this, OfferActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        .putExtra(EXTRA_RIDE, id).putExtra(EXTRA_PICKUP, pickup).putExtra(EXTRA_DROP, drop).putExtra(EXTRA_FARE, fare).putExtra(EXTRA_SECONDS, seconds);
    PendingIntent open = PendingIntent.getActivity(this, 10, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder b = Notes.builder(this, Notes.OFFER, getString(R.string.offer_title, fare), pickup + " → " + drop)
        .setCategory(Notification.CATEGORY_CALL).setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true)
        .setContentIntent(open).setFullScreenIntent(open, true)
        .addAction(button(ACT_ACCEPT, id, R.string.accept, 11)).addAction(button(ACT_DECLINE, id, R.string.decline, 12));
    if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(seconds * 1000L);
    Notification n = b.build();
    n.flags |= Notification.FLAG_INSISTENT; // অফার থাকা পর্যন্ত বাজতে থাকে
    Notes.post(this, Notes.ID_OFFER, n);
    main.removeCallbacks(expire); main.postDelayed(expire, seconds * 1000L);
  }

  private Notification.Action button(String action, String rideId, int label, int req) {
    Intent i = new Intent(this, DutyService.class).setAction(action).putExtra(EXTRA_RIDE, rideId);
    PendingIntent p = PendingIntent.getService(this, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    return new Notification.Action.Builder(null, getString(label), p).build();
  }

  private final Runnable expire = this::clearOffer;
  private void clearOffer() {
    ringing = null;
    main.removeCallbacks(expire);
    Notes.cancel(this, Notes.ID_OFFER);
  }

  private void answer(String act, String rideId) {
    if (rideId == null) return;
    // বোতাম চাপামাত্র রিং থামে; একই অফার আর বাজবে না
    Notes.cancel(this, Notes.ID_OFFER);
    main.removeCallbacks(expire);
    answers.execute(() -> {
      JSONObject b = new JSONObject();
      try { b.put("mode", "drive").put("act", act).put("rideId", rideId); } catch (Exception e) { }
      Api.Res r = api.post(PING, b);
      main.post(() -> {
        if (stopped) return;
        if (r.code == 401) { fail(getString(R.string.signin_again)); return; }
        if (r.code == 403) Notes.info(this, getString(R.string.duty_title, reg), getString(R.string.offer_gone));
        else if (!r.ok()) Notes.info(this, getString(R.string.duty_title, reg), getString(R.string.answer_failed));
        else if ("accept".equals(act)) Notes.info(this, getString(R.string.accepted_title), getString(R.string.accepted_text));
      });
    });
  }

  private void fail(String why) {
    Notes.info(this, getString(R.string.duty_title, reg), why);
    stopSelf();
  }

  private final LocationListener ll = new LocationListener() {
    @Override public void onLocationChanged(Location l) {
      // নেটওয়ার্কের মোটা অবস্থান যেন তাজা GPS-কে সরিয়ে না দেয়
      if (last != null && LocationManager.NETWORK_PROVIDER.equals(l.getProvider()) && LocationManager.GPS_PROVIDER.equals(last.getProvider())
          && l.getElapsedRealtimeNanos() - last.getElapsedRealtimeNanos() < 15_000_000_000L) return;
      last = l;
    }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }
    @Override public void onProviderEnabled(String p) { }
    @Override public void onProviderDisabled(String p) { }
  };
  private void gps(boolean on) {
    if (on == gpsOn || lm == null) return;
    try {
      if (on) {
        boolean any = false;
        if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) { lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 3000, 0, ll, Looper.getMainLooper()); any = true; }
        if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) { lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 10000, 0, ll, Looper.getMainLooper()); any = true; }
        gpsOn = any; // ফোনের লোকেশন বন্ধ থাকলে পরের বারে আবার চেষ্টা
      } else { lm.removeUpdates(ll); gpsOn = false; }
    } catch (SecurityException e) { gpsOn = false; }
  }

  private void show(String text) {
    if (text.equals(shown)) return;
    shown = text;
    Notes.status(this, text);
    Notes.ongoing(this, getString(R.string.duty_title, reg), text);
  }
}
