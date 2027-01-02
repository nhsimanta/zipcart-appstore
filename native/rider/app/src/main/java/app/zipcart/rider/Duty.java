package app.zipcart.rider;

/** Android-মুক্ত সিদ্ধান্তের নিয়ম — test/run.sh দিয়ে শুধু JDK-তে পরীক্ষা হয়। */
final class Duty {
  private Duty() {}

  /** সার্ভারে ঠিকানা পাঠানোর বিরতি (ওয়েবের চালক-পর্দার সমান)। */
  static final long TICK_MS = 4_000;
  /** এর চেয়ে পুরনো অবস্থান পাঠানো হয় না। */
  static final long FIX_MAX_AGE_MS = 30_000;

  enum Offer { RING, KEEP, CLEAR, NONE }

  /** আগের অফার আর সার্ভারের এখনকার অফার মিলিয়ে কী করতে হবে। চলমান রাইড থাকলে নতুন অফার বাজে না। */
  static Offer offer(String ringingId, String offerId, int secondsLeft, boolean hasActiveRide) {
    boolean live = offerId != null && !offerId.isEmpty() && secondsLeft > 0 && !hasActiveRide;
    if (!live) return ringingId == null ? Offer.NONE : Offer.CLEAR;
    return offerId.equals(ringingId) ? Offer.KEEP : Offer.RING;
  }

  static boolean freshFix(long fixElapsedMs, long nowElapsedMs) {
    return fixElapsedMs > 0 && nowElapsedMs - fixElapsedMs <= FIX_MAX_AGE_MS;
  }
}
