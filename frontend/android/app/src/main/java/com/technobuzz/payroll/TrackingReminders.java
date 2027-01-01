package com.technobuzz.payroll;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;

/** Local reminders must work even when the phone cannot reach the API. */
final class TrackingReminders {
    static final String CHANNEL = "sv_offline_reminders";
    static final String SESSION = "trackingSessionId";
    private static final int ID = 7022;
    private long first() { return prefs.getInt("warnMinutes", 5) * 60_000L; }
    private long repeat() { return prefs.getInt("repeatMinutes", 15) * 60_000L; }
    private static final String CLOSED = "taskClosedAt";
    private static final long[] BUZZ = {0, 500, 200, 500};

    private final NotificationManager manager;
    private final SharedPreferences prefs;
    private final Context context;
    private final AlarmManager alarms;
    private final PendingIntent alarm;

    TrackingReminders(Context ctx) {
        context = ctx.getApplicationContext();
        prefs = context.getSharedPreferences(LiveLocationService.PREFS_NAME, Context.MODE_PRIVATE);
        manager = context.getSystemService(NotificationManager.class);
        alarms = context.getSystemService(AlarmManager.class);
        alarm = PendingIntent.getBroadcast(context, ID, new Intent(context, ReminderReceiver.class),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Offline reminders",
            NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Reminders when your shift location stops updating");
        channel.enableVibration(true);
        channel.setVibrationPattern(BUZZ);
        channel.setSound(Settings.System.DEFAULT_NOTIFICATION_URI, new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
        manager.createNotificationChannel(channel);
    }

    boolean enabled() {
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled() && channel != null
            && channel.getImportance() >= NotificationManager.IMPORTANCE_DEFAULT
            && channel.getSound() != null && channel.shouldVibrate();
    }

    boolean precise() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms();
    }

    private void schedule(long delay) {
        long at = SystemClock.elapsedRealtime() + Math.max(1L, delay);
        if (precise()) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, alarm);
                return;
            } catch (SecurityException ignored) {
                // Special access may have been revoked between checking and scheduling.
            }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, alarm);
    }

    void taskClosed() {
        synchronized (TrackingReminders.class) {
            if (!prefs.getBoolean("active", false) || prefs.contains(CLOSED)) return;
            prefs.edit().putLong(CLOSED, System.currentTimeMillis()).apply();
            check();
        }
    }

    void appOpened() {
        synchronized (TrackingReminders.class) {
            if (!prefs.getBoolean("active", false)) return;
            prefs.edit().remove(CLOSED).apply();
            if (System.currentTimeMillis() - prefs.getLong("lastPingOkAt", 0) < first()) {
                clearAlert();
            }
            check();
        }
    }

    private void clearAlert() {
        if (!prefs.contains("lastReminder")) return;
        prefs.edit().remove("lastReminder").apply();
        manager.cancel(ID);
    }

    // Both the WebView and the foreground service can receive a successful ping.
    void begin(String sessionId, long lastUpdate) {
        synchronized (TrackingReminders.class) {
            if (prefs.getBoolean("active", false) && sessionId.equals(prefs.getString(SESSION, null))
                    && prefs.contains("lastPingOkAt")) {
                check();
                return;
            }
            long now = System.currentTimeMillis();
            prefs.edit().putBoolean("active", true).putString(SESSION, sessionId).remove("lastReminder").remove(CLOSED)
                .putLong("lastPingOkAt", lastUpdate > 0 ? Math.min(now, lastUpdate) : now).apply();
            manager.cancel(ID);
            check();
        }
    }

    void confirmed(String sessionId) {
        synchronized (TrackingReminders.class) {
            if (!prefs.getBoolean("active", false) || !sessionId.equals(prefs.getString(SESSION, ""))) return;
            prefs.edit().putLong("lastPingOkAt", System.currentTimeMillis()).apply();
            // Background GPS can keep succeeding after the user swipes the app away.
            if (prefs.contains(CLOSED)) return;
            clearAlert();
            schedule(first());
        }
    }

    void stop() {
        synchronized (TrackingReminders.class) {
            prefs.edit().putBoolean("active", false).remove(SESSION).remove("lastPingOkAt")
                .remove("lastReminder").remove(CLOSED).apply();
            alarms.cancel(alarm);
            manager.cancel(ID);
        }
    }

    long check() {
        synchronized (TrackingReminders.class) {
            if (!prefs.getBoolean("active", false)) return first();
            long delay = evaluate();
            schedule(delay);
            return delay;
        }
    }

    private long evaluate() {
        long now = System.currentTimeMillis();
        long last = prefs.getLong("lastPingOkAt", 0);
        if (last <= 0 || last > now) {
            prefs.edit().putLong("lastPingOkAt", now).remove("lastReminder").apply();
            return first();
        }
        long closed = prefs.getLong(CLOSED, 0);
        long previous = prefs.getLong("lastReminder", 0);
        long firstMiss = closed > 0 ? Math.min(last, closed) : last;
        long due = previous > 0 && previous <= now ? previous + repeat() : firstMiss + first();
        if (due > now) return due - now;
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        if (!manager.areNotificationsEnabled() || channel == null
                || channel.getImportance() == NotificationManager.IMPORTANCE_NONE) return first();
        Intent open = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        boolean reopen = closed > 0 && now - closed >= first();
        String message = reopen
            ? "काम सुरू आहे. अ‍ॅप पुन्हा उघडा • Your shift is active. Tap to reopen Tracker."
            : "GPS आणि इंटरनेट सुरू करा • Turn on GPS and internet. Tap to reconnect.";
        try {
            manager.notify(ID, new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_location_off)
                .setContentTitle(reopen ? "अ‍ॅप उघडा • Open Tracker" : "लोकेशन बंद • Tracking offline")
                .setContentText(message)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(context, ID, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .build());
            prefs.edit().putLong("lastReminder", now).apply();
        } catch (SecurityException ignored) {
            return 60_000L;
        }
        return repeat();
    }
}
