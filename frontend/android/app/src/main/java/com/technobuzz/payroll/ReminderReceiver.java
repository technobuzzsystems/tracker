package com.technobuzz.payroll;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** No network, GPS service or open WebView is needed to deliver the alert. */
public final class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        new TrackingReminders(context).check();
    }
}
