package com.menuli.chat;

import android.content.Context;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Where a call's sound comes out. The web view always picks the loudspeaker; a voice
 * call should start on the earpiece (or a connected headset), with the loudspeaker as a
 * button. On the earpiece the screen also goes dark against your face, so a cheek
 * can't press anything.
 */
@CapacitorPlugin(name = "CallAudio")
public class CallAudioPlugin extends Plugin {
    static volatile boolean busy; // a call is on
    private static final int CHECK_MS = 1500;
    private final Handler main = new Handler(Looper.getMainLooper());
    private AudioManager audio;
    private PowerManager.WakeLock near;
    private boolean active, speaker, usual, headset, sco; // usual: what the call goes back to when a headset is unplugged
    private String route = "";

    private final AudioDeviceCallback devices = new AudioDeviceCallback() {
        @Override public void onAudioDevicesAdded(AudioDeviceInfo[] d) { changed(); }
        @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d) { changed(); }
    };
    // the web view sets its own output while a call starts, so keep checking that ours still holds
    private final Runnable check = new Runnable() {
        @Override public void run() { if (!active) return; apply(); main.postDelayed(this, CHECK_MS); }
    };

    @Override
    public void load() {
        audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        if (pm.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) {
            near = pm.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "menuli:call");
            near.setReferenceCounted(false);
        }
    }

    /** A call has begun. speaker: start on the loudspeaker (video calls). */
    @PluginMethod
    public void start(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("speaker", false));
        main.post(() -> {
            if (!active) {
                active = busy = true; route = ""; headset = hasHeadset(); usual = on; speaker = on && !headset;
                getActivity().setVolumeControlStream(AudioManager.STREAM_VOICE_CALL);
                audio.registerAudioDeviceCallback(devices, main);
                main.postDelayed(check, 300);
            }
            apply();
            call.resolve(state());
        });
    }

    /** on: loudspeaker or not. usual: also make it this call's normal output (it became a video call). */
    @PluginMethod
    public void setSpeaker(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false)), auto = Boolean.TRUE.equals(call.getBoolean("usual", false));
        main.post(() -> {
            if (active) {
                if (auto) { usual = on; if (!hasHeadset()) speaker = on; } else speaker = on;
                apply();
            }
            call.resolve(state());
        });
    }

    @PluginMethod
    public void stop(PluginCall call) { main.post(() -> { end(); call.resolve(); }); }

    @Override
    protected void handleOnDestroy() { end(); }

    private void end() {
        if (!active) return;
        active = busy = false;
        main.removeCallbacks(check);
        audio.unregisterAudioDeviceCallback(devices);
        if (near != null && near.isHeld()) near.release(PowerManager.RELEASE_FLAG_WAIT_FOR_NO_PROXIMITY);
        if (Build.VERSION.SDK_INT >= 31) audio.clearCommunicationDevice();
        else { scoOff(); audio.setSpeakerphoneOn(false); }
        audio.setMode(AudioManager.MODE_NORMAL);
        if (getActivity() != null) getActivity().setVolumeControlStream(AudioManager.USE_DEFAULT_STREAM_TYPE);
    }

    private JSObject state() { JSObject o = new JSObject(); o.put("route", route); return o; }

    private void changed() {
        boolean has = hasHeadset();
        if (!active || has == headset) return;
        headset = has;
        speaker = !has && usual; // plugging a headset in moves the call there; unplugging goes back
        apply();
    }

    private static String kind(int type) {
        switch (type) {
            case AudioDeviceInfo.TYPE_WIRED_HEADSET:
            case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
            case AudioDeviceInfo.TYPE_USB_HEADSET: return "headset";
            case AudioDeviceInfo.TYPE_BLUETOOTH_SCO:
            case 26: return "bluetooth"; // TYPE_BLE_HEADSET (Android 12)
            case AudioDeviceInfo.TYPE_BUILTIN_EARPIECE: return "earpiece";
            case AudioDeviceInfo.TYPE_BUILTIN_SPEAKER: return "speaker";
            default: return "";
        }
    }
    private AudioDeviceInfo find(String kind) {
        Iterable<AudioDeviceInfo> all = Build.VERSION.SDK_INT >= 31 ? audio.getAvailableCommunicationDevices() : java.util.Arrays.asList(audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS));
        for (AudioDeviceInfo d : all) if (kind(d.getType()).equals(kind)) return d;
        return null;
    }
    private boolean hasHeadset() { return find("headset") != null || find("bluetooth") != null; }

    private void apply() {
        String want = speaker ? "speaker" : find("headset") != null ? "headset" : find("bluetooth") != null ? "bluetooth" : find("earpiece") != null ? "earpiece" : "speaker"; // tablets have no earpiece
        try {
            if (audio.getMode() != AudioManager.MODE_IN_COMMUNICATION) audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
            if (Build.VERSION.SDK_INT >= 31) {
                AudioDeviceInfo now = audio.getCommunicationDevice(), d = find(want);
                if (d != null && (now == null || now.getId() != d.getId())) audio.setCommunicationDevice(d);
            } else {
                if (want.equals("bluetooth")) { if (!sco) { sco = true; audio.startBluetoothSco(); audio.setBluetoothScoOn(true); } } else scoOff();
                boolean loud = want.equals("speaker");
                if (audio.isSpeakerphoneOn() != loud) audio.setSpeakerphoneOn(loud);
            }
        } catch (RuntimeException e) { android.util.Log.w("CallAudio", "couldn't switch output", e); }
        if (near != null) {
            if (want.equals("earpiece")) { if (!near.isHeld()) near.acquire(4 * 60 * 60 * 1000L); }
            else if (near.isHeld()) near.release(PowerManager.RELEASE_FLAG_WAIT_FOR_NO_PROXIMITY);
        }
        if (!want.equals(route)) { route = want; notifyListeners("route", state()); }
    }
    private void scoOff() { if (!sco) return; sco = false; audio.setBluetoothScoOn(false); audio.stopBluetoothSco(); }
}
