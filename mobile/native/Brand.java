package com.menuli.chat;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;

/**
 * The name and icon on the home screen. There are two launcher entries for the same app and only one is on:
 * "Nook" for everyone, "Menuli" once one of the first two people has signed in on this phone.
 */
final class Brand {
    static final String NOOK = "com.menuli.chat.Nook", MENULI = "com.menuli.chat.AsMenuli";
    private Brand() {}

    static boolean menuli(Context c) { return c.getSharedPreferences("menuli_brand", Context.MODE_PRIVATE).getBoolean("menuli", false); }
    static void set(Context c, boolean menuli) { c.getSharedPreferences("menuli_brand", Context.MODE_PRIVATE).edit().putBoolean("menuli", menuli).apply(); }

    /** The name in the list of open apps. */
    @SuppressWarnings("deprecation")
    static void label(Activity a) { a.setTaskDescription(new ActivityManager.TaskDescription(menuli(a) ? "Menuli" : a.getString(R.string.app_name))); }

    /** Changes the home screen. Only call it with the app off screen: some home screens close an app whose entry changes. */
    static void apply(Context c) {
        PackageManager pm = c.getPackageManager(); boolean m = menuli(c);
        ComponentName on = new ComponentName(c, m ? MENULI : NOOK), off = new ComponentName(c, m ? NOOK : MENULI);
        int is = pm.getComponentEnabledSetting(on);
        if (is == PackageManager.COMPONENT_ENABLED_STATE_ENABLED || (!m && is == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT)) return; // already right
        // the new entry first, so there is never a moment without one
        pm.setComponentEnabledSetting(on, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        pm.setComponentEnabledSetting(off, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
    }
}
