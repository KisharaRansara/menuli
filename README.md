# Menuli 💌

The Android app and the website are called **Nook**. The two people it was made for still see *Menuli* inside the app, on the sign-in
screen of devices they have used, and on their phone's home screen (`web/brand.js`, `mobile/native/Brand.java`). The Windows app is Menuli for everyone.

A private chat for exactly two people. Liquid-glass UI, real-time messages, photos and videos, nicknames, a day streak, a "thinking of you" ping, a daily question, and reactions.

One codebase:

- `web/` is the whole app (plain HTML/CSS/JS + Firebase JS SDK from the CDN). GitHub Pages serves this folder.
- `electron/` is a thin desktop shell that loads the same `web/` folder, adds a tray icon, taskbar badge and Windows notifications.

Everything runs on free plans: Firebase Spark (Firestore + Auth) and Cloudinary Free (media). No card needed.

---

## 1. Firebase (free Spark plan)

1. Create a project at <https://console.firebase.google.com>. Skip Google Analytics.
2. **Build → Firestore Database → Create database** (production mode, pick a region close to you).
3. **Build → Authentication → Get started → Email/Password → Enable.**
4. **Authentication → Users → Add user**, twice, using the emails from `web/config.js` (default `a@menuli.chat` and `b@menuli.chat`). They don't need to be real inboxes.
   Give each user a password. That's what each of you types on the entry screen after tapping your name.
5. **Authentication → Settings → User actions:** untick **Enable create (sign-up)** so nobody else can make an account.
6. **Firestore → Rules:** paste the contents of `firestore.rules` and **Publish**. (If you changed the emails, change them in the rules too.)
7. **Project settings → Your apps → Web (</>)**, register an app, and copy the config values into `web/config.js`.

## 2. Cloudinary (free plan, for photos and videos)

1. Sign up at <https://cloudinary.com> (free, no card).
2. Copy your **Cloud name** from the dashboard into `web/config.js`.
3. **Settings → Upload → Upload presets → Add upload preset**: Signing mode **Unsigned**, name it `menuli_unsigned`, folder `menuli`. Save.

Note: media links are long random URLs that only appear inside your chat. They are private by obscurity, not locked behind your PIN like messages are.

## 3. Try it locally

```bash
npx serve web          # then open the printed http://localhost URL
```

## 4. Web version on GitHub Pages

The workflow in `.github/workflows/pages.yml` deploys `web/` on every push to `main`.
In the repo: **Settings → Pages → Source: GitHub Actions**. The site appears at `https://<user>.github.io/<repo>/`.

## 5. Windows app (.exe)

**Easiest:** push a tag and GitHub builds it for you on Windows:

```bash
git tag v1.0.0 && git push origin v1.0.0
```

The installer and a portable .exe appear under **Releases** (and under the Actions run as an artifact).

**Build it yourself on Windows** (needs Node.js 20+ from <https://nodejs.org>):

```powershell
git clone <your repo url>
cd <repo>
npm install
npm start          # run the desktop app without packaging
npm run dist       # build installers into .\dist
```

You get `dist\Menuli-Setup-1.0.0.exe` (installer) and `dist\Menuli-1.0.0-portable.exe` (runs without installing).
Windows SmartScreen will warn because the app isn't code-signed: click **More info → Run anyway**.

Desktop extras: closing the window hides it to the tray (right-click the tray heart → Quit to exit), new-message toasts, taskbar flash and badge, and "Start with Windows" in the tray menu.

## How things work

| Feature | Where |
|---|---|
| Messages | Firestore `messages` (only the two logins can read/write; you can only send as yourself, only unsend your own) |
| Nicknames, streak days, last-seen | Firestore `meta/state` |
| Daily question answers | Firestore `questions/dYYYYMMDD` (you see the other's answer only after you answer) |
| Streak | Counts days where *both* of you sent something (local date). ⏳ means today isn't done yet. Missing a whole day resets it. |
| Reactions / unsend | Double-click, right-click, or long-press a message |
| Themes | Sidebar, saved per device |
