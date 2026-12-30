package com.technobuzz.payroll;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;

/** Local reminders must work even when the phone cannot reach the API. */
final class TrackingReminders {
    static final String CHANNEL = "sv_offline_reminders";
    static final String SESSION = "trackingSessionId";
    private static final int ID = 7022;
    private static final long FIRST = 5 * 60_000L;
    private static final long REPEAT = 15 * 60_000L;
    private static final long[] BUZZ = {0, 500, 200, 500};

    private final NotificationManager manager;
    private final SharedPreferences prefs;
    private final Context context;

    TrackingReminders(Context ctx) {
        context = ctx.getApplicationContext();
        prefs = context.getSharedPreferences(LiveLocationService.PREFS_NAME, Context.MODE_PRIVATE);
        manager = context.getSystemService(NotificationManager.class);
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
            && channel.getSound() != null;
    }

    // Both the WebView and the foreground service can receive a successful ping.
    void begin(String sessionId, long lastUpdate) {
        synchronized (TrackingReminders.class) {
            if (prefs.getBoolean("active", false) && sessionId.equals(prefs.getString(SESSION, null))
                    && prefs.contains("lastPingOkAt")) return;
            long now = System.currentTimeMillis();
            prefs.edit().putString(SESSION, sessionId).remove("lastReminder")
                .putLong("lastPingOkAt", lastUpdate > 0 ? Math.min(now, lastUpdate) : now).apply();
            manager.cancel(ID);
        }
    }

    void confirmed(String sessionId) {
        synchronized (TrackingReminders.class) {
            if (!prefs.getBoolean("active", false) || !sessionId.equals(prefs.getString(SESSION, ""))) return;
            if (prefs.contains("lastReminder")) manager.cancel(ID);
            prefs.edit().putLong("lastPingOkAt", System.currentTimeMillis()).remove("lastReminder").apply();
        }
    }

    void stop() {
        synchronized (TrackingReminders.class) {
            prefs.edit().putBoolean("active", false).remove(SESSION).remove("lastPingOkAt")
                .remove("lastReminder").apply();
            manager.cancel(ID);
        }
    }

    long check() {
        synchronized (TrackingReminders.class) {
            if (!prefs.getBoolean("active", false)) return FIRST;
            long now = System.currentTimeMillis();
            long last = prefs.getLong("lastPingOkAt", 0);
            if (last <= 0 || last > now) {
                prefs.edit().putLong("lastPingOkAt", now).remove("lastReminder").apply();
                return FIRST;
            }
            long previous = prefs.getLong("lastReminder", 0);
            long due = previous >= last && previous <= now ? previous + REPEAT : last + FIRST;
            if (due > now) return due - now;
            if (!manager.areNotificationsEnabled()) return 60_000L;
            Intent open = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            String message = "GPS आणि इंटरनेट सुरू करा • Turn on GPS and internet. Tap to reconnect.";
            try {
                manager.notify(ID, new NotificationCompat.Builder(context, CHANNEL)
                    .setSmallIcon(R.drawable.ic_location_off)
                    .setContentTitle("लोकेशन बंद • Tracking offline")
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
            return REPEAT;
        }
    }
}
