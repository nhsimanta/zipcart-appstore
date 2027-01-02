package app.zipcart.rider;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

/** নোটিফিকেশন ও অ্যাপ-অবস্থা (SharedPreferences — সেবা লেখে, স্ক্রিনের নিচের বার পড়ে)। */
final class Notes {
  private Notes() {}
  static final String ONGOING = "rider_ongoing", INFO = "rider_info", OFFER = "rider_offer";
  static final int ID_SERVICE = 1, ID_INFO = 2, ID_OFFER = 3;
  static final String K_STATUS = "status", K_VEHICLE = "vehicleId", K_VEHICLE_REG = "reg", K_ACTIVE = "activeRide";
  static final String DRIVE_PATH = "/jatra/drive";
  private static final long[] BUZZ = { 0, 800, 400, 800 };

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("rider", Context.MODE_PRIVATE); }
  static void status(Context c, String s) { prefs(c).edit().putString(K_STATUS, s).apply(); }

  static void channels(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager m = c.getSystemService(NotificationManager.class);
    m.createNotificationChannel(new NotificationChannel(ONGOING, "ডিউটি চলছে", NotificationManager.IMPORTANCE_LOW));
    m.createNotificationChannel(new NotificationChannel(INFO, "চালকের খবর", NotificationManager.IMPORTANCE_HIGH));
    NotificationChannel offer = new NotificationChannel(OFFER, "রাইডের অফার (রিং)", NotificationManager.IMPORTANCE_HIGH);
    // অ্যালার্মের শব্দ: ফোন সাইলেন্টে থাকলেও অ্যালার্ম ভলিউমে বাজে
    offer.setSound(ringSound(), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
    offer.enableVibration(true); offer.setVibrationPattern(BUZZ);
    offer.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
    m.createNotificationChannel(offer);
  }
  private static Uri ringSound() {
    Uri u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
    return u != null ? u : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
  }

  /** অ্যাপের ভেতরের একটি পাতা খোলার PendingIntent (শুধু নিজের হোস্টের https)। */
  static PendingIntent open(Context c, String path, int req) {
    Intent i = new Intent(c, MainActivity.class).setAction(Intent.ACTION_VIEW)
        .setData(Uri.parse("https://" + c.getString(R.string.host) + path))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  @SuppressWarnings("deprecation")
  static Notification.Builder builder(Context c, String channel, String title, String text) {
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, channel) : new Notification.Builder(c);
    b.setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle(title).setContentText(text)
        .setStyle(new Notification.BigTextStyle().bigText(text));
    if (Build.VERSION.SDK_INT < 26 && !ONGOING.equals(channel)) b.setPriority(Notification.PRIORITY_HIGH);
    if (Build.VERSION.SDK_INT < 26 && OFFER.equals(channel)) b.setSound(ringSound()).setVibrate(BUZZ);
    return b;
  }

  static Notification ongoingNote(Context c, String title, String text) {
    return builder(c, ONGOING, title, text).setContentIntent(open(c, DRIVE_PATH, 1)).setOngoing(true).setOnlyAlertOnce(true).build();
  }
  static void ongoing(Context c, String title, String text) { post(c, ID_SERVICE, ongoingNote(c, title, text)); }
  static void info(Context c, String title, String text) {
    post(c, ID_INFO, builder(c, INFO, title, text).setContentIntent(open(c, DRIVE_PATH, 2)).setAutoCancel(true).build());
  }
  static void post(Context c, int id, Notification n) {
    try { c.getSystemService(NotificationManager.class).notify(id, n); } catch (Exception e) { }
  }
  static void cancel(Context c, int id) {
    try { c.getSystemService(NotificationManager.class).cancel(id); } catch (Exception e) { }
  }
}
