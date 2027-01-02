package app.zipcart.store;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** সিস্টেমের PackageInstaller সেশনে ইনস্টল। যাচাই-করা ফাইল ছাড়া এটি ডাকা হয় না; প্যাকেজ-নাম ও সাইনার না মিললে Android নিজেই ফিরিয়ে দেয়। */
public final class Installer extends BroadcastReceiver {
    static final String ACTION = "app.zipcart.store.INSTALL_RESULT";
    interface Listener { void on(boolean ok, String pkg, String msg); }
    static volatile Listener listener;

    /** কোন ধাপে আছি তা লিখে রাখে; অ্যাপ হঠাৎ মরে গেলে পরেরবার কোন ধাপে মরেছিল দেখানো যায়। "" = নিরাপদে শেষ। */
    static void mark(Context c, String step) { try { c.getSharedPreferences("crash", 0).edit().putString("step", step).commit(); } catch (Throwable ignore) { } }

    static void install(Context c, File apk, String pkg) throws Exception {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        sp.setAppPackageName(pkg);
        if (Build.VERSION.SDK_INT >= 26) sp.setInstallReason(PackageManager.INSTALL_REASON_USER);
        // Android ১২+: এই স্টোরের নিজে-ইনস্টল-করা অ্যাপের হালনাগাদে নিশ্চিতকরণ-ডায়ালগ ছাড়াই (শর্ত না মিললে সিস্টেম নিজেই ডায়ালগ দেখায়; আমরা সেটি আগের মতো সামলাই)
        if (Build.VERSION.SDK_INT >= 31) sp.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        mark(c, "ইনস্টল-সেশন খোলা");
        int id = pi.createSession(sp);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            mark(c, "ইনস্টল-সেশনে ফাইল লেখা");
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("base.apk", 0, apk.length())) {
                byte[] b = new byte[65536]; int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                s.fsync(out);
            }
            Intent i = new Intent(c, Installer.class).setAction(ACTION).setPackage(c.getPackageName()).putExtra("pkg", pkg).putExtra("file", apk.getPath());
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            mark(c, "ইনস্টল চালু করা (commit)");
            s.commit(PendingIntent.getBroadcast(c, id, i, fl).getIntentSender());
        } catch (Exception e) { pi.abandonSession(id); throw e; }
    }

    @Override public void onReceive(Context c, Intent in) {
        try { handle(c, in); }
        catch (Throwable t) { android.widget.Toast.makeText(c, "ইনস্টলের ফল পড়তে সমস্যা: " + t, android.widget.Toast.LENGTH_LONG).show(); }
    }

    private void handle(Context c, Intent in) {
        int st = in.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        String pkg = in.getStringExtra("pkg"), file = in.getStringExtra("file");
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = in.getParcelableExtra(Intent.EXTRA_INTENT);
            mark(c, "ফোনের ইনস্টল-নিশ্চিতকরণ পর্দা");
            if (confirm != null) { confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(confirm); }
            return;
        }
        mark(c, "");
        if (file != null) { try { File cf = new File(file).getCanonicalFile(), root = new File(c.getCacheDir(), "apk").getCanonicalFile(); if (cf.getPath().startsWith(root.getPath() + File.separator)) cf.delete(); } catch (Exception ignore) { } }
        boolean ok = st == PackageInstaller.STATUS_SUCCESS;
        String msg = ok ? "ইনস্টল হয়েছে" : reason(st, in.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        Listener l = listener;
        if (l != null) l.on(ok, pkg, msg); else if (!ok && st != PackageInstaller.STATUS_FAILURE_ABORTED) android.widget.Toast.makeText(c, msg, android.widget.Toast.LENGTH_LONG).show();
    }

    private static String reason(int st, String sys) {
        switch (st) {
            case PackageInstaller.STATUS_FAILURE_ABORTED: return "ইনস্টল বাতিল করা হয়েছে";
            case PackageInstaller.STATUS_FAILURE_CONFLICT: return "ইনস্টল হয়নি: ফোনে একই নামের অন্য সাইনারের অ্যাপ আছে — আগে সেটি মুছুন (নকল হতে পারে)";
            case PackageInstaller.STATUS_FAILURE_INCOMPATIBLE: return "ইনস্টল হয়নি: এই ফোনের সঙ্গে সামঞ্জস্য নেই";
            case PackageInstaller.STATUS_FAILURE_INVALID: return "ইনস্টল হয়নি: ফাইল সঠিক নয়";
            case PackageInstaller.STATUS_FAILURE_STORAGE: return "ইনস্টল হয়নি: ফোনে জায়গা কম";
            case PackageInstaller.STATUS_FAILURE_BLOCKED: return "ইনস্টল আটকে দেওয়া হয়েছে (ফোনের সেটিং বা Play Protect)";
            default: return "ইনস্টল হয়নি" + (sys == null || sys.isEmpty() ? "" : " (" + sys + ")");
        }
    }
}
