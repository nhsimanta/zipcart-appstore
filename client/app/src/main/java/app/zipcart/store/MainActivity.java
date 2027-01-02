package app.zipcart.store;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.util.LruCache;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONObject;
import java.io.File;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Zip Store: তালিকা → বিবরণ → যাচাই-করে-ইনস্টল। কোনো বাহ্যিক লাইব্রেরি নেই; স্ক্রিন কোডে আঁকা (ছোট ও দ্রুত)। */
public class MainActivity extends Activity {
    private static final int BRAND = Color.parseColor("#0b5d3b");
    private final ExecutorService bg = Executors.newFixedThreadPool(3);
    private final Handler ui = new Handler(Looper.getMainLooper());
    private Store store;
    private Account account; private List<Account.Ask> asks = new ArrayList<>(); private String openId, resumeId;
    private final Runnable poll = new Runnable() { public void run() { syncAsks(); ui.postDelayed(this, 20000); } };
    private final List<Store.Item> all = new ArrayList<>(), shown = new ArrayList<>();
    private volatile boolean cancel, loadFailed; private android.net.ConnectivityManager.NetworkCallback netCb;
    private ListView list; private TextView banner; private EditText search; private BaseAdapter adapter;
    private FrameLayout stage; private View detail; private Store.Item current;
    private TextView dStatus; private ProgressBar dBar; private Button dMain, dSecond;
    private volatile boolean busy; private long lastCheck;
    private final ArrayDeque<Store.Item> queue = new ArrayDeque<>(); private int queueTotal, queueDone;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        installCrashRecorder();
        String url = getString(R.string.store_url);
        store = new Store(this, url);
        account = new Account(this, store.api);
        if (account.loggedIn()) Account.schedule(this);
        openId = getIntent().getStringExtra(Account.EXTRA_APP);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(Color.parseColor("#f4f6f5"));
        root.setOnApplyWindowInsetsListener((v, in) -> { v.setPadding(0, Build.VERSION.SDK_INT >= 30 ? in.getInsets(WindowInsets.Type.systemBars()).top : in.getSystemWindowInsetTop(), 0, Build.VERSION.SDK_INT >= 30 ? in.getInsets(WindowInsets.Type.systemBars()).bottom : in.getSystemWindowInsetBottom()); return in; });

        LinearLayout head = new LinearLayout(this); head.setOrientation(LinearLayout.VERTICAL); head.setBackgroundColor(BRAND); head.setPadding(dp(16), dp(14), dp(16), dp(12));
        head.addView(text("ZipCart অ্যাপ স্টোর", 20, Color.WHITE, true));
        head.addView(text("প্রতিটি অ্যাপ প্রকাশের আগে ও ইনস্টলের সময় যাচাই হয়", 12, Color.parseColor("#cfe8dc"), false));
        LinearLayout ctl = new LinearLayout(this); ctl.setOrientation(LinearLayout.HORIZONTAL); ctl.setPadding(0, dp(8), 0, 0);
        Button bRe = button("↻ আবার লোড", false); bRe.setTextSize(13); bRe.setOnClickListener(v -> { loadFailed = false; refresh(true); });
        Button bCt = button("⚙ নিয়ন্ত্রণ", false); bCt.setTextSize(13); bCt.setOnClickListener(v -> controlMenu());
        LinearLayout.LayoutParams cl = new LinearLayout.LayoutParams(0, -2, 1f); cl.setMargins(0, 0, dp(6), 0);
        Button bAc = button("👤 অ্যাকাউন্ট", false); bAc.setTextSize(13); bAc.setOnClickListener(v -> accountMenu());
        ctl.addView(bRe, cl); ctl.addView(bAc, cl); ctl.addView(bCt, new LinearLayout.LayoutParams(0, -2, 1f));
        head.addView(ctl);
        root.addView(head);

        banner = text("", 13, Color.parseColor("#7a1f12"), true); banner.setBackgroundColor(Color.parseColor("#fdebe7")); banner.setPadding(dp(16), dp(10), dp(16), dp(10)); banner.setOnClickListener(v -> { if (loadFailed) { loadFailed = false; refresh(true); } else if (!asks.isEmpty()) startAsked(asks.get(0).id); else updateAll(); }); banner.setVisibility(View.GONE);
        root.addView(banner);

