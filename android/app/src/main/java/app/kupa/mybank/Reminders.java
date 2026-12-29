package app.kupa.mybank;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Holds the coming reminders, which the page works out, and shows each one at its time even when the app is closed. */
public class Reminders extends BroadcastReceiver {
    private static final String CHANNEL = "reminders";

    private static SharedPreferences box(Context c) { return c.getSharedPreferences("reminders", Context.MODE_PRIVATE); }

    /** list: [{at: milliseconds, key, text}] */
    static void set(Context c, String list) { box(c).edit().putString("list", list).apply(); next(c); }

    static void show(Context c, String key, String text) {
        NotificationManager n = c.getSystemService(NotificationManager.class);
        n.createNotificationChannel(new NotificationChannel(CHANNEL, "תזכורות", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        n.notify(key, 1, new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_bell).setColor(0xFFB9832F).setContentTitle("My Bank").setContentText(text).setContentIntent(open).setAutoCancel(true).build());
    }

    private static JSONArray list(Context c) {
        try { return new JSONArray(box(c).getString("list", "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    /** One alarm, for the nearest reminder */
    private static void next(Context c) {
        JSONArray l = list(c);
        long first = Long.MAX_VALUE;
        for (int i = 0; i < l.length(); i++) first = Math.min(first, l.optJSONObject(i).optLong("at", Long.MAX_VALUE));
        AlarmManager a = c.getSystemService(AlarmManager.class);
        PendingIntent p = PendingIntent.getBroadcast(c, 2, new Intent(c, Reminders.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        a.cancel(p);
        if (first != Long.MAX_VALUE) a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, first, p);
    }

    @Override
    public void onReceive(Context c, Intent why) {
        JSONArray later = new JSONArray(), l = list(c);
        long now = System.currentTimeMillis();
        for (int i = 0; i < l.length(); i++) {
            JSONObject r = l.optJSONObject(i);
            long at = r.optLong("at");
            if (at > now) later.put(r);
            else if (now - at < 20 * 3600000L) show(c, r.optString("key"), r.optString("text")); // the phone was off: still useful the same day
        }
        set(c, later.toString());
    }
}
