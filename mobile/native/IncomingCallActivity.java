package com.menuli.chat;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The full-screen "someone is calling" page, shown over the lock screen. It shows a name and nothing from the chat. */
public class IncomingCallActivity extends Activity {
    private static IncomingCallActivity shown;
    private final Handler main = new Handler(Looper.getMainLooper());
    private String id, chat;

    static void over(String id) {
        final IncomingCallActivity a = shown;
        if (a != null) a.main.post(() -> { if (id.equals(a.id)) a.finishAndRemoveTask(); });
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BG); getWindow().setNavigationBarColor(BG);
        shown = this;
        show(getIntent());
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); show(i); }
    @Override protected void onDestroy() { if (shown == this) shown = null; main.removeCallbacksAndMessages(null); super.onDestroy(); }

    private static final int BG = 0xFF0C0D12;
    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void show(Intent i) {
        id = i.getStringExtra(CallRing.ID); chat = i.getStringExtra(CallRing.CHAT);
        if (id == null || !id.equals(CallRing.current(this))) { finishAndRemoveTask(); return; } // over before this page opened
        String name = i.getStringExtra(CallRing.NAME); boolean video = i.getBooleanExtra(CallRing.VIDEO, false);
        LinearLayout page = new LinearLayout(this); page.setOrientation(LinearLayout.VERTICAL); page.setGravity(Gravity.CENTER_HORIZONTAL); page.setBackgroundColor(BG); page.setPadding(dp(24), dp(110), dp(24), dp(72));
        TextView pic = text(name.substring(0, name.offsetByCodePoints(0, 1)).toUpperCase(), 44, Color.WHITE); pic.setGravity(Gravity.CENTER); pic.setBackground(circle(0xFF4F7CFF));
        page.addView(pic, new LinearLayout.LayoutParams(dp(116), dp(116)));
        TextView who = text(name, 30, Color.WHITE); who.setTypeface(Typeface.DEFAULT_BOLD); who.setPadding(0, dp(24), 0, dp(6)); who.setMaxLines(2); page.addView(who);
        page.addView(text(video ? "Incoming video call" : "Incoming voice call", 16, 0xFFA5A9B8));
        page.addView(new View(this), new LinearLayout.LayoutParams(1, 0, 1));
        LinearLayout row = new LinearLayout(this);
        row.addView(button("Decline", 0xFFEF4756, 135, v -> { sendBroadcast(CallRing.extras(new Intent(this, DeclineReceiver.class).setAction(CallRing.DECLINE), id, chat, name, video)); finishAndRemoveTask(); }), new LinearLayout.LayoutParams(0, -2, 1));
        row.addView(button("Answer", 0xFF2FBF71, 0, v -> answer()), new LinearLayout.LayoutParams(0, -2, 1));
        page.addView(row, new LinearLayout.LayoutParams(-1, -2));
        setContentView(page);
        main.removeCallbacksAndMessages(null);
        main.postDelayed(() -> CallRing.stop(this, id), CallRing.RING_MS);
    }
    private TextView text(String s, float size, int color) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(color); t.setGravity(Gravity.CENTER); return t; }
    private GradientDrawable circle(int color) { GradientDrawable g = new GradientDrawable(); g.setShape(GradientDrawable.OVAL); g.setColor(color); return g; }
    private View button(String label, int color, float turn, View.OnClickListener tap) {
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setGravity(Gravity.CENTER_HORIZONTAL);
        ImageView b = new ImageView(this); b.setImageResource(android.R.drawable.stat_sys_phone_call); b.setRotation(turn); b.setScaleType(ImageView.ScaleType.FIT_CENTER); b.setPadding(dp(20), dp(20), dp(20), dp(20)); b.setBackground(circle(color)); b.setContentDescription(label); b.setOnClickListener(tap);
        col.addView(b, new LinearLayout.LayoutParams(dp(74), dp(74)));
        TextView t = text(label, 14, 0xFFD5D8E2); t.setPadding(0, dp(10), 0, 0); t.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO); col.addView(t);
        return col;
    }

    // A phone with a PIN asks for it first: the chats are behind it.
    private void answer() {
        KeyguardManager k = getSystemService(KeyguardManager.class);
        if (Build.VERSION.SDK_INT < 26 || !k.isKeyguardLocked()) { go(); return; }
        k.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() { @Override public void onDismissSucceeded() { go(); } });
    }
    private void go() { startActivity(CallRing.answerIntent(this, id, chat)); finishAndRemoveTask(); }
}
