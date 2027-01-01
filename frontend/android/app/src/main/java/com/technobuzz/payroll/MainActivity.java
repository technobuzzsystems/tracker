package com.technobuzz.payroll;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Debug;
import android.os.PowerManager;
import android.provider.Settings;
import org.json.JSONObject;
import java.io.File;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final int REQ_PERMS = 4091;
    private static final int REQ_BG_LOC = 4092;
    private static final int REQ_NOTIFICATIONS = 4093;
    private TrackingReminders reminders;
    private boolean pendingStartAfterPerm = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        reminders = new TrackingReminders(this);
        super.onCreate(savedInstanceState);

        if (getWindow() != null && getWindow().getDecorView() != null) {
            getWindow().getDecorView().setBackgroundColor(Color.WHITE);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setBackgroundColor(Color.WHITE);

            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
            settings.setGeolocationEnabled(true);
        }
    }

    @Override
    protected void load() {
        // Capacitor starts the first navigation inside super.load(). The JS bridge must
        // be registered first so a cold start can arm reminders without a page reload.
        WebView webView = findViewById(com.getcapacitor.android.R.id.webview);
        webView.addJavascriptInterface(new TrackingBridge(), "AndroidLocationTracker");
        super.load();
    }

    @Override
    public void onResume() {
        super.onResume();
        reminders.appOpened();
        SharedPreferences prefs = getSharedPreferences(LiveLocationService.PREFS_NAME, MODE_PRIVATE);
        if (prefs.getBoolean("active", false) && hasLocationPermission()) {
            launchLocationServiceFromPrefs();
        }
    }

    @Override
    public void onDestroy() {
        if (isFinishing()) reminders.taskClosed();
        super.onDestroy();
    }

    private boolean hasLocationPermission() {
        boolean fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        return fine || coarse;
    }

    private void launchLocationServiceFromPrefs() {
        SharedPreferences prefs = getSharedPreferences(LiveLocationService.PREFS_NAME, MODE_PRIVATE);
        String token = prefs.getString("token", "");
        if (token == null || token.isEmpty()) return;
        Intent svc = new Intent(this, LiveLocationService.class);
        svc.setAction(LiveLocationService.ACTION_START);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(this, svc);
            } else {
                startService(svc);
            }
        } catch (Exception ignored) {}
    }

    private void requestBatteryOptimizationExemption() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                    Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    i.setData(Uri.parse("package:" + getPackageName()));
                    startActivity(i);
                }
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERMS || requestCode == REQ_NOTIFICATIONS) reminders.check();
        if (requestCode == REQ_PERMS && hasLocationPermission()) {
            if (pendingStartAfterPerm || getSharedPreferences(LiveLocationService.PREFS_NAME, MODE_PRIVATE).getBoolean("active", false)) {
                pendingStartAfterPerm = false;
                launchLocationServiceFromPrefs();
            }
            // Ask for "Allow all the time" (background location) cleanly on Android 10+
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_BACKGROUND_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                try {
                    ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION}, REQ_BG_LOC);
                } catch (Exception ignored) {}
            }
        }
    }

    public class TrackingBridge {
        @JavascriptInterface
        public boolean preciseRemindersEnabled() { return reminders.precise(); }

        @JavascriptInterface
        public void openReminderTimingSettings() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || reminders.precise()) return;
                Uri app = Uri.parse("package:" + getPackageName());
                Intent settings = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, app);
                if (settings.resolveActivity(getPackageManager()) != null) startActivity(settings);
                else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
            });
        }

        @JavascriptInterface
        public boolean remindersEnabled() { return reminders.enabled(); }

        @JavascriptInterface
        public void openReminderSettings() {
            runOnUiThread(() -> {
                boolean enabled = getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
                Intent settings = new Intent(enabled ? Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS
                    : Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                settings.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                if (enabled) settings.putExtra(Settings.EXTRA_CHANNEL_ID, TrackingReminders.CHANNEL);
                if (settings.resolveActivity(getPackageManager()) != null) startActivity(settings);
                else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            });
        }

        @JavascriptInterface
        public void configureShift(int seconds, int warn, int repeat) {
            if (seconds < 15 || seconds > 60 || warn < 1 || warn > 60 || repeat < 1 || repeat > 120) return;
            getSharedPreferences(LiveLocationService.PREFS_NAME, MODE_PRIVATE).edit()
                .putInt("pingSeconds", seconds).putInt("warnMinutes", warn).putInt("repeatMinutes", repeat).apply();
        }

        @JavascriptInterface
        public void confirmPing(String sessionId) {
            if (sessionId != null) reminders.confirmed(sessionId);
        }

        @JavascriptInterface
        public long lastConfirmedAt(String sessionId) {
            SharedPreferences prefs = getSharedPreferences(LiveLocationService.PREFS_NAME, MODE_PRIVATE);
            return sessionId != null && sessionId.equals(prefs.getString(TrackingReminders.SESSION, ""))
                ? prefs.getLong("lastPingOkAt", 0) : 0;
        }

        @JavascriptInterface
        public void startTracking(String token, String apiUrl, String deviceId, String deviceName) {
            startShift(token, apiUrl, deviceId, deviceName, "", 0);
        }

        @JavascriptInterface
        public void startShift(String token, String apiUrl, String deviceId, String deviceName,
                               String sessionId, long lastUpdate) {
            runOnUiThread(() -> {
                if (token == null || token.isEmpty() || sessionId == null) return;
                SharedPreferences prefs = getSharedPreferences(LiveLocationService.PREFS_NAME, MODE_PRIVATE);
                prefs.edit()
                    .putString("token", token)
                    .putString("apiUrl", (apiUrl != null && !apiUrl.isEmpty()) ? apiUrl : "https://tracker.technobuzzsystems.com/api/v1")
                    .putString("deviceId", deviceId != null ? deviceId : "")
                    .putString("deviceName", deviceName != null ? deviceName : "Android Mobile")
                    .apply();
                reminders.begin(sessionId, lastUpdate);

                if (hasLocationPermission()) {
                    launchLocationServiceFromPrefs();
                    if (Build.VERSION.SDK_INT >= 33 && !prefs.getBoolean("askedNotifications", false)
                            && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                            != PackageManager.PERMISSION_GRANTED) {
                        prefs.edit().putBoolean("askedNotifications", true).apply();
                        ActivityCompat.requestPermissions(MainActivity.this,
                            new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFICATIONS);
                    } else if (!prefs.getBoolean("askedBattery", false)) {
                        prefs.edit().putBoolean("askedBattery", true).apply();
                        requestBatteryOptimizationExemption();
                    }
                } else {
                    pendingStartAfterPerm = true;
                    if (Build.VERSION.SDK_INT >= 33) {
                        prefs.edit().putBoolean("askedNotifications", true).apply();
                        ActivityCompat.requestPermissions(MainActivity.this, new String[]{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION,
                            Manifest.permission.POST_NOTIFICATIONS
                        }, REQ_PERMS);
                    } else {
                        ActivityCompat.requestPermissions(MainActivity.this, new String[]{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        }, REQ_PERMS);
                    }
                }
            });
        }

        @JavascriptInterface
        public void stopTracking() {
            runOnUiThread(() -> {
                pendingStartAfterPerm = false;
                reminders.stop();
                Intent svc = new Intent(MainActivity.this, LiveLocationService.class);
                svc.setAction(LiveLocationService.ACTION_STOP);
                try {
                    startService(svc);
                } catch (Exception ignored) {
                    stopService(new Intent(MainActivity.this, LiveLocationService.class));
                }
            });
        }

        @JavascriptInterface
        public boolean isTracking() {
            return getSharedPreferences(LiveLocationService.PREFS_NAME, MODE_PRIVATE).getBoolean("active", false);
        }

        private boolean isDeviceRooted() {
            String[] paths = {
                "/system/app/Superuser.apk",
                "/sbin/su",
                "/system/bin/su",
                "/system/xbin/su",
                "/data/local/xbin/su",
                "/data/local/bin/su",
                "/system/sd/xbin/su",
                "/data/local/su"
            };
            for (String p : paths) {
                try {
                    if (new File(p).exists()) return true;
                } catch (Exception ignored) {}
            }
            String tags = Build.TAGS;
            return tags != null && tags.contains("test-keys");
        }

        private boolean isEmulator() {
            return (Build.FINGERPRINT != null && Build.FINGERPRINT.startsWith("generic"))
                || (Build.MODEL != null && (Build.MODEL.contains("Emulator") || Build.MODEL.contains("Android SDK built for x86")))
                || (Build.MANUFACTURER != null && Build.MANUFACTURER.contains("Genymotion"));
        }

        @JavascriptInterface
        public String getSecurityStatus() {
            JSONObject obj = new JSONObject();
            try {
                int devOpts = Settings.Global.getInt(getContentResolver(), Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0);
                int adbOn = Settings.Global.getInt(getContentResolver(), Settings.Global.ADB_ENABLED, 0);
                obj.put("devOptionsEnabled", devOpts == 1);
                obj.put("usbDebuggingEnabled", adbOn == 1);
                obj.put("debuggerAttached", Debug.isDebuggerConnected());
                obj.put("isRooted", isDeviceRooted());
                obj.put("isEmulator", isEmulator());
            } catch (Exception e) {
                try {
                    obj.put("devOptionsEnabled", false);
                    obj.put("usbDebuggingEnabled", false);
                    obj.put("debuggerAttached", false);
                    obj.put("isRooted", false);
                    obj.put("isEmulator", false);
                } catch (Exception ignored) {}
            }
            return obj.toString();
        }

        @JavascriptInterface
        public void openDeveloperSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    try {
                        Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(fallback);
                    } catch (Exception ignored) {}
                }
            });
        }
    }
}
