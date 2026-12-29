package app.zipcart.jatra;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;

/** নোটিফিকেশন ও অ্যাপ-অবস্থা (SharedPreferences — সেবা লেখে, স্ক্রিনের নিচের বার পড়ে)। */
final class Notes {
  private Notes() {}
  static final String ONGOING = "jatra_ongoing", ALERT = "jatra_alert";
  static final int ID_SERVICE = 1, ID_ALERT = 2;
  static final String PREFS = "jatra";
  static final String EXTRA_VEHICLE = "vehicleId", EXTRA_REG = "reg";
  static final String K_STATUS = "status", K_RUNNING = "running", K_VEHICLE = "vehicleId", K_VEHICLE_REG = "vehicleReg";

  /** সেবা চালুর আগে: অবস্থান + এই flavor-এর ব্লুটুথ অনুমতি আছে কি না। */
  static boolean granted(Context c, String bluetoothPerm) {
    if (c.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) return false;
    return Build.VERSION.SDK_INT < 31 || c.checkSelfPermission(bluetoothPerm) == android.content.pm.PackageManager.PERMISSION_GRANTED;
  }

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
  static void status(Context c, String s) { prefs(c).edit().putString(K_STATUS, s).apply(); }

  static void channels(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager m = c.getSystemService(NotificationManager.class);
    m.createNotificationChannel(new NotificationChannel(ONGOING, "চলমান সেবা", NotificationManager.IMPORTANCE_LOW));
    m.createNotificationChannel(new NotificationChannel(ALERT, "যাত্রার খবর", NotificationManager.IMPORTANCE_HIGH));
  }

  /** অ্যাপের ভেতরের একটি পাতা খোলার PendingIntent (শুধু নিজের হোস্টের https)। */
  static PendingIntent open(Context c, String path, int req) {
    Intent i = new Intent(c, MainActivity.class).setAction(Intent.ACTION_VIEW)
        .setData(Uri.parse("https://" + c.getString(R.string.host) + path))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  @SuppressWarnings("deprecation")
  static Notification build(Context c, String channel, String title, String text, PendingIntent tap, boolean ongoing) {
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, channel) : new Notification.Builder(c);
    b.setSmallIcon(android.R.drawable.stat_sys_data_bluetooth).setContentTitle(title).setContentText(text)
        .setStyle(new Notification.BigTextStyle().bigText(text)).setContentIntent(tap).setOngoing(ongoing).setAutoCancel(!ongoing)
        .setOnlyAlertOnce(ongoing);
    if (Build.VERSION.SDK_INT < 26 && !ongoing) b.setPriority(Notification.PRIORITY_HIGH);
    return b.build();
  }

  static void alert(Context c, String title, String text, String path) {
    try { c.getSystemService(NotificationManager.class).notify(ID_ALERT, build(c, ALERT, title, text, open(c, path, 2), false)); } catch (Exception e) { }
  }
  static void ongoing(Context c, String title, String text, String path) {
    try { c.getSystemService(NotificationManager.class).notify(ID_SERVICE, build(c, ONGOING, title, text, open(c, path, 1), true)); } catch (Exception e) { }
  }
}
