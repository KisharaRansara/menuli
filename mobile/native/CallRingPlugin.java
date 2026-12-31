package com.menuli.chat;

import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The app's side of CallRing. Sends "answer" { id, chat } when a ringing call was answered outside the app. */
@CapacitorPlugin(name = "CallRing")
public class CallRingPlugin extends Plugin {
    void answered(Intent i) {
        String id = i == null ? null : i.getStringExtra(CallRing.ID);
        // MainActivity can be opened by any app: only the call that is ringing right now counts
        if (id == null || !CallRing.ANSWER.equals(i.getAction()) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0 || !id.equals(CallRing.current(getContext()))) return;
        JSObject o = new JSObject(); o.put("id", id); o.put("chat", i.getStringExtra(CallRing.CHAT));
        CallRing.stop(getContext(), id);
        notifyListeners("answer", o, true); // kept until the page has loaded
    }

    @PluginMethod
    public void ring(PluginCall call) {
        if (!MainActivity.visible) CallRing.ring(getContext(), call.getString("id"), call.getString("chat", ""), call.getString("name", ""), Boolean.TRUE.equals(call.getBoolean("video", false)));
        call.resolve();
    }
    @PluginMethod public void stop(PluginCall call) { CallRing.stop(getContext(), call.getString("id")); call.resolve(); }

    @PluginMethod
    public void save(PluginCall call) {
        try { JSObject o = new JSObject(); for (String k : new String[] { "rt", "key", "project" }) o.put(k, call.getString(k)); CallRing.save(getContext(), o.toString()); call.resolve(); }
        catch (java.io.IOException e) { call.reject("couldn't save"); }
    }
    @PluginMethod public void forget(PluginCall call) { CallRing.forget(getContext()); call.resolve(); }

    /** The chat was opened: take its message notification away. */
    @PluginMethod
    public void seen(PluginCall call) { getContext().getSystemService(NotificationManager.class).cancel("menuli-" + call.getString("chat", "main"), 0); call.resolve(); }

    /** Which name this phone's home screen shows; it changes when the app is left. */
    @PluginMethod
    public void brand(PluginCall call) {
        Brand.set(getContext(), Boolean.TRUE.equals(call.getBoolean("menuli", false)));
        android.app.Activity a = getActivity(); if (a != null) a.runOnUiThread(() -> Brand.label(a));
        call.resolve();
    }

    /** Puts a photo or video in the phone's gallery, in an album of its own. data (base64) or a https address. */
    @PluginMethod
    public void saveMedia(PluginCall call) {
        String mime = call.getString("mime", "image/jpeg"), name = call.getString("name", "photo.jpg"), data = call.getString("data"), url = call.getString("url"), album = "Menuli".equals(call.getString("album")) ? "/Menuli" : "/Nook";
        if (Build.VERSION.SDK_INT < 29) { call.reject("needs Android 10"); return; }
        new Thread(() -> {
            android.content.ContentResolver r = getContext().getContentResolver(); Uri item = null;
            try {
                boolean video = mime.startsWith("video/");
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name); v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, (video ? "Movies" : "Pictures") + album); v.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1);
                item = r.insert(video ? android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI : android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (item == null) throw new java.io.IOException("no gallery");
                try (java.io.OutputStream out = r.openOutputStream(item)) {
                    if (data != null) out.write(android.util.Base64.decode(data, android.util.Base64.DEFAULT));
                    else {
                        if (url == null || !url.startsWith("https://res.cloudinary.com/")) throw new java.io.IOException("bad address");
                        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection(); c.setConnectTimeout(15000); c.setReadTimeout(30000);
                        try (java.io.InputStream in = c.getInputStream()) { byte[] b = new byte[65536]; for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n); }
                    }
                }
                v.clear(); v.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0); r.update(item, v, null, null);
                call.resolve();
            } catch (Exception e) {
                if (item != null) try { r.delete(item, null, null); } catch (RuntimeException ignored) {}
                call.reject("couldn't save");
            }
        }).start();
    }

    /** Android 14+ can withhold the full-screen page; a call then still rings, as a banner. */
    @PluginMethod
    public void fullScreen(PluginCall call) {
        JSObject o = new JSObject(); o.put("ok", Build.VERSION.SDK_INT < 34 || getContext().getSystemService(NotificationManager.class).canUseFullScreenIntent()); call.resolve(o);
    }
    @PluginMethod
    public void askFullScreen(PluginCall call) {
        try { if (Build.VERSION.SDK_INT >= 34) getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName()))); call.resolve(); }
        catch (RuntimeException e) { call.reject("no such setting"); }
    }
}
