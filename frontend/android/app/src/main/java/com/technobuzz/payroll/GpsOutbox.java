package com.technobuzz.payroll;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.location.Location;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Locale;
import java.util.TimeZone;
import java.util.Date;

// App-private queue. Called only from the tracking service's single network worker.
final class GpsOutbox extends SQLiteOpenHelper {
    GpsOutbox(Context context) { super(context, "field-gps.db", null, 1); }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE fixes(id INTEGER PRIMARY KEY, device TEXT, payload TEXT, attempt INTEGER DEFAULT 0)");
    }
    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {}

    boolean save(String session, String device, Location fix) {
        try {
            SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
            fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
            JSONObject p = new JSONObject().put("latitude", fix.getLatitude()).put("longitude", fix.getLongitude())
                .put("recordedAt", fmt.format(new Date(fix.getTime()))).put("deviceId", device).put("sessionId", session);
            if (fix.hasAccuracy()) p.put("accuracy", fix.getAccuracy());
            ContentValues row = new ContentValues();
            row.put("device", device);
            row.put("payload", p.toString());
            getWritableDatabase().insertOrThrow("fixes", null, row);
            return true;
        } catch (Exception e) { Log.w("GpsOutbox", "Unable to save GPS fix", e); return false; }
    }

    void flush(SharedPreferences prefs) {
        HttpURLConnection conn = null;
        try {
            String token = prefs.getString("token", "");
            String device = prefs.getString("deviceId", "");
            if (token.isEmpty() || device.isEmpty()) return;
            SQLiteDatabase db = getWritableDatabase();
            JSONArray batch = new JSONArray();
            long[] ids = new long[200];
            try (Cursor cursor = db.rawQuery("SELECT id,payload FROM fixes WHERE device=? AND attempt<? ORDER BY id LIMIT 200",
                    new String[]{device, Long.toString(System.currentTimeMillis() - 300000)})) {
                while (cursor.moveToNext()) {
                    ids[batch.length()] = cursor.getLong(0);
                    batch.put(new JSONObject(cursor.getString(1)));
                }
            }
            if (batch.length() == 0) return;
            conn = (HttpURLConnection) new URL(prefs.getString("apiUrl","") + "/work-area-tracking/pings/batch").openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type","application/json");
            conn.setRequestProperty("Authorization","Bearer " + token);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(new JSONObject().put("pings", batch).toString().getBytes(StandardCharsets.UTF_8));
            }
            StringBuilder response = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null) response.append(line);
            }
            JSONArray results = new JSONObject(response.toString()).getJSONObject("data").getJSONArray("results");
            db.beginTransaction();
            try {
                for (int i=0; i<results.length(); i++) {
                    JSONObject result = results.getJSONObject(i);
                    int index = result.getInt("index");
                    if (index<0 || index>=batch.length() || !batch.getJSONObject(index).getString("recordedAt").equals(result.optString("recordedAt"))) continue;
                    if (result.optBoolean("ok")) db.delete("fixes","id=?",new String[]{String.valueOf(ids[index])});
                    else db.execSQL("UPDATE fixes SET attempt=? WHERE id=?",new Object[]{System.currentTimeMillis(),ids[index]});
                }
                db.setTransactionSuccessful();
            } finally { db.endTransaction(); }
        } catch (Exception e) { Log.w("GpsOutbox","GPS upload deferred",e); }
        finally { if (conn != null) conn.disconnect(); }
    }
}
