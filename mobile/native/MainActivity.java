package com.menuli.chat;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {
    static volatile boolean visible;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CallAudioPlugin.class);
        registerPlugin(CallRingPlugin.class);
        super.onCreate(savedInstanceState);
        // Draw behind the status bar on every Android version. Android 15+ does this by itself;
        // older ones pushed the page below the bar as well, on top of the page's own spacing.
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        Brand.label(this);
        answered(getIntent());
    }
    @Override public void onResume() { super.onResume(); visible = true; }
    @Override public void onPause() { visible = false; super.onPause(); }
    @Override public void onStop() { super.onStop(); if (!CallAudioPlugin.busy) Brand.apply(this); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); answered(i); }

    private void answered(Intent i) {
        PluginHandle h = getBridge() == null ? null : getBridge().getPlugin("CallRing");
        if (h != null && h.getInstance() instanceof CallRingPlugin) ((CallRingPlugin) h.getInstance()).answered(i);
    }
}
