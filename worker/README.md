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

## Call relay (optional)

Some networks don't let two devices call each other directly. With a relay the call then goes through it, still encrypted.
Any TURN provider works, for example the free plan of <https://www.expressturn.com>.

1. Sign up there and copy the server address, username and password from the dashboard.
2. `menuli-push` → Settings → Variables and secrets → add three of type **Secret**: `TURN_URL` (like `relay.example.com:3478`),
   `TURN_USERNAME` and `TURN_PASSWORD` → Deploy.
3. Open the worker's address: it should say `"version":4` and `"relay":"set"`.

Cloudflare's own relay (Realtime → TURN Server) works too, with `TURN_KEY_ID` and `TURN_KEY_SECRET` instead; it asks for a payment card.

The Android build also needs the repo secret `GOOGLE_SERVICES_JSON` (Firebase console →
Project settings → Your apps → Android app `com.menuli.chat` → google-services.json).
