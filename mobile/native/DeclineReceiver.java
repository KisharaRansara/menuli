package com.menuli.chat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** "Decline" on the ringing notification or the lock screen. */
public class DeclineReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        final String id = i.getStringExtra(CallRing.ID), chat = i.getStringExtra(CallRing.CHAT);
        CallRing.stop(c, id);
        final PendingResult wait = goAsync();
        new Thread(() -> { try { CallRing.decline(c.getApplicationContext(), id, chat); } finally { if (wait != null) wait.finish(); } }).start();
    }
}
