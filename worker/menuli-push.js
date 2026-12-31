// Menuli push sender — a free Cloudflare Worker.
// The app calls it after sending a message, and when a call starts or stops ringing. It checks that the caller is
// signed in to that chat, looks up the other person's phone with the
// caller's own sign-in (so Firestore's rules still apply), and asks Firebase
// Cloud Messaging to show a notification on that phone.
//
// Needs one secret, SERVICE_ACCOUNT: the Firebase service-account JSON
// (Firebase console → Project settings → Service accounts → Generate new private key).
//
// It also hands out the call relay (a TURN server), for when two networks don't allow a direct call.
// Three more secrets, from any TURN provider: TURN_URL (its address, like relay.example.com:3478),
// TURN_USERNAME and TURN_PASSWORD. Or, for Cloudflare's own: TURN_KEY_ID and TURN_KEY_SECRET.
// Without them calls simply go without a relay. The relay only carries sound that is already encrypted.

const PROJECT = "menuli-7775c";
const PEOPLE = { "a@menuli.chat": "a", "b@menuli.chat": "b" };
const NAMES = { a: "Kish", b: "Menuli" };
// friends who joined with a link: the chat they belong to is part of their login
const guestChat = (email) => (/^([a-z0-9]{12})\.[a-z0-9]+@guest\.menuli\.chat$/.exec(email) || [])[1] || null;
const ORIGINS = ["https://kishararansara.github.io", "app://menuli", "https://localhost"];

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    };
    let note = "";
    const json = (o, status = 200) => { if (note) console.log(note, status, o.ok ? "sent" : o.reason || o.error || o.detail || ""); return new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } }); };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method === "GET" && new URL(req.url).searchParams.has("ice")) {
      note = "relay pass:";
      try { return json(await relayPass(env, req)); }
      catch (e) { return json({ error: String(e?.message || e) }, e?.status || 502); }
    }
    if (req.method !== "POST") return json({ ok: true, service: "menuli-push", version: 4, ...(await health(env)) });
    try {
      const idToken = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      let claims;
      try { claims = await verifyIdToken(idToken); } catch (e) { return json({ error: String(e?.message || e) }, 401); }
      const email = String(claims.email || "").toLowerCase(), guest = guestChat(email);
      const from = guest ? "b" : PEOPLE[email];
      if (!from) return json({ error: "not allowed" }, 403);
      const to = from === "a" ? "b" : "a";
      const body = await req.json().catch(() => ({}));
      // for Cloudflare's log: who to, what kind and how it went. Never the text or the phone's address
      note = `${["call", "callend"].includes(body.type) ? body.type : "message"} ${guest || body.chat ? "friend chat" : "first chat"} ${from}->${to}:`;

      // only the owner may name a chat; the rest is decided by their login (and Firestore's rules)
      const chat = guest || (from === "a" && /^[a-z0-9]{12}$/.test(body.chat || "") ? body.chat : null);
      const st = await readState(idToken, chat);
      const [uid, token] = splitToken(st.tokens?.[to]);
      if (!token) return json({ ok: false, reason: "no phone registered" });
      const info = chat ? await readChat(idToken, chat) : null;
      // a friend's phone that was signed out must not get messages any more
      if (chat && to === "b" && info.members[uid] !== "b") return json({ ok: false, reason: "signed out" });
      const title = st.nicknames?.[from] || (guest ? info.name || "A friend" : NAMES[from]);

      // calls: the phone's own code rings (or stops); no use once the caller has given up
      if (body.type === "call" || body.type === "callend") {
        if (!/^[a-z0-9]{6,32}$/.test(body.id || "")) return json({ error: "bad call" }, 400);
        const data = body.type === "call" ? { kind: "call", id: body.id, chat: chat || "", title, video: body.video ? "1" : "0" } : { kind: "callend", id: body.id };
        return sent(await sendFcm(env, { token, android: { priority: "HIGH", ttl: "45s" }, data }), json);
      }
      const text = String(body.text || "").slice(0, 200);
      return sent(await sendFcm(env, {
        token,
        notification: { title, body: text || "New message" },
        android: { priority: "HIGH", notification: { channel_id: "messages", icon: "ic_stat_menuli", color: "#4F7CFF", tag: `menuli-${chat || from}`, default_sound: true, default_vibrate_timings: true } },
        data: { from, chat: chat || "main" },
      }), json);
    } catch (e) {
      // not a sign-in problem (that returned 401 above): Firestore, Google or FCM failed
      return json({ error: String(e?.message || e) }, 502);
    }
  },
};

