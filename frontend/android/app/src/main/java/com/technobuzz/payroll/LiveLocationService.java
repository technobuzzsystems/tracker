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
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;
import java.io.OutputStream;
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

    private static final long PING_INTERVAL_MS = 30_000L; // Send GPS ping every 30s in background

    private LocationManager locationManager;
    private PowerManager.WakeLock wakeLock;
    private Handler handler;
    private ExecutorService executor;
    private Location lastLocation;
    private long lastPingSentAt = 0L;
    private boolean isRunning = false;

    private final Runnable pingRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isRunning) return;
            try {
                Location best = getBestAvailableLocation();
                if (best != null) {
                    sendPingAsync(best);
                }
            } catch (Exception e) {
                Log.w(TAG, "Ping tick warning: " + e.getMessage());
            }
            if (isRunning && handler != null) {
                handler.postDelayed(this, PING_INTERVAL_MS);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        handler = new Handler(Looper.getMainLooper());
        executor = Executors.newSingleThreadExecutor();
        createNotificationChannel();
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
                    .putString("apiUrl", apiUrl != null ? apiUrl : "https://tracker.technobuzzsystems.com/api/v1")
                    .putString("deviceId", deviceId != null ? deviceId : "")
                    .putString("deviceName", deviceName != null ? deviceName : "Android Mobile")
                    .apply();
            }
        }

        if (!prefs.getBoolean("active", false)) {
            stopSelf();
            return START_NOT_STICKY;
        }

        startAsForeground();
        if (!isRunning) {
            isRunning = true;
            acquireWakeLock();
            startLocationUpdates();
            handler.removeCallbacks(pingRunnable);
            handler.postDelayed(pingRunnable, 3000L);
        }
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
            .setContentText("Live GPS route tracking is active")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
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
        } catch (Exception e) {
            Log.w(TAG, "startForeground fallback: " + e.getMessage());
            try {
                startForeground(NOTIF_ID, notif);
            } catch (Exception ignored) {}
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Live Route Tracking",
                NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Keeps live GPS tracking active during duty hours.");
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
                wakeLock.acquire(18L * 60L * 60L * 1000L); // up to 18h shift (night-shift safe)
            }
        } catch (Exception e) {
            Log.w(TAG, "WakeLock warning: " + e.getMessage());
        }
    }

    private void startLocationUpdates() {
        if (locationManager == null) return;
        boolean hasFine = ActivityCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ActivityCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!hasFine && !hasCoarse) {
            Log.w(TAG, "Location permission not granted yet");
            return;
        }
        try {
            if (hasFine && locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 15_000L, 10f, this, Looper.getMainLooper());
            }
        } catch (Exception e) {
            Log.w(TAG, "GPS provider warning: " + e.getMessage());
        }
        try {
            if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 20_000L, 15f, this, Looper.getMainLooper());
            }
        } catch (Exception e) {
            Log.w(TAG, "Network provider warning: " + e.getMessage());
        }
    }

    private Location getBestAvailableLocation() {
        if (lastLocation != null) return lastLocation;
        if (locationManager == null) return null;
        boolean hasFine = ActivityCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ActivityCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!hasFine && !hasCoarse) return null;
        try {
            Location gps = hasFine ? locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER) : null;
            Location net = locationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
            if (gps != null && net != null) {
                return gps.getTime() >= net.getTime() ? gps : net;
            }
            return gps != null ? gps : net;
        } catch (Exception ignored) {
            return null;
        }
    }

    @Override
    public void onLocationChanged(Location location) {
        if (location == null) return;
        lastLocation = location;
        long now = System.currentTimeMillis();
        if (now - lastPingSentAt >= 20_000L) {
            sendPingAsync(location);
        }
    }

    private void sendPingAsync(Location loc) {
        final SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (!prefs.getBoolean("active", false)) return;
        final String token = prefs.getString("token", "");
        final String apiUrl = prefs.getString("apiUrl", "https://tracker.technobuzzsystems.com/api/v1");
        final String deviceId = prefs.getString("deviceId", "");
        final String deviceName = prefs.getString("deviceName", "Android Mobile");
        if (token == null || token.isEmpty()) return;

        lastPingSentAt = System.currentTimeMillis();
        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(apiUrl + "/work-area-tracking/ping");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(10_000);
                conn.setReadTimeout(10_000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Authorization", "Bearer " + token);

                JSONObject body = new JSONObject();
                body.put("latitude", loc.getLatitude());
                body.put("longitude", loc.getLongitude());
                body.put("accuracy", loc.hasAccuracy() ? loc.getAccuracy() : 25);
                body.put("deviceId", deviceId);
                body.put("deviceName", deviceName);
                body.put("devicePlatform", "Android Native Foreground");

                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }
                int code = conn.getResponseCode();
                Log.d(TAG, "Background ping HTTP " + code);
            } catch (Exception e) {
                Log.w(TAG, "Background ping failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void stopTrackingAndSelf() {
        isRunning = false;
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean("active", false).apply();
        if (handler != null) handler.removeCallbacks(pingRunnable);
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
    public void onDestroy() {
        isRunning = false;
        if (handler != null) handler.removeCallbacks(pingRunnable);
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
