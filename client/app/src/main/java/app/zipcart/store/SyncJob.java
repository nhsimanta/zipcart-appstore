package app.zipcart.store;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** ~১৫ মিনিট পরপর দেখে কম্পিউটার থেকে কোনো ইনস্টল-অনুরোধ এসেছে কি না। */
public final class SyncJob extends JobService {
    @Override public boolean onStartJob(JobParameters p) {
        new Thread(() -> {
            try {
                Account a = new Account(this, new Store(this, getString(R.string.store_url)).api);
                a.notifyNew(a.pending());
            } catch (Throwable ignore) { /* পরের বার */ }
            jobFinished(p, false);
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return false; }
}
