package com.menuli.chat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.json.JSONArray;
import org.json.JSONObject;

/** An incoming call while Menuli isn't on screen: rings like a phone until it's answered, declined or over. */
final class CallRing {
    static final int NOTE = 7102;
    static final long RING_MS = 45_000;
    static final String CHANNEL = "ring", ID = "menuli.call", CHAT = "menuli.chat", NAME = "menuli.name", VIDEO = "menuli.video";
    static final String ANSWER = "com.menuli.chat.ANSWER", DECLINE = "com.menuli.chat.DECLINE";
    static String fsHost = "https://firestore.googleapis.com", tokenHost = "https://securetoken.googleapis.com";

    private CallRing() {}

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("menuli_ring", Context.MODE_PRIVATE); }
    private static NotificationManager notes(Context c) { return c.getSystemService(NotificationManager.class); }
    static String current(Context c) { return prefs(c).getString("now", ""); }

    static synchronized void ring(Context c, String id, String chat, String name, boolean video) {
        if (id == null || id.isEmpty() || id.equals(current(c)) || id.equals(prefs(c).getString("over", ""))) return; // already ringing, or "it's over" got here first
        prefs(c).edit().putString("now", id).apply();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Incoming calls", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[] { 0, 900, 900 });
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            notes(c).createNotificationChannel(ch);
        }
        String who = name == null || name.isEmpty() ? c.getString(R.string.app_name) : name;
        PendingIntent open = PendingIntent.getActivity(c, 1, extras(new Intent(c, IncomingCallActivity.class), id, chat, who, video).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent yes = PendingIntent.getActivity(c, 2, answerIntent(c, id, chat), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent no = PendingIntent.getBroadcast(c, 3, extras(new Intent(c, DeclineReceiver.class).setAction(DECLINE), id, chat, who, video), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String what = video ? "Incoming video call" : "Incoming voice call";
        Notification n = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_menuli).setColor(0xFF4F7CFF)
            .setContentTitle(who).setContentText(what)
            .setCategory(NotificationCompat.CATEGORY_CALL).setPriority(NotificationCompat.PRIORITY_MAX).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true).setAutoCancel(false).setTimeoutAfter(RING_MS)
            .setContentIntent(open).setFullScreenIntent(open, true)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(new Person.Builder().setName(who).setImportant(true).build(), no, yes).setIsVideo(video))
            .build();
        n.flags |= Notification.FLAG_INSISTENT; // keep ringing, not just once
        try { notes(c).notify(NOTE, n); } catch (RuntimeException e) { android.util.Log.w("CallRing", "couldn't ring", e); }
    }

    static Intent extras(Intent i, String id, String chat, String name, boolean video) {
        return i.putExtra(ID, id).putExtra(CHAT, chat).putExtra(NAME, name).putExtra(VIDEO, video);
    }
    static Intent answerIntent(Context c, String id, String chat) {
        return new Intent(c, MainActivity.class).setAction(ANSWER).putExtra(ID, id).putExtra(CHAT, chat).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    /** Stop ringing for this call. It never rings again, even if its push arrives late. */
    static synchronized void stop(Context c, String id) {
        if (id == null || id.isEmpty()) return;
        boolean mine = id.equals(current(c));
        SharedPreferences.Editor e = prefs(c).edit().putString("over", id);
        if (mine) e.remove("now");
        e.apply();
        if (mine) notes(c).cancel(NOTE);
        IncomingCallActivity.over(id);
    }

    // ── declining without opening the app ──
    // The app leaves its sign-in here (the same one the web view keeps in this app's private storage; not backed up).
    private static File login(Context c) { return new File(c.getNoBackupFilesDir(), "ring-login.json"); }
    static void save(Context c, String json) throws java.io.IOException { Files.write(login(c).toPath(), json.getBytes(StandardCharsets.UTF_8)); }
    static void forget(Context c) { login(c).delete(); }

    /** Tells the caller "declined". Slow (network): never on the main thread. */
    static boolean decline(Context c, String id, String chat) {
        try {
            JSONObject in = new JSONObject(new String(Files.readAllBytes(login(c).toPath()), StandardCharsets.UTF_8));
            String tok = new JSONObject(http("POST", tokenHost + "/v1/token?key=" + enc(in.getString("key")), null, "application/x-www-form-urlencoded", "grant_type=refresh_token&refresh_token=" + enc(in.getString("rt")))).getString("id_token");
            String docs = "projects/" + in.getString("project") + "/databases/(default)/documents", doc = docs + "/" + (chat == null || !chat.matches("[a-z0-9]{12}") ? "" : "chats/" + chat + "/") + "meta/state";
            JSONObject call = new JSONObject(http("GET", fsHost + "/v1/" + doc + "?mask.fieldPaths=call.id&mask.fieldPaths=call.status", tok, null, null)).getJSONObject("fields").getJSONObject("call").getJSONObject("mapValue").getJSONObject("fields");
            if (!id.equals(call.getJSONObject("id").getString("stringValue")) || !"ringing".equals(call.getJSONObject("status").getString("stringValue"))) return false; // already over
            JSONObject end = new JSONObject().put("status", new JSONObject().put("stringValue", "declined")).put("dur", new JSONObject().put("integerValue", "0")).put("endedAt", new JSONObject().put("integerValue", String.valueOf(System.currentTimeMillis())));
            JSONObject write = new JSONObject()
                .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("call.status").put("call.dur").put("call.endedAt")))
                .put("update", new JSONObject().put("name", doc).put("fields", new JSONObject().put("call", new JSONObject().put("mapValue", new JSONObject().put("fields", end)))));
            http("POST", fsHost + "/v1/" + docs + ":commit", tok, "application/json", new JSONObject().put("writes", new JSONArray().put(write)).toString());
            return true;
        } catch (Exception e) { android.util.Log.w("CallRing", "decline didn't reach them: " + e.getClass().getSimpleName()); return false; }
    }
    private static String enc(String s) throws java.io.UnsupportedEncodingException { return URLEncoder.encode(s, "UTF-8"); }
    private static String http(String method, String url, String token, String type, String body) throws java.io.IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(4000); h.setReadTimeout(4000);
        h.setRequestMethod(method);
        if (token != null) h.setRequestProperty("Authorization", "Bearer " + token);
        if (body != null) { h.setRequestProperty("Content-Type", type); h.setDoOutput(true); h.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8)); }
        int code = h.getResponseCode();
        try (InputStream in = code < 400 ? h.getInputStream() : h.getErrorStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[4096]; int n;
            while (in != null && (n = in.read(b)) > 0) out.write(b, 0, n);
            if (code >= 400) throw new java.io.IOException("http " + code);
            return out.toString("UTF-8");
        } finally { h.disconnect(); }
    }
}
