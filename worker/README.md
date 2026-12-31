# Menuli push sender

A free Cloudflare Worker that sends phone notifications through Firebase Cloud
Messaging, and makes phones ring for calls. Firebase's free plan can't send
pushes by itself, so this does it. Message text shown in notifications passes
through it readable; set `PUSH_PREVIEW` to `false` in `web/app.js` to send only
"New message".

1. Cloudflare dashboard → Workers & Pages → Create → Worker, name it `menuli-push`, deploy.
2. Edit code → replace everything with `menuli-push.js` → Deploy.
3. Firebase console → Project settings → Service accounts → Generate new private key (downloads a .json).
4. Worker → Settings → Variables and secrets → Add → type **Secret**, name `SERVICE_ACCOUNT`,
   value = the whole contents of that .json file → Deploy. Then delete the downloaded file.
5. Put the worker's address (https://menuli-push.<you>.workers.dev) in `web/push-config.js`.

## Call relay (optional, free up to 1,000 GB a month)

Some networks don't let two devices call each other directly. With a relay key the call then goes through Cloudflare, still encrypted.

1. Cloudflare dashboard → Realtime → TURN Server → create a key. Copy its ID and its secret (the secret is shown once).
2. `menuli-push` → Settings → Variables and secrets → add two of type **Secret**: `TURN_KEY_ID` and `TURN_KEY_SECRET` → Deploy.
3. Open the worker's address: it should say `"version":3` and `"relay":"ok"`.

The Android build also needs the repo secret `GOOGLE_SERVICES_JSON` (Firebase console →
Project settings → Your apps → Android app `com.menuli.chat` → google-services.json).