const sent = async (res, json) => (res.ok ? json({ ok: true }) : json({ ok: false, status: res.status, detail: (await res.text()).slice(0, 300) }, 502));
// friends' phones register as "<sign-in id>|<token>", the first two people just "<token>"
const splitToken = (t) => { const i = String(t || "").indexOf("|"); return i < 0 ? ["", t || ""] : [t.slice(0, i), t.slice(i + 1)]; };

// ── the call relay: a pass that works for a day, only for people who can open a chat here ──
const no = (status, m) => Object.assign(new Error(m), { status });
async function relayPass(env, req) {
  const idToken = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  let claims; try { claims = await verifyIdToken(idToken); } catch (e) { throw no(401, String(e?.message || e)); }
  const email = String(claims.email || "").toLowerCase(), guest = guestChat(email);
  if (!guest && !PEOPLE[email]) throw no(403, "not allowed");
  if (guest) await readState(idToken, guest).catch(() => { throw no(403, "signed out"); }); // Firestore's rules say whether they're still in
  const own = ownRelay(env); if (own) return { ok: true, iceServers: own };
  if (!env.TURN_KEY_ID || !env.TURN_KEY_SECRET) return { ok: false, reason: "no relay key" };
  return { ok: true, iceServers: await relay(env, 86400) };
}
// a TURN server with a fixed name and password; reached over UDP, or TCP where that is blocked
function ownRelay(env) {
  const [host, port = "3478"] = String(env.TURN_URL || "").trim().replace(/^turns?:(\/\/)?/i, "").split("?")[0].split(":"), username = String(env.TURN_USERNAME || "").trim(), credential = String(env.TURN_PASSWORD || "").trim();
  if (!/^[a-z0-9.-]+\.[a-z0-9-]+$/i.test(host) || !/^\d{1,5}$/.test(port) || !username || !credential) return null;
  return [{ urls: ["udp", "tcp"].map((t) => `turn:${host}:${port}?transport=${t}`), username, credential }];
}
async function relay(env, ttl) {
  const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID.trim()}/credentials/generate-ice-servers`, {
    method: "POST", headers: { Authorization: `Bearer ${env.TURN_KEY_SECRET.trim()}`, "Content-Type": "application/json" }, body: JSON.stringify({ ttl }),
  });
  if (!r.ok) throw new Error(`relay ${r.status}`);
  // one way in of each kind is enough; more only makes a call slower to start
  const want = /^(stun:[^?]*:3478$|turn:[^?]*:3478\?transport=udp|turn:[^?]*:80\?transport=tcp|turns:[^?]*:443\?transport=tcp)/;
  return ((await r.json()).iceServers || []).map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => want.test(u)) })).filter((s) => s.urls.length);
}

// ── verify the caller's Firebase sign-in token ──
let jwks = null, jwksAt = 0;
async function verifyIdToken(tok) {
  const [h, p, s] = tok.split(".");
  if (!s) throw new Error("no token");
  const header = JSON.parse(b64urlText(h)), claims = JSON.parse(b64urlText(p));
  const now = Date.now() / 1000;
  if (header.alg !== "RS256") throw new Error("bad alg");
  if (claims.aud !== PROJECT || claims.iss !== `https://securetoken.google.com/${PROJECT}`) throw new Error("wrong project");
  if (!(claims.exp > now) || !(claims.iat < now + 300) || !claims.sub) throw new Error("expired");
  const loadKeys = async () => {
    jwks = (await (await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")).json()).keys;
    jwksAt = Date.now();
  };
  if (!jwks || Date.now() - jwksAt > 3600e3) await loadKeys();
  let jwk = jwks.find((k) => k.kid === header.kid);
  // Google rotated its keys: fetch them again once (at most once a minute)
  if (!jwk && Date.now() - jwksAt > 60e3) { await loadKeys(); jwk = jwks.find((k) => k.kid === header.kid); }
  if (!jwk) throw new Error("unknown key");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error("bad signature");
  return claims;
}

// ── read meta/state as the caller ──
async function readState(idToken, chat) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${chat ? `chats/${chat}/` : ""}meta/state`, { headers: { Authorization: `Bearer ${idToken}` } });
  if (!r.ok) throw new Error(`state ${r.status}`);
  const f = (await r.json()).fields || {};
  const map = (v) => Object.fromEntries(Object.entries(v?.mapValue?.fields || {}).map(([k, x]) => [k, x.stringValue]));
  return { tokens: map(f.tokens), nicknames: map(f.nicknames) };
}

async function readChat(idToken, chat) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/chats/${chat}`, { headers: { Authorization: `Bearer ${idToken}` } });
  if (!r.ok) throw new Error(`chat ${r.status}`);
  const f = (await r.json()).fields || {};
  return { name: f.name?.stringValue || "", members: Object.fromEntries(Object.entries(f.members?.mapValue?.fields || {}).map(([k, v]) => [k, v.stringValue])) };
}

