package app.zipcart.rider;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** লক-স্ক্রিনের ওপর অফার: ভাড়া, কোথা থেকে কোথায়, বাকি সময়, গ্রহণ/বাতিল। আর কিছু দেখায় না। */
public class OfferActivity extends Activity {
  private final Handler main = new Handler(Looper.getMainLooper());
  private String rideId; private long until; private TextView left;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
    else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    show(getIntent());
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); show(i); }

  private void show(Intent i) {
    rideId = i.getStringExtra(DutyService.EXTRA_RIDE);
    until = SystemClock.elapsedRealtime() + i.getIntExtra(DutyService.EXTRA_SECONDS, 0) * 1000L;
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER);
    int pad = dp(24); l.setPadding(pad, pad, pad, pad); l.setBackgroundColor(Color.WHITE);
    l.addView(text(i.getStringExtra(DutyService.EXTRA_FARE), 32));
    l.addView(text("🟢 " + i.getStringExtra(DutyService.EXTRA_PICKUP), 18));
    l.addView(text("🔴 " + i.getStringExtra(DutyService.EXTRA_DROP), 18));
    left = text("", 22); l.addView(left);
    l.addView(button(R.string.accept, DutyService.ACT_ACCEPT));
    l.addView(button(R.string.decline, DutyService.ACT_DECLINE));
    setContentView(l);
    main.removeCallbacksAndMessages(null); main.post(watch);
  }

  /** অফার চলে গেলে (মেয়াদ, বাতিল, নোটিফিকেশন থেকে উত্তর) পর্দা নিজে বন্ধ হয়। */
  private final Runnable watch = new Runnable() { @Override public void run() {
    long ms = until - SystemClock.elapsedRealtime();
    if (ms <= 0 || rideId == null || !rideId.equals(DutyService.ringing)) { finish(); return; }
    left.setText(getString(R.string.seconds_left, (int) Math.ceil(ms / 1000.0)));
    main.postDelayed(this, 500);
  } };

  private TextView text(String s, int sp) {
    TextView t = new TextView(this); t.setText(s); t.setTextSize(sp); t.setTextColor(Color.BLACK); t.setGravity(Gravity.CENTER);
    t.setPadding(0, dp(8), 0, dp(8));
    return t;
  }
  private Button button(int label, String action) {
    Button b = new Button(this); b.setText(label); b.setAllCaps(false); b.setTextSize(20); b.setMinHeight(dp(64));
    b.setLayoutParams(new LinearLayout.LayoutParams(-1, -2));
    b.setOnClickListener(v -> {
      main.removeCallbacksAndMessages(null); // আনলকের অপেক্ষার মধ্যে পর্দা যেন নিজে বন্ধ না হয়
      startService(new Intent(this, DutyService.class).setAction(action).putExtra(DutyService.EXTRA_RIDE, rideId));
      if (DutyService.ACT_ACCEPT.equals(action)) openDrive(); else finish();
    });
    return b;
  }
  /** গ্রহণের পর রাইডের পাতা: লক থাকলে আগে আনলক করতে বলে। */
  private void openDrive() {
    Runnable go = () -> {
      startActivity(new Intent(this, MainActivity.class).setAction(Intent.ACTION_VIEW)
          .setData(Uri.parse("https://" + getString(R.string.host) + Notes.DRIVE_PATH))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
      finish();
    };
    KeyguardManager k = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
    if (Build.VERSION.SDK_INT >= 26 && k.isKeyguardLocked()) {
      k.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
        @Override public void onDismissSucceeded() { go.run(); }
        @Override public void onDismissCancelled() { finish(); }
        @Override public void onDismissError() { finish(); }
      });
    } else go.run();
  }
  private int dp(int x) { return Math.round(x * getResources().getDisplayMetrics().density); }
  @Override protected void onDestroy() { main.removeCallbacksAndMessages(null); super.onDestroy(); }
}
