# Menuli push sender

A free Cloudflare Worker that sends phone notifications through Firebase Cloud
Messaging. Firebase's free plan can't send pushes by itself, so this does it.

1. Cloudflare dashboard → Workers & Pages → Create → Worker, name it `menuli-push`, deploy.
2. Edit code → replace everything with `menuli-push.js` → Deploy.
3. Firebase console → Project settings → Service accounts → Generate new private key (downloads a .json).
4. Worker → Settings → Variables and secrets → Add → type **Secret**, name `SERVICE_ACCOUNT`,
   value = the whole contents of that .json file → Deploy. Then delete the downloaded file.
5. Put the worker's address (https://menuli-push.<you>.workers.dev) in `web/push-config.js`.

The Android build also needs the repo secret `GOOGLE_SERVICES_JSON` (Firebase console →
Project settings → Your apps → Android app `com.menuli.chat` → google-services.json).
