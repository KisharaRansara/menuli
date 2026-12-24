package com.menuli.chat;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/** Pushes from worker/menuli-push.js. Messages that arrive while the app is closed are shown by Android itself. */
public class PushService extends MessagingService {
    @Override
    public void onMessageReceived(@NonNull RemoteMessage m) {
        Map<String, String> d = m.getData();
        if ("call".equals(d.get("kind"))) {
            // with the app on screen, its own call screen rings
            if (!MainActivity.visible) CallRing.ring(this, d.get("id"), d.get("chat"), d.get("title"), "1".equals(d.get("video")));
        } else if ("callend".equals(d.get("kind"))) CallRing.stop(this, d.get("id"));
        else if (!MainActivity.visible) super.onMessageReceived(m);
    }
}
