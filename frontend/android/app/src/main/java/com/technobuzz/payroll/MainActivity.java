package com.technobuzz.payroll;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final int REQ_PERMS = 4091;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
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

            webView.addJavascriptInterface(new TrackingBridge(), "AndroidLocationTracker");
        }
    }

    private void ensureRuntimeLocationPermissions() {
        boolean needFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED;
        boolean needNotif = Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED;
        if (needFine || needNotif) {
            if (Build.VERSION.SDK_INT >= 33) {
                ActivityCompat.requestPermissions(this, new String[]{
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                    Manifest.permission.POST_NOTIFICATIONS
                }, REQ_PERMS);
            } else {
                ActivityCompat.requestPermissions(this, new String[]{
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                }, REQ_PERMS);
            }
        }
    }

    public class TrackingBridge {
        @JavascriptInterface
        public void startTracking(String token, String apiUrl, String deviceId, String deviceName) {
            runOnUiThread(() -> {
                ensureRuntimeLocationPermissions();
                Intent svc = new Intent(MainActivity.this, LiveLocationService.class);
                svc.setAction(LiveLocationService.ACTION_START);
                svc.putExtra("token", token);
                svc.putExtra("apiUrl", apiUrl);
                svc.putExtra("deviceId", deviceId);
                svc.putExtra("deviceName", deviceName);
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        ContextCompat.startForegroundService(MainActivity.this, svc);
                    } else {
                        startService(svc);
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void stopTracking() {
            runOnUiThread(() -> {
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
            SharedPreferences prefs = getSharedPreferences(LiveLocationService.PREFS_NAME, MODE_PRIVATE);
            return prefs.getBoolean("active", false);
        }
    }
}
