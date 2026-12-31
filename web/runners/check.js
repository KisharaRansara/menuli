// Menuli background check (Android only).
// Android wakes this little script about every 15 minutes even when the app is
// closed (Capacitor Background Runner). It signs in with the saved Firebase
// refresh token, asks Firestore for the newest messages, and shows a
// notification for any new ones from the other person.
// Message text is end-to-end encrypted and the key never leaves the app, so the
// notification can only say what kind of message it is.

const get = (k) => { try { return CapacitorKV.get(k)?.value || null; } catch { return null; } };
const set = (k, v) => { try { CapacitorKV.set(k, v); } catch {} };

// the app hands over what this script needs (and updates it as you read messages)
addEventListener("config", (resolve, reject, args) => {
  try {
    if (args && args.clear) { set("cfg", ""); resolve(); return; }
    if (args && args.cfg) set("cfg", JSON.stringify(args.cfg));
    if (args && args.since) set("since", String(args.since));
    // one "seen up to" time per chat ("main" is the first chat)
    if (args && args.seen) for (const id of Object.keys(args.seen)) set(id === "main" ? "since" : "since." + id, String(args.seen[id]));
    resolve();
  } catch (e) { reject(e); }
});

const label = (m) => m.cal ? "📅 Added a date to your calendar" : m.music ? "🎵 Wants to listen to music together" : m.watch ? "📺 Wants to watch YouTube together" : m.play ? "🎮 " + (m.play === "end" ? `Finished ${m.playName || "a game"}` : `Wants to play ${m.playName || "a game"}`) : m.game ? "♟️ Chess" : m.call ? "📞 Missed call" : m.type === "ping" ? "👋 nudged you"
  : m.kind === "audio" ? "🎤 Voice message" : m.kind === "video" ? "🎥 Video" : m.kind === "file" ? "📄 File" : m.kind === "image" ? "📷 Photo"
  : m.enc ? "💬 New message" : (m.text || "💬 New message");

addEventListener("check", async (resolve, reject) => {
  try {
    const cfg = JSON.parse(get("cfg") || "null");
    if (!cfg || !cfg.rt) { resolve(); return; }
    const tr = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.key)}`, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(cfg.rt)}`,
    });
    const tok = await tr.json();
    if (!tok.id_token) { resolve(); return; }
    if (tok.refresh_token && tok.refresh_token !== cfg.rt) { cfg.rt = tok.refresh_token; set("cfg", JSON.stringify(cfg)); }
    const query = { structuredQuery: { from: [{ collectionId: "messages" }], orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }], limit: 10 } };
    let n = 0;
    // the owner has several chats; a friend has one
    for (const chat of (cfg.chats || [{ id: "", name: cfg.name }]).slice(0, 15)) try {
    const sinceKey = chat.id ? "since." + chat.id : "since";
    const qr = await fetch(`https://firestore.googleapis.com/v1/projects/${cfg.project}/databases/(default)/documents${chat.id ? "/chats/" + chat.id : ""}:runQuery`, {
      method: "POST", headers: { Authorization: `Bearer ${tok.id_token}`, "Content-Type": "application/json" }, body: JSON.stringify(query),
    });
    const rows = await qr.json();
    const since = Number(get(sinceKey) || 0);
    const fresh = (Array.isArray(rows) ? rows : []).filter((r) => r.document).map((r) => {
      const f = r.document.fields || {};
      return {
        from: f.from?.stringValue, type: f.type?.stringValue, text: f.text?.stringValue,
        kind: f.media?.mapValue?.fields?.kind?.stringValue, enc: !!f.enc, game: !!f.game, watch: !!f.watch, ttl: !!f.ttl, cal: !!f.cal,
        music: f.watch?.mapValue?.fields?.music?.booleanValue === true, play: f.play ? (f.play.mapValue?.fields?.event?.stringValue === "end" ? "end" : "start") : "", playName: f.play?.mapValue?.fields?.name?.stringValue || "",
        call: f.call?.mapValue?.fields?.status?.stringValue === "missed",
        callAny: !!f.call, at: Date.parse(f.createdAt?.timestampValue || "") || 0,
      };
    }).filter((m) => m.from === cfg.other && m.at > since && !m.ttl && !(m.callAny && !m.call)).reverse();
    for (const m of Number(chat.mute) > Date.now() ? [] : fresh.slice(-5)) { // muted: only marked as seen
      CapacitorNotifications.schedule([{ id: (m.at % 2000000000) + (n++), title: chat.name || "New message", body: label(m), channelId: "messages", smallIcon: "ic_stat_menuli", group: "menuli", autoCancel: true }]);
    }
    if (fresh.length) set(sinceKey, String(fresh[fresh.length - 1].at));
    } catch (e) { /* one chat failing must not silence the others */ }
    resolve();
  } catch (e) { reject(e); }
});
