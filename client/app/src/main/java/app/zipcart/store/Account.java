package app.zipcart.store;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** স্টোর-অ্যাকাউন্ট: কম্পিউটারের ওয়েব থেকে পাঠানো ইনস্টল-অনুরোধ আনা ও নোটিফিকেশন। নিজে কিছু ইনস্টল করে না। নেটওয়ার্ক-ডাক ব্যাকগ্রাউন্ড থ্রেডে। */
final class Account {
    static final String EXTRA_APP = "install_app";
    private static final int JOB = 7001;

    static final class Ask { final String id, name; Ask(String i, String n) { id = i; name = n; } }

    private final Context ctx; private final Api api; private final SharedPreferences sp;
    Account(Context c, Api a) { ctx = c.getApplicationContext(); api = a; sp = ctx.getSharedPreferences("account", Context.MODE_PRIVATE); api.auth = sp.getString("token", ""); }

    String email() { return sp.getString("email", ""); }
    boolean loggedIn() { return !sp.getString("token", "").isEmpty(); }

    void sendCode(String email) throws Exception { api.json("/api/account/code", new JSONObject().put("email", email)); }

    void login(String email, String code) throws Exception {
        String device = (Build.MANUFACTURER + " " + Build.MODEL).trim();
        JSONObject r = api.json("/api/account/verify", new JSONObject().put("email", email).put("code", code).put("device", device));
        String t = r.getString("token");
        sp.edit().clear().putString("token", t).putString("email", r.getString("email")).apply();
        api.auth = t; schedule(ctx);
    }

    void logout() {
        try { api.json("/api/device/logout", new JSONObject()); } catch (Exception ignore) { /* অফলাইন হলেও ফোন থেকে মুছি; ওয়েবে "ফোনটি সরান" আছে */ }
        forget();
    }
    private void forget() {
        sp.edit().clear().apply(); api.auth = "";
        JobScheduler js = ctx.getSystemService(JobScheduler.class); if (js != null) js.cancel(JOB);
    }

    List<Ask> pending() throws Exception {
        List<Ask> out = new ArrayList<>();
        if (!loggedIn()) return out;
        JSONArray a;
        try { a = api.json("/api/device/installs", null).getJSONArray("installs"); }
        catch (Api.ApiError e) { if (e.code == 401) forget(); throw e; }
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i); String id = o.optString("appId");
            if (id.matches("[a-z0-9-]{2,60}")) out.add(new Ask(id, o.optString("name", id)));
        }
        return out;
    }

    void done(String appId) {
        if (!loggedIn()) return;
        try { api.json("/api/device/done", new JSONObject().put("appId", appId)); } catch (Exception ignore) { /* পরেরবার আবার আসবে */ }
    }

    static void schedule(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js == null || js.getPendingJob(JOB) != null) return;
        js.schedule(new JobInfo.Builder(JOB, new ComponentName(c, SyncJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(15 * 60 * 1000L).setPersisted(true).build());
    }

    /** প্রতিটি অনুরোধের জন্য একবারই নোটিফিকেশন */
    void notifyNew(List<Ask> asks) {
        Set<String> seen = sp.getStringSet("notified", new HashSet<>()), now = new HashSet<>();
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        for (Ask a : asks) {
            now.add(a.id);
            if (seen.contains(a.id) || nm == null) continue;
            if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel("installs", "কম্পিউটার থেকে পাঠানো ইনস্টল", NotificationManager.IMPORTANCE_HIGH));
            Intent i = new Intent(ctx, MainActivity.class).putExtra(EXTRA_APP, a.id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(ctx, a.id.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(ctx, "installs") : new Notification.Builder(ctx);
            nm.notify(a.id.hashCode(), b.setSmallIcon(android.R.drawable.stat_sys_download_done).setContentTitle(a.name + " ইনস্টল করবেন?").setContentText("কম্পিউটার থেকে অনুরোধ এসেছে — চাপ দিন").setContentIntent(pi).setAutoCancel(true).build());
        }
        sp.edit().putStringSet("notified", now).apply();
    }
}
