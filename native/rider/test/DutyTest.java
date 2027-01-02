package app.zipcart.rider;

public final class DutyTest {
  static int ran, failed;
  static void eq(Object want, Object got, String name) { ran++; if (!want.equals(got)) { failed++; System.out.println("FAIL " + name + ": " + got); } }
  public static void main(String[] args) {
    eq(Duty.Offer.NONE, Duty.offer(null, null, 0, false), "nothing");
    eq(Duty.Offer.RING, Duty.offer(null, "a", 20, false), "new offer rings");
    eq(Duty.Offer.KEEP, Duty.offer("a", "a", 12, false), "same offer does not ring again");
    eq(Duty.Offer.RING, Duty.offer("a", "b", 20, false), "another offer rings");
    eq(Duty.Offer.CLEAR, Duty.offer("a", null, 0, false), "offer gone");
    eq(Duty.Offer.CLEAR, Duty.offer("a", "a", 0, false), "offer expired");
    eq(Duty.Offer.NONE, Duty.offer(null, "a", 0, false), "already expired");
    eq(Duty.Offer.NONE, Duty.offer(null, "a", 20, true), "no ringing during a ride");
    eq(Duty.Offer.CLEAR, Duty.offer("a", "a", 20, true), "ride taken clears ringing");
    eq(Duty.Offer.NONE, Duty.offer(null, "", 20, false), "empty id");
    eq(false, Duty.freshFix(0, 1000), "no fix yet");
    eq(true, Duty.freshFix(1000, 31_000), "30 s old is fresh");
    eq(false, Duty.freshFix(1000, 31_001), "older is stale");
    System.out.println((ran - failed) + "/" + ran + " passed");
    if (failed > 0) System.exit(1);
  }
}
