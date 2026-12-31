"""Adds Menuli's own native code to the Android project that `cap add android` made. Run from mobile/."""
import glob, os, re, shutil, sys
J, M, G = "android/app/src/main/java/com/menuli/chat", "android/app/src/main/AndroidManifest.xml", "android/app/build.gradle"
if not os.path.exists(f"{J}/MainActivity.java"): sys.exit("::error::the generated MainActivity moved")
for f in glob.glob("native/*.java"): shutil.copy(f, J)

m = open(M).read()
if "PushService" not in m:
    if "xmlns:tools" not in m: m = m.replace("<manifest ", '<manifest xmlns:tools="http://schemas.android.com/tools" ', 1)
    parts = '''
        <service android:name="com.capacitorjs.plugins.pushnotifications.MessagingService" tools:node="remove" />
        <service android:name=".PushService" android:exported="false">
            <intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter>
        </service>
        <receiver android:name=".DeclineReceiver" android:exported="false" />
        <activity android:name=".IncomingCallActivity" android:exported="false" android:launchMode="singleInstance" android:taskAffinity="" android:excludeFromRecents="true"
            android:screenOrientation="portrait" android:theme="@android:style/Theme.Material.NoActionBar" />
    </application>
    <uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />
    <uses-permission android:name="android.permission.VIBRATE" />'''
    if m.count("</application>") != 1: sys.exit("::error::unexpected AndroidManifest.xml")
    m = m.replace("</application>", parts.lstrip("\n"))
    # two home-screen entries for the one app, "Nook" (on) and "Menuli" (off); Brand.java switches between them
    launch = re.compile(r"\s*<intent-filter>\s*<action android:name=\"android.intent.action.MAIN\" />\s*<category android:name=\"android.intent.category.LAUNCHER\" />\s*</intent-filter>")
    if len(launch.findall(m)) != 1: sys.exit("::error::the launcher entry moved")
    m = launch.sub("", m)
    entry = '''
        <activity-alias android:name=".%s" android:targetActivity=".MainActivity" android:exported="true" android:enabled="%s" android:label="%s" android:icon="@mipmap/%s" android:roundIcon="@mipmap/%s_round">
            <intent-filter><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent-filter>
        </activity-alias>'''
    m = m.replace("\n    </application>", entry % ("Nook", "true", "@string/app_name", "ic_launcher", "ic_launcher") + entry % ("AsMenuli", "false", "Menuli", "ic_menuli", "ic_menuli") + "\n    </application>", 1)
    if m.count("<activity-alias") != 2: sys.exit("::error::couldn't add the home-screen entries")
    open(M, "w").write(m)

g = open(G).read()
if "firebase-messaging" not in g:
    # the same version the push plugin was made for
    v = re.search(r"firebaseMessagingVersion[^\n]*'([\d.]+)'", open("node_modules/@capacitor/push-notifications/android/build.gradle").read())
    if not v or "\ndependencies {" not in "\n" + g: sys.exit("::error::couldn't add firebase-messaging")
    g = re.sub(r"(?m)^dependencies \{", f"dependencies {{\n    implementation 'com.google.firebase:firebase-messaging:{v[1]}'", g, count=1)
    open(G, "w").write(g)
print("native code added:", ", ".join(sorted(os.path.basename(f) for f in glob.glob("native/*.java"))))