// ── send through Firebase Cloud Messaging (HTTP v1) ──
let access = null, accessExp = 0;
async function signIn(env) {
  if (!access || Date.now() / 1000 > accessExp - 60) {
    const sa = JSON.parse(env.SERVICE_ACCOUNT);
    const now = Math.floor(Date.now() / 1000);
    const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
    const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
    const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
    const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${unsigned}.${b64url(new Uint8Array(sig))}`,
    });
    const t = await r.json();
    if (!t.access_token) throw new Error("google sign-in for sender failed");
    access = t.access_token; accessExp = now + (t.expires_in || 3600);
  }
}
async function sendFcm(env, message, dry = false) {
  await signIn(env);
  return fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
    method: "POST", headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" }, body: JSON.stringify({ message, ...(dry && { validate_only: true }) }),
  });
}

// Opening the Worker's address shows whether the key works, without showing anything of it.
// The dry run is to a made-up phone: "INVALID_ARGUMENT" about that phone means everything else is fine.
let checked = null, checkedAt = 0;
async function health(env) {
  if (checked && Date.now() - checkedAt < 30e3) return checked;
  let key = "ok", firebase = "not checked", relayKey = "missing";
  const some = ["TURN_URL", "TURN_USERNAME", "TURN_PASSWORD"].filter((k) => !String(env[k] || "").trim());
  if (ownRelay(env)) relayKey = "set"; // whether it's right shows in a call
  else if (some.length < 3) relayKey = some.length ? `${some.join(" and ")} missing` : "TURN_URL doesn't look like an address";
  else if (env.TURN_KEY_ID && env.TURN_KEY_SECRET) relayKey = await relay(env, 60).then((l) => (l.some((s) => s.credential) ? "ok" : "no answer"), (e) => (/ 40[0-9]$/.test(e.message) ? "wrong key" : "no answer"));
  if (!env.SERVICE_ACCOUNT) key = "missing";
  else {
    let sa = null; try { sa = JSON.parse(env.SERVICE_ACCOUNT); } catch {}
    if (!sa?.client_email || !sa?.private_key) key = "not the whole .json file";
    else if (sa.project_id !== PROJECT) key = "from another Firebase project";
    else try { await signIn(env); } catch { key = "refused by Google"; }
  }
  if (key === "ok") try {
    const e = (await (await sendFcm(env, { token: "test", data: { kind: "test" } }, true)).json()).error || {};
    firebase = e.code === 400 ? "ok" : `${e.code} ${e.details?.find((d) => d.reason)?.reason || e.status}`;
  } catch { firebase = "no answer"; }
  checkedAt = Date.now();
  return (checked = { key, firebase, relay: relayKey });
}

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const b64urlText = (s) => new TextDecoder().decode(b64urlBytes(s));
