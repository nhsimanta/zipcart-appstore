package app.zipcart.jatra;

/** এই flavor-এর পেছনের সেবা (যাত্রী: হ্যান্ডস-ফ্রি)। অন্য flavor-এর কোড এই অ্যাপে থাকে না। */
final class Tracker {
  private Tracker() {}
  static Class<?> service() { return PassengerService.class; }
  static boolean alive() { return PassengerService.alive; }
  static String bluetoothPermission() { return android.Manifest.permission.BLUETOOTH_SCAN; }
}
