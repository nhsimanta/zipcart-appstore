package app.zipcart.jatra;

/** এই flavor-এর পেছনের সেবা (চালক/কন্ডাক্টর: ডিউটি)। অন্য flavor-এর কোড এই অ্যাপে থাকে না। */
final class Tracker {
  private Tracker() {}
  static Class<?> service() { return CrewService.class; }
  static boolean alive() { return CrewService.alive; }
  static String bluetoothPermission() { return android.Manifest.permission.BLUETOOTH_ADVERTISE; }
}