        search = new EditText(this); search.setHint("অ্যাপ খুঁজুন"); search.setSingleLine(true); search.setTextSize(15);
        search.setBackground(round(Color.WHITE, 12, Color.parseColor("#d6dcd8"))); search.setPadding(dp(14), dp(10), dp(14), dp(10));
        LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(-1, -2); sl.setMargins(dp(12), dp(10), dp(12), dp(6)); root.addView(search, sl);
        search.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {} public void onTextChanged(CharSequence s, int a, int b, int c) {}
            public void afterTextChanged(Editable e) { filter(); }
        });

        stage = new FrameLayout(this);
        list = new ListView(this); list.setDivider(null); list.setClipToPadding(false); list.setPadding(dp(12), dp(4), dp(12), dp(16));
        adapter = new BaseAdapter() {
            public int getCount() { return shown.size(); } public Object getItem(int i) { return shown.get(i); } public long getItemId(int i) { return i; }
            public View getView(int i, View v, ViewGroup p) { return row(shown.get(i)); }
        };
        list.setAdapter(adapter); list.setOnItemClickListener((p, v, i, id) -> openDetail(shown.get(i)));
        stage.addView(list); root.addView(stage, new LinearLayout.LayoutParams(-1, 0, 1f));
        setContentView(root);
        refresh(true);
        watchNetwork();
    }

    /** নেট ফিরে এলে তালিকা লোড ব্যর্থ থাকলে নিজেই আবার চেষ্টা করে। */
    private void watchNetwork() {
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (cm == null || Build.VERSION.SDK_INT < 24) return;
            netCb = new android.net.ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(android.net.Network n) { ui.post(() -> { if (loadFailed) { loadFailed = false; refresh(true); } }); }
            };
            cm.registerDefaultNetworkCallback(netCb);
        } catch (Throwable ignore) { }
    }

    /** স্টোর নিয়ন্ত্রণ: আবার লোড, চলমান কাজ বাতিল/রিসেট, ক্যাশ খালি, সংযোগ-তথ্য। */
    private void controlMenu() {
        final String[] items = { "আবার লোড করুন", busy ? "চলমান ডাউনলোড/ইনস্টল বাতিল করুন" : "আটকে থাকা অবস্থা রিসেট করুন", "নামানো ফাইলের ক্যাশ খালি করুন", "সংযোগ ও সংস্করণের তথ্য" };
        new android.app.AlertDialog.Builder(this).setTitle("স্টোর নিয়ন্ত্রণ").setItems(items, (d, w) -> {
            if (w == 0) { loadFailed = false; refresh(true); }
            else if (w == 1) { cancel = true; busy = false; queue.clear(); queueTotal = 0; queueDone = 0; Installer.mark(this, ""); if (dMain != null) dMain.setEnabled(true); if (dBar != null) dBar.setVisibility(View.GONE); banner("চলমান কাজ বাতিল করা হয়েছে", false); }
            else if (w == 2) { long n = clearCache(new File(getCacheDir(), "apk")); banner("ক্যাশ খালি হয়েছে (" + String.format(Locale.ROOT, "%.1f", n / 1048576.0) + " MB)", false); }
            else info();
        }).setNegativeButton("বন্ধ", null).show();
    }
    private long clearCache(File dir) { long n = 0; File[] fs = dir.listFiles(); if (fs != null) for (File f : fs) { n += f.length(); f.delete(); } return n; }
    private void info() {
        StringBuilder sb = new StringBuilder();
        sb.append("স্টোর সংস্করণ: ").append(getString(R.string.app_ver)).append("\nস্টোর ঠিকানা: ").append(getString(R.string.store_url))
          .append("\nঅ্যাপ লোড: ").append(loadFailed ? "ব্যর্থ" : all.size() + "টি").append("\nশেষ যাচাই: ").append(lastCheck == 0 ? "হয়নি" : new java.text.SimpleDateFormat("dd/MM HH:mm", Locale.ROOT).format(new java.util.Date(lastCheck)))
          .append("\nফোন: ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL).append(" • Android ").append(Build.VERSION.RELEASE);
        new android.app.AlertDialog.Builder(this).setTitle("সংযোগ ও সংস্করণ").setMessage(sb.toString()).setPositiveButton("ঠিক আছে", null).show();
    }

    /** অ্যাপ হঠাৎ বন্ধ হলে কারণটা (stack trace) রেখে দেয়; পরেরবার খুললে দেখায়, যাতে কপি করে পাঠানো যায়। */
    private void installCrashRecorder() {
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            try {
                java.io.StringWriter sw = new java.io.StringWriter();
                e.printStackTrace(new java.io.PrintWriter(sw));
                String head = "সংস্করণ " + getString(R.string.app_ver) + " • Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ") • " + Build.MANUFACTURER + " " + Build.MODEL + "\n\n";
                String body = sw.toString();
                getSharedPreferences("crash", 0).edit().putString("last", head + (body.length() > 6000 ? body.substring(0, 6000) : body)).commit();
            } catch (Throwable ignore) { }
            if (prev != null) prev.uncaughtException(t, e); else System.exit(2);
        });
    }
    /** ApplicationExitInfo.REASON_* (Android ১১+) */
    private static String exitName(int r) {
        switch (r) {
            case 1: return "অ্যাপ নিজে বন্ধ হয়েছে"; case 2: return "সিস্টেম জোর করে বন্ধ করেছে (SIGNAL)"; case 3: return "ফোনের মেমরি কম";
            case 4: return "জাভা ক্র্যাশ"; case 5: return "নেটিভ ক্র্যাশ"; case 6: return "সাড়া দেয়নি (ANR)"; case 7: return "চালুই হতে পারেনি";
            case 8: return "অনুমতি বদল"; case 9: return "অতিরিক্ত সম্পদ ব্যবহার"; case 10: return "ব্যবহারকারী/অন্য অ্যাপ বন্ধ করেছে"; case 11: return "ব্যবহারকারী Force stop করেছেন";
            case 12: return "নির্ভরশীল প্রসেস মরেছে"; case 13: return "অন্যান্য"; case 14: return "ফ্রিজার"; case 15: return "প্যাকেজের অবস্থা বদল"; case 16: return "অ্যাপ হালনাগাদ";
            default: return "অজানা";
        }
    }
    private void showLastCrash() {
        final android.content.SharedPreferences sp = getSharedPreferences("crash", 0);
        String l0 = sp.getString("last", ""), step = sp.getString("step", "");
        sp.edit().remove("last").putString("step", "").apply();
        if (l0.isEmpty() && step.isEmpty()) return;
        StringBuilder lb = new StringBuilder();
        if (!step.isEmpty()) lb.append("বন্ধ হওয়ার সময় ধাপ: ").append(step).append("\n");
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                android.app.ActivityManager am = (android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE);
                for (android.app.ApplicationExitInfo x : am.getHistoricalProcessExitReasons(null, 0, 3))
                    lb.append("সিস্টেমের রেকর্ড: কারণ=").append(x.getReason()).append(" (").append(exitName(x.getReason())).append(") ").append(x.getDescription() == null ? "" : x.getDescription()).append("\n");
            } catch (Throwable ignore) { }
        }
        if (!l0.isEmpty()) lb.append("\n").append(l0);
        final String last = lb.toString();
        TextView tv = new TextView(this); tv.setText(last); tv.setTextSize(11); tv.setTextIsSelectable(true); tv.setPadding(dp(16), dp(8), dp(16), dp(8));
        ScrollView sv = new ScrollView(this); sv.addView(tv);
        new android.app.AlertDialog.Builder(this).setTitle("গতবার অ্যাপ হঠাৎ বন্ধ হয়েছিল").setView(sv)
            .setPositiveButton("কপি করুন", (d, w) -> { android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE); if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("crash", last)); })
            .setNegativeButton("বন্ধ", null).show();
    }
    @Override protected void onResume() {
        super.onResume();
        showLastCrash();
        if (loadFailed) { loadFailed = false; refresh(true); }
        Installer.listener = (ok, pkg, msg) -> ui.post(() -> { busy = false; if (ok) for (Store.Item it : all) if (it.pkg.equals(pkg)) dismissAsk(it.id); if (current != null) { say(msg, ok); renderDetail(); } refresh(false); if (!queue.isEmpty()) { queueDone++; nextInQueue(); } else if (queueTotal > 0) { queueTotal = 0; queueDone = 0; } });
        if (!all.isEmpty()) bg.execute(() -> { store.inspectInstalled(all); ui.post(this::redraw); });
        ui.removeCallbacks(poll); ui.post(poll);
        // "এই উৎস থেকে ইনস্টল" অনুমতি দিয়ে ফিরলে যেখানে থেমেছিল সেখান থেকেই চলে
        if (resumeId != null && current != null && current.id.equals(resumeId) && (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls())) { resumeId = null; onMain(current); }
    }
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i); String id = i.getStringExtra(Account.EXTRA_APP);
        if (id == null) return;
        if (all.isEmpty()) { openId = id; refresh(false); } else startAsked(id);
    }
    @Override protected void onPause() { super.onPause(); Installer.listener = null; ui.removeCallbacks(poll); }
    @Override protected void onDestroy() { super.onDestroy(); try { if (netCb != null) ((android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).unregisterNetworkCallback(netCb); } catch (Throwable ignore) { } bg.shutdownNow(); }
    @Override public void onBackPressed() { if (detail != null) closeDetail(); else super.onBackPressed(); }

    // ---------- ডেটা ----------
    private void refresh(boolean first) {
        if (first) banner(getString(R.string.loading), false);
        bg.execute(() -> {
            try {
                List<Store.Item> l = store.load(); store.inspectInstalled(l);
                try { store.check(l); lastCheck = System.currentTimeMillis(); } catch (Exception e) { /* যাচাই-সেবা না পেলে তালিকা তবু দেখাই */ }
                ui.post(() -> { loadFailed = false; all.clear(); all.addAll(l); filter(); warnBanner(); debugAutomation(); if (openId != null) { startAsked(openId); openId = null; } syncAsks(); });
            } catch (Throwable e) { ui.post(() -> { loadFailed = true; banner("সংযোগ হয়নি — এখানে চাপ দিয়ে আবার চেষ্টা করুন (নেট ফিরলে নিজেই চেষ্টা করবে)", true); }); }
        });
    }
    /** শুধু debuggable বিল্ডে: CI স্ক্রিনশটের জন্য intent extra "open" (অ্যাপ-আইডি) ও "act"="install" */
    private boolean autoDone;
    private void debugAutomation() {
        if (autoDone || (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) return;
        String id = getIntent().getStringExtra("open"); if (id == null) return; autoDone = true;
        for (Store.Item it : all) if (it.id.equals(id)) { openDetail(it); if ("install".equals(getIntent().getStringExtra("act"))) onMain(it); }
    }
    private void redraw() { filter(); warnBanner(); if (current != null) renderDetail(); }
    private void filter() {
        String q = search.getText().toString().trim().toLowerCase(Locale.ROOT); shown.clear();
        for (Store.Item it : all) if (q.isEmpty() || (it.name + " " + it.tagline + " " + it.pkg).toLowerCase(Locale.ROOT).contains(q)) shown.add(it);
        adapter.notifyDataSetChanged();
    }
    private void warnBanner() {
        int bad = 0, upd = 0;
        for (Store.Item it : all) { if (it.checkStatus.equals("revoked") || it.checkStatus.equals("signer-mismatch")) bad++; else if (it.checkStatus.equals("update") || it.checkStatus.equals("update-required")) upd++; }
        if (bad == 0 && !asks.isEmpty()) banner("💻 কম্পিউটার থেকে অনুরোধ: " + asks.get(0).name + (asks.size() > 1 ? " (আরও " + bn(asks.size() - 1) + "টি)" : "") + " — ইনস্টল করতে এখানে চাপুন", false);
        else if (bad > 0) banner("⚠ আপনার ফোনের " + bn(bad) + "টি অ্যাপে নিরাপত্তা-সমস্যা ধরা পড়েছে — অ্যাপে ঢুকে দেখুন", true);
        else if (upd > 0) banner(queueTotal > 0 ? bn(queueTotal) + "টি অ্যাপ হালনাগাদ হচ্ছে…" : bn(upd) + "টি অ্যাপের নতুন সংস্করণ আছে — সব হালনাগাদ করতে এখানে চাপুন", false);
        else banner(null, false);
    }
    private void banner(String t, boolean bad) {
        if (t == null) { banner.setVisibility(View.GONE); return; }
        banner.setText(t); banner.setVisibility(View.VISIBLE);
        banner.setBackgroundColor(Color.parseColor(bad ? "#fdebe7" : "#e8f3ec")); banner.setTextColor(Color.parseColor(bad ? "#7a1f12" : "#0b4d31"));
    }

    // ---------- তালিকার সারি ----------
    private View row(Store.Item it) {
        LinearLayout r = new LinearLayout(this); r.setOrientation(LinearLayout.HORIZONTAL); r.setGravity(Gravity.CENTER_VERTICAL);
        r.setBackground(round(Color.WHITE, 14, Color.parseColor("#e1e6e3"))); r.setPadding(dp(12), dp(12), dp(12), dp(12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.setMargins(0, dp(4), 0, dp(4)); r.setLayoutParams(new android.widget.AbsListView.LayoutParams(-1, -2));
        FrameLayout w = new FrameLayout(this); w.setPadding(0, dp(2), 0, dp(2)); w.addView(r, lp);
        r.addView(icon(it, 48));
        LinearLayout mid = new LinearLayout(this); mid.setOrientation(LinearLayout.VERTICAL); mid.setPadding(dp(12), 0, dp(8), 0);
        mid.addView(text(it.name, 16, Color.parseColor("#12201a"), true));
        TextView t = text(it.tagline, 12, Color.parseColor("#5b6b63"), false); t.setMaxLines(2); mid.addView(t);
        r.addView(mid, new LinearLayout.LayoutParams(0, -2, 1f));
        TextView act = text(actionLabel(it), 13, it.live() ? BRAND : Color.parseColor("#8a948f"), true); act.setGravity(Gravity.CENTER); r.addView(act);
        return w;
    }
    private String actionLabel(Store.Item it) {
        if (!it.live() && !it.installed()) return "শীঘ্রই";
        if (it.checkStatus.equals("revoked") || it.checkStatus.equals("signer-mismatch")) return "⚠ মুছুন";
        if (it.installed()) return it.checkStatus.startsWith("update") ? "হালনাগাদ" : "ইনস্টল করা";
        return "ইনস্টল";
    }

    // ---------- বিবরণ ----------
    private void openDetail(Store.Item it) {
        current = it; ScrollView sv = new ScrollView(this); sv.setBackgroundColor(Color.parseColor("#f4f6f5")); sv.setFillViewport(true);
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setPadding(dp(16), dp(12), dp(16), dp(24)); sv.addView(col);
        detail = sv; stage.addView(sv, new FrameLayout.LayoutParams(-1, -1)); search.setVisibility(View.GONE); renderDetail();
    }
    private void closeDetail() { stage.removeView(detail); detail = null; current = null; search.setVisibility(View.VISIBLE); }

    private void renderDetail() {
        if (detail == null || current == null) return;
        Store.Item it = current; LinearLayout col = (LinearLayout) ((ScrollView) detail).getChildAt(0); col.removeAllViews();
        Button back = button("← সব অ্যাপ", false); back.setOnClickListener(v -> closeDetail()); col.addView(back, new LinearLayout.LayoutParams(-2, -2));
        LinearLayout h = new LinearLayout(this); h.setGravity(Gravity.CENTER_VERTICAL); h.setPadding(0, dp(10), 0, dp(10)); h.addView(icon(it, 72));
        LinearLayout m = new LinearLayout(this); m.setOrientation(LinearLayout.VERTICAL); m.setPadding(dp(14), 0, 0, 0);
        m.addView(text(it.name, 22, Color.parseColor("#12201a"), true)); m.addView(text("ZipCart", 13, Color.parseColor("#5b6b63"), false)); h.addView(m, new LinearLayout.LayoutParams(0, -2, 1f)); col.addView(h);

        LinearLayout facts = new LinearLayout(this); facts.setOrientation(LinearLayout.HORIZONTAL);
        facts.addView(fact("সংস্করণ", it.version.isEmpty() ? "—" : it.version)); facts.addView(fact("নিরাপত্তা", verdictBn(it), isBad(it))); facts.addView(fact("গ্রেড", isBad(it) || it.grade.isEmpty() ? "—" : it.grade));
        col.addView(facts);

        if (!it.checkNote.isEmpty() && !it.checkStatus.equals("ok")) {
            boolean bad = it.checkStatus.equals("revoked") || it.checkStatus.equals("signer-mismatch");
            TextView n = text((bad ? "⚠ " : "ℹ ") + it.checkNote, 14, Color.parseColor(bad ? "#7a1f12" : "#0b4d31"), true); n.setBackground(round(Color.parseColor(bad ? "#fdebe7" : "#e8f3ec"), 10, 0)); n.setPadding(dp(12), dp(10), dp(12), dp(10));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = dp(10); col.addView(n, p);
        }

        dBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal); dBar.setMax(100); dBar.setVisibility(View.GONE);
        dStatus = text("", 13, Color.parseColor("#33433b"), false);
        dMain = button(mainLabel(it), true); dMain.setFilterTouchesWhenObscured(true); dMain.setEnabled(canAct(it) && !busy); if (!canAct(it)) { dMain.setBackground(round(Color.parseColor("#c9d1cd"), 12, 0)); dMain.setTextColor(Color.parseColor("#5b6b63")); }
        dMain.setOnClickListener(v -> onMain(it));
        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(-1, dp(48)); mp.topMargin = dp(12); col.addView(dMain, mp);
        col.addView(dBar, new LinearLayout.LayoutParams(-1, -2)); col.addView(dStatus);
        dSecond = null;
        if (it.installed()) {
            dSecond = button(it.checkStatus.equals("revoked") || it.checkStatus.equals("signer-mismatch") ? "এখনই মুছে ফেলুন" : "মুছে ফেলুন", false);
            dSecond.setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + it.pkg))));
            LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, dp(44)); sp.topMargin = dp(6); col.addView(dSecond, sp);
        }
        col.addView(heading("বিবরণ")); col.addView(text(it.description.isEmpty() ? it.tagline : it.description, 14, Color.parseColor("#24332b"), false));
        if (!it.perms.isEmpty()) { col.addView(heading("অ্যাপ যা ব্যবহার করবে")); for (String p : it.perms) col.addView(text("• " + p, 14, Color.parseColor("#24332b"), false)); }
        Button web = button("নিরাপত্তা-বিবরণ ও অভিযোগ (ওয়েবে)", false);
        web.setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.store_url).replaceAll("/+$", "") + "/a/" + it.id))));
        LinearLayout.LayoutParams wp = new LinearLayout.LayoutParams(-1, dp(44)); wp.topMargin = dp(14); col.addView(web, wp);
        col.addView(text("ইনস্টলের আগে ফাইলের SHA-256 ও স্টোরের ডিজিটাল স্বাক্ষর এই ফোনেই মেলানো হয়; না মিললে ইনস্টল হয় না। এটি Google Play Protect-এর বিকল্প নয়।", 11, Color.parseColor("#6b7a72"), false));
    }

    private boolean canAct(Store.Item it) {
        if (it.pkg.isEmpty()) return false;
        if (it.checkStatus.equals("revoked") || it.checkStatus.equals("signer-mismatch")) return false;
        return it.live() || it.installed();
    }
    private String mainLabel(Store.Item it) {
        if (it.checkStatus.equals("revoked") || it.checkStatus.equals("signer-mismatch")) return "ইনস্টল বন্ধ";
        if (!it.live() && !it.installed()) return "শীঘ্রই আসছে";
        if (it.installed() && it.checkStatus.startsWith("update") && it.live()) return "হালনাগাদ করুন";
        if (it.installed()) return "খুলুন";
        return "যাচাই করে ইনস্টল";
    }
    private void onMain(Store.Item it) {
        if (it.installed() && !(it.checkStatus.startsWith("update") && it.live())) {
            Intent l = getPackageManager().getLaunchIntentForPackage(it.pkg);
            if (l != null) startActivity(l); else say("অ্যাপ খোলা গেল না", false);
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            resumeId = it.id;
            say("\"এই উৎস থেকে অ্যাপ ইনস্টল\" অনুমতি দিয়ে ফিরে আসুন; ইনস্টল নিজে থেকেই চলবে।", false);
            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); return;
        }
        fetchAndInstall(it);
    }
    /** যাচাই → ডাউনলোড → SHA-256/সাইনার মিলিয়ে ইনস্টল। বিবরণ-পাতা না খোলা থাকলেও (সব-হালনাগাদে) চলে। */
    private void fetchAndInstall(Store.Item it) {
        if (busy) return; busy = true; if (dMain != null) dMain.setEnabled(false); if (dBar != null) { dBar.setVisibility(View.VISIBLE); dBar.setProgress(0); }
        cancel = false;
        bg.execute(() -> {
            try {
                Installer.mark(this, "স্টোরের যাচাই-তথ্য আনা");
                ui.post(() -> say(prefix() + "যাচাই-তথ্য আনা হচ্ছে…", true));
                JSONObject rel = store.release(it.id);
                if (!rel.optString("package").equals(it.pkg)) throw new SecurityException("প্যাকেজ-নাম মেলেনি — বন্ধ");
                ui.post(() -> say(prefix() + "✓ স্টোরের স্বাক্ষর মিলেছে। নামছে…", true));
                Installer.mark(this, "APK নামানো");
                File f = store.download(rel, (got, total) -> { if (cancel) throw new IllegalStateException("বাতিল করা হয়েছে"); ui.post(() -> { if (dBar != null) dBar.setProgress((int) (got * 100 / Math.max(1, total))); say(prefix() + String.format(Locale.ROOT, "নামছে… %.1f / %.1f MB", got / 1048576.0, total / 1048576.0), true); }); });
                ui.post(() -> { if (dBar != null) dBar.setProgress(100); say(prefix() + "✓ SHA-256 মিলেছে। ইনস্টল হচ্ছে — ফোন চাইলে \"ইনস্টল\" চাপুন।", true); });
                Installer.install(this, f, it.pkg);
            } catch (Throwable e) {
                Installer.mark(this, "");
                ui.post(() -> { busy = false; say(e instanceof Error ? "এই ফোনে ইনস্টল করা গেল না। অ্যাপ স্টোর হালনাগাদ করুন। (" + e.getClass().getSimpleName() + ")" : e.getMessage() == null ? "ব্যর্থ হয়েছে: " + e : e.getMessage(), false); if (dBar != null) dBar.setVisibility(View.GONE); if (dMain != null) dMain.setEnabled(true); if (!queue.isEmpty()) { queueDone++; nextInQueue(); } else { queueTotal = 0; queueDone = 0; } });
            }
        });
    }
    private String prefix() { return queueTotal > 1 ? "(" + bn(Math.min(queueDone + 1, queueTotal)) + "/" + bn(queueTotal) + ") " : ""; }
    private void nextInQueue() { Store.Item n = queue.poll(); if (n == null) { queueTotal = 0; queueDone = 0; return; } fetchAndInstall(n); }
    /** ব্যানারে চাপ: যত অ্যাপের হালনাগাদ আছে সবগুলো একটার পর একটা। */
    private void updateAll() {
        if (busy || !queue.isEmpty()) return;
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); return;
        }
        for (Store.Item it : all) if (it.installed() && it.live() && it.checkStatus.startsWith("update")) queue.add(it);
        queueTotal = queue.size(); queueDone = 0;
        if (queueTotal == 0) return;
        banner(bn(queueTotal) + "টি অ্যাপ হালনাগাদ হচ্ছে…", false);
        nextInQueue();
    }
    private void say(String t, boolean ok) { if (dStatus != null) { dStatus.setText(t); dStatus.setTextColor(Color.parseColor(ok ? "#0b4d31" : "#7a1f12")); } }

    // ---------- অ্যাকাউন্ট: কম্পিউটার থেকে পাঠানো ইনস্টল ----------
    private void syncAsks() {
        if (!account.loggedIn()) return;
        bg.execute(() -> {
            try {
                List<Account.Ask> l = account.pending();
                ui.post(() -> {
                    asks = l;
                    for (Account.Ask a : new ArrayList<>(l)) for (Store.Item it : all) if (it.id.equals(a.id) && it.installed() && !it.checkStatus.startsWith("update")) dismissAsk(a.id);
                    if (!all.isEmpty() && !loadFailed) warnBanner();
                });
            } catch (Exception ignore) { /* পরের বার */ }
        });
    }
    /** নোটিফিকেশন বা ব্যানারে চাপ = ইনস্টল করতে চাওয়া। সার্ভারে সত্যিই অনুরোধটি থাকলে তবেই নিজে শুরু হয় (অন্য অ্যাপ Intent পাঠিয়ে শুরু করাতে পারে না) */
    private void startAsked(String id) {
        bg.execute(() -> {
            boolean real = false;
            try { for (Account.Ask a : account.pending()) if (a.id.equals(id)) real = true; } catch (Exception ignore) { /* অফলাইন: শুধু পাতা খুলবে */ }
            boolean go = real;
            ui.post(() -> {
                openAsked(id);
                if (go && !busy && current != null && current.id.equals(id) && canAct(current) && (!current.installed() || current.checkStatus.startsWith("update"))) onMain(current);
            });
        });
    }
    /** অনুরোধের অ্যাপটির পাতা খোলে */
    private void openAsked(String id) {
        for (Store.Item it : all) if (it.id.equals(id)) {
            if (detail != null) closeDetail();
            openDetail(it);
            if (it.installed() && !it.checkStatus.startsWith("update")) { say("অ্যাপটি এই ফোনে আগে থেকেই আছে।", true); dismissAsk(id); }
            return;
        }
    }
    private void dismissAsk(String id) {
        boolean had = false;
        for (java.util.Iterator<Account.Ask> i = asks.iterator(); i.hasNext(); ) if (i.next().id.equals(id)) { i.remove(); had = true; }
        if (!had) return;
        android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE); if (nm != null) nm.cancel(id.hashCode());
        warnBanner(); bg.execute(() -> account.done(id));
    }
    private void accountMenu() {
        if (!account.loggedIn()) { askEmail(); return; }
        new android.app.AlertDialog.Builder(this).setTitle(account.email())
            .setMessage("✓ এই ফোনে আপনি লগইন করা আছেন, আর কিছু করতে হবে না।\n\nকম্পিউটারে " + getString(R.string.store_url) + " থেকে পাঠানো অনুরোধ এই ফোনে আসবে।")
            .setPositiveButton("ঠিক আছে", null)
            .setNegativeButton("লগ আউট", (d, w) -> bg.execute(() -> { account.logout(); ui.post(() -> { asks = new ArrayList<>(); warnBanner(); banner("লগ আউট হয়েছে", false); }); })).show();
    }
    private EditText field(String hint, int type) { EditText e = new EditText(this); e.setHint(hint); e.setSingleLine(true); e.setInputType(type); return e; }
    private void askEmail() {
        EditText e = field("আপনার ইমেইল", android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        ask("লগইন: কম্পিউটার থেকে ইনস্টল", "ইমেইলে ৬ সংখ্যার কোড যাবে। ইমেইল ও ফোনের মডেল-নাম স্টোরে রাখা হয়।", e, "কোড পাঠান", () -> {
            String email = e.getText().toString().trim();
            account.sendCode(email);
            ui.post(() -> askCode(email));
        });
    }
    private void askCode(String email) {
        EditText c = field("৬ সংখ্যার কোড", android.text.InputType.TYPE_CLASS_NUMBER);
        ask("কোড দিন", email + " ঠিকানায় কোড গেছে (স্প্যাম ফোল্ডারও দেখুন)।", c, "লগইন", () -> {
            account.login(email, c.getText().toString().trim());
            ui.post(() -> {
                banner("লগইন হয়েছে: " + email, false);
                if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 1);
                syncAsks();
            });
        });
    }
    private interface Net { void run() throws Exception; }
    private void ask(String title, String msg, EditText field, String ok, Net net) {
        FrameLayout box = new FrameLayout(this); box.setPadding(dp(20), 0, dp(20), 0); box.addView(field);
        new android.app.AlertDialog.Builder(this).setTitle(title).setMessage(msg).setView(box).setNegativeButton("বন্ধ", null)
            .setPositiveButton(ok, (d, w) -> bg.execute(() -> {
                try { net.run(); }
                catch (Exception x) { ui.post(() -> android.widget.Toast.makeText(this, x instanceof Api.ApiError ? x.getMessage() : "সংযোগ হয়নি; আবার চেষ্টা করুন", android.widget.Toast.LENGTH_LONG).show()); }
            })).show();
    }

    // ---------- ছোট সাহায্যকারী ----------
    private boolean isBad(Store.Item it) { return it.checkStatus.equals("revoked") || it.checkStatus.equals("signer-mismatch"); }
    /** ফোনে-থাকা কপিতে সমস্যা ধরা পড়লে স্টোরের আসল ফাইলের "নিরাপদ" রায় না দেখিয়ে সমস্যাটাই দেখাই */
    private String verdictBn(Store.Item it) { if (it.checkStatus.equals("revoked")) return "প্রত্যাহার"; if (it.checkStatus.equals("signer-mismatch")) return "সন্দেহজনক"; switch (it.verdict) { case "safe": return "নিরাপদ"; case "review": return it.state.equals("approved") ? "অনুমোদিত" : "পর্যালোচনায়"; case "blocked": return "বন্ধ"; default: return "—"; } }
    private View fact(String k, String v) { return fact(k, v, false); }
    private View fact(String k, String v, boolean bad) {
        LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL); c.setGravity(Gravity.CENTER); c.setBackground(round(Color.WHITE, 10, Color.parseColor("#e1e6e3"))); c.setPadding(dp(6), dp(8), dp(6), dp(8));
        c.addView(text(v, 15, Color.parseColor(bad ? "#b3261e" : "#12201a"), true)); c.addView(text(k, 11, Color.parseColor("#6b7a72"), false));
        ((TextView) c.getChildAt(0)).setGravity(Gravity.CENTER); ((TextView) c.getChildAt(1)).setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, 1f); p.setMargins(dp(3), 0, dp(3), 0); c.setLayoutParams(p); return c;
    }
    private TextView heading(String t) { TextView h = text(t, 16, Color.parseColor("#12201a"), true); h.setPadding(0, dp(16), 0, dp(4)); return h; }
    private final LruCache<String, Bitmap> icons = new LruCache<>(60);
    /** বিষয়ভিত্তিক আইকন (PNG) নামিয়ে দেখায়; না এলে প্রথম অক্ষরের রঙিন বর্গ থাকে */
    private View icon(Store.Item it, int size) {
        final android.widget.ImageView iv = new android.widget.ImageView(this);
        iv.setLayoutParams(new LinearLayout.LayoutParams(dp(size), dp(size))); iv.setScaleType(android.widget.ImageView.ScaleType.FIT_CENTER);
        final String key = it.id; Bitmap hit = icons.get(key);
        if (hit != null) { iv.setImageBitmap(hit); return iv; }
        iv.setImageDrawable(letterIcon(it, size));
        bg.execute(() -> {
            try {
                byte[] b = store.api.bytes("/icons/" + key + ".png");
                Bitmap bm = BitmapFactory.decodeByteArray(b, 0, b.length);
                if (bm != null) { icons.put(key, bm); runOnUiThread(() -> iv.setImageBitmap(bm)); }
            } catch (Exception ignore) { /* অক্ষর-আইকনই থাকবে */ }
        });
        return iv;
    }
    private android.graphics.drawable.Drawable letterIcon(Store.Item it, int size) {
        int c; try { c = Color.parseColor(it.color); } catch (Exception e) { c = BRAND; }
        return round(c, size / 4, 0);
    }
    private TextView text(String s, int sp, int color, boolean bold) { TextView t = new TextView(this); t.setText(s); t.setTextSize(sp); t.setTextColor(color); if (bold) t.setTypeface(Typeface.DEFAULT_BOLD); return t; }
    private Button button(String s, boolean primary) {
        Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(15); b.setTextColor(primary ? Color.WHITE : BRAND);
        b.setBackground(primary ? round(BRAND, 12, 0) : round(Color.WHITE, 12, BRAND)); return b;
    }
    private GradientDrawable round(int fill, int radiusDp, int stroke) {
        GradientDrawable g = new GradientDrawable(); g.setColor(fill); g.setCornerRadius(dp(radiusDp)); if (stroke != 0) g.setStroke(dp(1), stroke); return g;
    }
    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private static String bn(int n) { StringBuilder s = new StringBuilder(); for (char c : String.valueOf(n).toCharArray()) s.append((char) ('০' + (c - '0'))); return s.toString(); }
}
