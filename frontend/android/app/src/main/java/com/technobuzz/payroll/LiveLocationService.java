package com.technobuzz.payroll;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;
import java.io.OutputStream;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class LiveLocationService extends Service implements LocationListener {
    private static final String TAG = "LiveLocationService";
    public static final String CHANNEL_ID = "sv_live_tracking_channel";
    public static final int NOTIF_ID = 7021;
    public static final String PREFS_NAME = "sv_tracking_prefs";

    public static final String ACTION_START = "com.siddhivinayak.groups.ACTION_START_TRACKING";
    public static final String ACTION_STOP = "com.siddhivinayak.groups.ACTION_STOP_TRACKING";

    private static final long PING_INTERVAL_MS = 25_000L; // Ping every 25s even when minimized / screen off

    private LocationManager locationManager;
    private PowerManager.WakeLock wakeLock;
    private HandlerThread workerThread;
    private Handler workerHandler;
    private ExecutorService executor;
    private volatile Location lastLocation;
    private volatile long lastPingSentAt = 0L;
    private volatile long lastConfirmedFixNanos = -1L;
    private long lastMockAlertAt = 0L;
    private volatile boolean isRunning = false;
    private boolean foregroundStarted = false;
    private TrackingReminders reminders;
    private final Runnable reminderTask = new Runnable() {
        @Override public void run() {
            if (!isRunning) return;
            // Recheck at most five minutes later in case a new outage started after recovery.
            long delay = reminders.check();
            if (isRunning) workerHandler.postDelayed(this, Math.min(delay, 300_000L));
        }
    };

    private boolean fresh(Location loc) {
        if (loc == null || !hasLocationPermission()) return false;
        long age = SystemClock.elapsedRealtimeNanos() - loc.getElapsedRealtimeNanos();
        return age >= 0 && age < 120_000_000_000L;
    }

    private final Runnable pingRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isRunning) return;
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            if (!prefs.getBoolean("active", false)) {
                stopTrackingAndSelf();
                return;
            }
            try {
                Location best = getBestAvailableLocation();
                if (fresh(best) && best.getElapsedRealtimeNanos() > lastConfirmedFixNanos) {
                    sendPingAsync(best);
                } else {
                    // Actively fetch fresh GPS / Network location when cached location is missing or stale
                    requestFreshLocationOnce();
                }
            } catch (Exception e) {
                Log.w(TAG, "Ping tick warning: " + e.getMessage());
            }
            if (isRunning && workerHandler != null) {
                workerHandler.postDelayed(this, PING_INTERVAL_MS);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        workerThread = new HandlerThread("SvLocationWorker");
        workerThread.start();
        workerHandler = new Handler(workerThread.getLooper());
        executor = Executors.newSingleThreadExecutor();
        reminders = new TrackingReminders(this);
        createNotificationChannel();
    }

    private boolean hasLocationPermission() {
        boolean hasFine = ActivityCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ActivityCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        return hasFine || hasCoarse;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(action)) {
            stopTrackingAndSelf();
            return START_NOT_STICKY;
        }

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (ACTION_START.equals(action) && intent != null) {
            String token = intent.getStringExtra("token");
            String apiUrl = intent.getStringExtra("apiUrl");
            String deviceId = intent.getStringExtra("deviceId");
            String deviceName = intent.getStringExtra("deviceName");
            if (token != null && !token.isEmpty()) {
                prefs.edit()
                    .putBoolean("active", true)
                    .putString("token", token)
                    .putString("apiUrl", (apiUrl != null && !apiUrl.isEmpty()) ? apiUrl : "https://tracker.technobuzzsystems.com/api/v1")
                    .putString("deviceId", deviceId != null ? deviceId : "")
                    .putString("deviceName", deviceName != null ? deviceName : "Android Mobile")
                    .apply();
            }
        }

        if (!prefs.getBoolean("active", false)) {
            stopSelf();
            return START_NOT_STICKY;
        }

        // CRITICAL Android 14/15 rule: Never start FGS type=location without runtime permission granted!
        if (!hasLocationPermission()) {
            Log.w(TAG, "Cannot start location foreground service until permission is granted");
            stopSelf();
            return START_NOT_STICKY;
        }

        if (!foregroundStarted) {
            startAsForeground();
            if (!foregroundStarted) return START_NOT_STICKY;
        }
        workerHandler.removeCallbacks(reminderTask);
        if (!isRunning) {
            isRunning = true;
            acquireWakeLock();
            startLocationUpdates();
            workerHandler.removeCallbacks(pingRunnable);
            workerHandler.postDelayed(pingRunnable, 2000L);
        }
        workerHandler.post(reminderTask);
        return START_STICKY;
    }

    private void startAsForeground() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, openIntent, piFlags);

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Siddhivinayak Field Tracker")
            .setContentText("Live GPS tracking is running in background")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(pendingIntent)
            .build();

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(NOTIF_ID, notif);
            }
            foregroundStarted = true;
        } catch (Exception e) {
            Log.e(TAG, "startForeground failed: " + e.getMessage());
            stopSelf();
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Live Route Tracking",
                NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Keeps live GPS tracking active while app is minimized or screen is off.");
            ch.setSound(null, null);
            ch.enableVibration(false);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SiddhivinayakTracker::LiveGPS");
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(18L * 60L * 60L * 1000L); // up to 18h flexible / night shift
            }
        } catch (Exception e) {
            Log.w(TAG, "WakeLock warning: " + e.getMessage());
        }
    }

    private void startLocationUpdates() {
        if (locationManager == null || !hasLocationPermission()) return;
        boolean hasFine = ActivityCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        try {
            if (hasFine && locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 20_000L, 0f, this, workerThread.getLooper());
            }
        } catch (Exception e) {
            Log.w(TAG, "GPS provider warning: " + e.getMessage());
        }
        try {
            if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 25_000L, 0f, this, workerThread.getLooper());
            }
        } catch (Exception e) {
            Log.w(TAG, "Network provider warning: " + e.getMessage());
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && locationManager.isProviderEnabled(LocationManager.FUSED_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.FUSED_PROVIDER, 20_000L, 0f, this, workerThread.getLooper());
            }
        } catch (Exception ignored) {}
    }

    private void requestFreshLocationOnce() {
        if (locationManager == null || !hasLocationPermission()) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                String provider = locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)
                    ? LocationManager.GPS_PROVIDER
                    : (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : null);
                if (provider != null) {
                    locationManager.getCurrentLocation(provider, null, executor, (loc) -> {
                        if (loc != null) {
                            lastLocation = loc;
                            sendPingAsync(loc);
                        }
                    });
                    return;
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "getCurrentLocation warning: " + e.getMessage());
        }
    }

    private Location getBestAvailableLocation() {
        Location best = lastLocation;
        if (locationManager == null || !hasLocationPermission()) return best;
        boolean hasFine = ActivityCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        try {
            Location gps = hasFine ? locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER) : null;
            Location net = locationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
            if (gps != null && (best == null || gps.getTime() > best.getTime())) best = gps;
            if (net != null && (best == null || net.getTime() > best.getTime())) best = net;
        } catch (Exception ignored) {}
        return best;
    }

    @SuppressWarnings("deprecation")
    private boolean isMockLocation(Location loc) {
        if (loc == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                return loc.isMock();
            }
            return loc.isFromMockProvider();
        } catch (Exception ignored) {
            return false;
        }
    }

    private void reportSecurityAlertAsync(String status, String reason, Location loc) {
        final SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        final String token = prefs.getString("token", "");
        final String apiUrl = prefs.getString("apiUrl", "https://tracker.technobuzzsystems.com/api/v1");
        final String deviceId = prefs.getString("deviceId", "");
        final String deviceName = prefs.getString("deviceName", "Android Mobile");
        if (token == null || token.isEmpty()) return;
        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(apiUrl + "/work-area-tracking/face-log");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(10_000);
                conn.setReadTimeout(10_000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Authorization", "Bearer " + token);
                JSONObject body = new JSONObject();
                body.put("attemptType", "security_alert");
                body.put("status", status);
                body.put("deviceId", deviceId);
                body.put("deviceName", deviceName);
                body.put("reason", reason);
                if (loc != null) {
                    body.put("latitude", loc.getLatitude());
                    body.put("longitude", loc.getLongitude());
                }
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }
                conn.getResponseCode();
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @Override
    public void onLocationChanged(Location location) {
        if (location == null) return;
        if (isMockLocation(location)) {
            long now = System.currentTimeMillis();
            if (now - lastMockAlertAt > 120_000L) {
                lastMockAlertAt = now;
                reportSecurityAlertAsync("mock_gps_blocked", "Fake / Mock GPS location detected and blocked in background.", location);
            }
            Log.w(TAG, "Blocked mock GPS location update");
            return;
        }
        lastLocation = location;
        long now = System.currentTimeMillis();
        if (now - lastPingSentAt >= 18_000L) {
            sendPingAsync(location);
        }
    }

    private synchronized void sendPingAsync(Location loc) {
        if (!isRunning || !fresh(loc) || System.currentTimeMillis() - lastPingSentAt < 18_000L) return;
        if (isMockLocation(loc)) {
            long now = System.currentTimeMillis();
            if (now - lastMockAlertAt > 120_000L) {
                lastMockAlertAt = now;
                reportSecurityAlertAsync("mock_gps_blocked", "Fake / Mock GPS ping rejected.", loc);
            }
            return;
        }
        final SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (!prefs.getBoolean("active", false)) return;
        if (loc.getElapsedRealtimeNanos() <= lastConfirmedFixNanos) return;
        // Avoid a second network request just after a foreground WebView update.
        long sinceConfirmed = System.currentTimeMillis() - prefs.getLong("lastPingOkAt", 0);
        if (sinceConfirmed >= 0 && sinceConfirmed < 15_000L) return;
        final String token = prefs.getString("token", "");
        final String apiUrl = prefs.getString("apiUrl", "https://tracker.technobuzzsystems.com/api/v1");
        final String deviceId = prefs.getString("deviceId", "");
        final String deviceName = prefs.getString("deviceName", "Android Mobile");
        if (token == null || token.isEmpty()) return;

        final String sessionId = prefs.getString(TrackingReminders.SESSION, "");
        lastPingSentAt = System.currentTimeMillis();
        executor.execute(() -> {
            if (!isRunning || !fresh(loc) || !sessionId.equals(prefs.getString(TrackingReminders.SESSION, ""))) return;
            HttpURLConnection conn = null;
            try {
                URL url = new URL(apiUrl + "/work-area-tracking/ping");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(12_000);
                conn.setReadTimeout(12_000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Authorization", "Bearer " + token);

                JSONObject body = new JSONObject();
                body.put("latitude", loc.getLatitude());
                body.put("longitude", loc.getLongitude());
                body.put("accuracy", loc.hasAccuracy() ? loc.getAccuracy() : 25);
                body.put("deviceId", deviceId);
                body.put("deviceName", deviceName);
                body.put("devicePlatform", "Android Background Service");

                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) return;
                StringBuilder response = new StringBuilder();
                try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) response.append(line);
                }
                JSONObject result = new JSONObject(response.toString());
                JSONObject data = result.optJSONObject("data");
                if (!result.optBoolean("success") || data == null || !isRunning) return;
                if (data.optBoolean("stopped") || !data.optBoolean("trackingActive", true)) {
                    new Handler(Looper.getMainLooper()).post(() -> {
                        if (isRunning && sessionId.equals(prefs.getString(TrackingReminders.SESSION, ""))) stopTrackingAndSelf();
                    });
                } else if (data.optBoolean("trackingActive") && data.has("session")
                        && (sessionId.isEmpty() || sessionId.equals(data.getJSONObject("session").optString("id")))) {
                    lastConfirmedFixNanos = loc.getElapsedRealtimeNanos();
                    reminders.confirmed(sessionId);
                }
            } catch (Exception e) {
                Log.w(TAG, "Background ping failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void stopTrackingAndSelf() {
        isRunning = false;
        foregroundStarted = false;
        reminders.stop();
        if (workerHandler != null) workerHandler.removeCallbacks(reminderTask);
        if (workerHandler != null) workerHandler.removeCallbacks(pingRunnable);
        if (locationManager != null) {
            try { locationManager.removeUpdates(this); } catch (Exception ignored) {}
        }
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {}
        stopForeground(true);
        stopSelf();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Keep tracking alive even if employee swipes app from Recents!
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (prefs.getBoolean("active", false) && hasLocationPermission()) {
            Intent restart = new Intent(getApplicationContext(), LiveLocationService.class);
            restart.setAction(ACTION_START);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    getApplicationContext().startForegroundService(restart);
                } else {
                    getApplicationContext().startService(restart);
                }
            } catch (Exception ignored) {}
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        if (workerHandler != null) workerHandler.removeCallbacks(reminderTask);
        foregroundStarted = false;
        if (workerHandler != null) workerHandler.removeCallbacks(pingRunnable);
        if (workerThread != null) {
            try { workerThread.quitSafely(); } catch (Exception ignored) {}
        }
        if (locationManager != null) {
            try { locationManager.removeUpdates(this); } catch (Exception ignored) {}
        }
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {}
        if (executor != null) executor.shutdownNow();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {}
    @Override
    public void onProviderEnabled(String provider) {}
    @Override
    public void onProviderDisabled(String provider) {}
}
