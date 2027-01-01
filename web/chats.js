// The chat list (only the owner has one) and sign-in links for friends.
//
// Each added friend gets a chat of their own under chats/{id} in Firestore. The
// database rules keep every chat closed to everyone except the owner and the
// devices that joined with that friend's link, so friends can't see each other.
//
// A sign-in link looks like …/menuli/#i=<token>.<chat>.<phrase>. The part after #
// never leaves the browser in web requests. The token works once and runs out after
// a week; the phrase is that chat's encryption secret. There is no password: each
// device gets a login of its own, and the owner can sign them all out.
import { enter, flip, haptic, pop, roll } from "./motion.js";
const SITE = "https://kishararansara.github.io/menuli/";
const GUEST = "guest.menuli.chat";
const LINK_DAYS = 7, RING_MS = 45_000, MAIN = "main";
const FIRST_GRAD = "linear-gradient(140deg, #7b8cff, #9a6cf0)"; // as in styles.css: the open chat may have changed it
const LINK_RE = /#i=([a-z0-9]{24})\.([a-z0-9]{12})\.([a-z0-9]{32})/;
const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n * 2))).filter((b) => b < 252).slice(0, n).map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("").padEnd(n, "x");

export const parseLink = (s) => { const m = LINK_RE.exec(String(s || "").trim()); return m && { token: m[1], cid: m[2], phrase: m[3] }; };
// the chat a friend's login belongs to is part of its (made-up) address
export const guestChat = (email) => (/^([a-z0-9]{12})\.[a-z0-9]+@guest\.menuli\.chat$/.exec(String(email || "").toLowerCase()) || [])[1] || null;

// each added friend has a colour of their own, always the same one (null: the first chat keeps its own)
const HUES = [[158, 185], [22, 350], [195, 220], [330, 285], [95, 150], [42, 18], [265, 305], [175, 205]];
export function friendColor(id) {
  if (!id || id === MAIN) return null;
  let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; const [a, b] = HUES[h % HUES.length];
  return { grad: `linear-gradient(140deg, hsl(${a} 72% 62%), hsl(${b} 66% 52%))`, tint: `hsl(${a} 68% 60%)` };
}

// ───────── signing in with a link ─────────
export async function joinWithLink(link, { auth, db, fa, fs, deriveKey, unseal, idb }) {
  const { user } = await fa.createUserWithEmailAndPassword(auth, `${link.cid}.${rand(16)}@${GUEST}`, rand(32));
  try {
    const inv = fs.doc(db, "invites", link.token), chat = fs.doc(db, "chats", link.cid);
    await fs.runTransaction(db, async (tx) => {
      const s = await tx.get(inv), d = s.data();
      if (!d || d.chat !== link.cid) throw new Error("used");
      if (d.exp.toMillis() < Date.now()) throw new Error("expired");
      tx.update(chat, new fs.FieldPath("members", user.uid), "b", "claim", link.token);
      tx.delete(inv);
    });
  } catch (e) { await fa.deleteUser(user).catch(() => fa.signOut(auth)); throw e; }
  // signed in; now unlock this chat's messages on this device
  try {
    const e2e = (await fs.getDocFromServer(fs.doc(db, "chats", link.cid, "meta", "state"))).data()?.e2e;
    const key = await deriveKey(link.phrase, e2e.salt);
    if (await unseal(key, e2e.check, "check") === "menuli-ok") await idb("readwrite", (st) => st.put(key, "k:" + e2e.salt));
  } catch (e) { console.warn("unlock", e); }
}
export function joinWhy(e) {
  const c = String(e?.code || ""), m = String(e?.message || "");
  if (m === "used" || c === "permission-denied") return "This link was already used or replaced. Ask for a new one.";
  if (m === "expired") return "This link has expired. Ask for a new one.";
  if (/operation-not-allowed|admin-restricted/.test(c)) return "New sign-ins are switched off right now. Let the person who sent the link know.";
  if (/too-many-requests/.test(c)) return "Too many tries. Wait a bit and try again.";
  if (/network|unavailable/.test(c)) return "No connection. Check your internet and try again.";
  return "That didn't work. Try again in a moment.";
}

// ───────── the owner's chat list ─────────
export function chatList(x) {
  const { $, esc, ic, toast, db, fs, seal, unseal, deriveKey, idb } = x;
  const chats = new Map(); // id → { id, name, emoji, joined, state, last, unread, key, off }
  let stops = [], on = false, ringing = null, painting = 0;
  const rang = new Set();
  const path = (id, ...p) => (id === MAIN ? fs.doc(db, ...p) : fs.doc(db, "chats", id, ...p));
  const nameOf = (c) => c.state.nicknames?.b || c.name;
  const at = (m) => m?.createdAt?.toMillis?.() || Date.now();

  const mutedChat = (c) => (c.state.mute?.a || 0) > Date.now();

  function start() {
    if (on) return; on = true;
    add(MAIN, { name: x.first.name, emoji: x.first.emoji, joined: true });
    stops.push(fs.onSnapshot(fs.collection(db, "chats"), (snap) => {
      const ids = new Set([MAIN]);
      snap.forEach((d) => {
        const v = d.data(); if (v.hidden) return;
        ids.add(d.id); add(d.id, { name: String(v.name || "Friend"), emoji: String(v.emoji || "🙂"), joined: Object.keys(v.members || {}).length > 0, made: v.at || 0 });
      });
      for (const id of [...chats.keys()]) if (!ids.has(id)) drop(id);
      paint();
    }, (e) => console.warn("chat list", e.code))); // the new rules aren't published yet: the first chat still works
  }
  function stop() {
    on = false; stops.forEach((f) => f()); stops = [];
    for (const id of [...chats.keys()]) drop(id);
    endRing(); rang.clear(); $("homeList").replaceChildren();
  }
  function drop(id) { chats.get(id)?.off.forEach((f) => f()); chats.delete(id); if (ringing?.id === id) endRing(); }
  function add(id, info) {
    const had = chats.get(id);
    if (had) { Object.assign(had, info); x.renamed(id, had); return; }
    const c = { id, state: {}, last: null, unread: 0, prev: "", key: null, salt: null, off: [], ...info };
    chats.set(id, c);
    let msgs = [], first = true;
    const count = () => { const r = c.state.read?.a || 0; c.unread = x.openId() === id ? 0 : msgs.filter((m) => m.from === "b" && at(m) > r).length; };
    c.off.push(fs.onSnapshot(path(id, "meta", "state"), (s) => {
      c.state = s.data() || {}; c.loaded = true; count(); onRing(c); x.pushToken(c.state, path(id, "meta", "state"));
      if (c.salt !== (c.state.e2e?.salt || null)) { c.salt = c.state.e2e?.salt || null; c.key = null; preview(c); }
      paint();
    }, (e) => console.warn("chat", e.code)));
    c.off.push(fs.onSnapshot(fs.query(fs.collection(db, ...(id === MAIN ? ["messages"] : ["chats", id, "messages"])), fs.orderBy("createdAt"), fs.limitToLast(10)), async (s) => {
      const prior = msgs;
      msgs = s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      const newest = Math.max(0, ...prior.filter((m) => m.from === "b").map(at)); // an older message that moves up when one is unsent isn't new
      const fresh = first ? [] : s.docChanges().filter((ch) => ch.type === "added").map((ch) => ({ id: ch.doc.id, ...ch.doc.data({ serverTimestamps: "estimate" }) })).filter((m) => m.from === "b" && at(m) > newest && x.now() - at(m) < 3600e3);
      first = false; c.last = msgs[msgs.length - 1] || null;
      count(); await preview(c); paint();
      if (x.openId() !== id) for (const m of fresh) {
        const body = await say(c, m, true); if (!body) continue;
        if (mutedChat(c) && !m.call) continue;
        x.notify(nameOf(c), body, id); if (x.openId()) toast(`${nameOf(c)}: ${body}`.slice(0, 90));
      }
    }, (e) => console.warn("chat", e.code)));
  }
  // this device's key for a chat; the first time, it's made from the phrase in the vault
  async function keyFor(id, e2e) {
    if (!e2e?.salt) return null;
    const have = await idb("readonly", (st) => st.get("k:" + e2e.salt)).catch(() => null);
    if (have || id === MAIN) return have || null;
    try {
      const key = await deriveKey(await phraseOf(id), e2e.salt);
      if (await unseal(key, e2e.check, "check") !== "menuli-ok") return null;
      await idb("readwrite", (st) => st.put(key, "k:" + e2e.salt)).catch(() => {});
      return key;
    } catch (e) { console.warn("key", e.message); return null; }
  }
  async function mainKey() {
    const e2e = chats.get(MAIN)?.state.e2e || (await fs.getDoc(path(MAIN, "meta", "state"))).data()?.e2e;
    const k = await keyFor(MAIN, e2e);
    if (!k) throw new Error(`Open your chat with ${nameOf(chats.get(MAIN))} and enter your secret phrase first`);
    return k;
  }
  async function phraseOf(id) { return unseal(await mainKey(), (await fs.getDoc(fs.doc(db, "vault", id))).data()?.p, "vault:" + id); }

  // ── one line about a message ──
  async function say(c, m, alert) {
    if (!m || m.ttl) return alert ? "" : "Changed disappearing messages";
    if (m.call) return m.call.status === "missed" ? "📞 Missed call" : alert ? "" : "📞 Call";
    if (m.cal) return "📅 Added a date"; if (m.play) return `🎮 ${m.play.name || "Game"}`; if (m.game) return "♟️ Chess";
    if (m.watch) return m.watch.music ? "🎵 Listen together" : "📺 Watch together";
    if (m.type === "ping") return "👋 Nudge"; if (m.viewOnce) return "① Photo";
    const kind = { image: "📷 Photo", video: "🎥 Video", audio: "🎤 Voice message", file: "📄 File" }[m.media?.kind];
    let t = m.text || "";
    if (m.enc) { c.key ||= await keyFor(c.id, c.state.e2e); try { t = String((await unseal(c.key, m.enc, m.from)).t || ""); } catch { t = kind ? "" : "🔒 New message"; } }
    return kind ? (t ? `${kind} · ${t}` : kind) : t;
  }
  async function preview(c) { const m = c.last, t = m ? await say(c, m) : ""; if (c.last === m) { c.prev = m && m.from === "a" ? `You: ${t}` : t; paint(); } }

  function paint() { if (!painting) painting = requestAnimationFrame(() => { painting = 0; draw(); }); }
  function draw() {
    if (!on) return;
    const open = x.openId(); let total = 0;
    const list = [...chats.values()].sort((p, q) => (q.last ? at(q.last) : q.made || 0) - (p.last ? at(p.last) : p.made || 0));
    for (const c of list) { if (c.id === open) c.unread = 0; total += c.unread; }
    const b = $("backCount"); roll(b, total > 9 ? "9+" : total || ""); b.classList.toggle("hidden", !total);
    if (open && !x.side) return; // Windows shows the list next to the chat
    const html = list.map((c) => {
      const pic = x.safeAv(c.state.avatars?.b), seen = c.state.seen?.b?.toMillis?.() || 0, d = c.last && new Date(at(c.last));
      const when = d ? (d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { month: "short", day: "numeric" })) : "";
      const sub = c.prev || (c.joined ? "Say hi" : "Hasn't opened the link yet");
      return `<div class="chat-row${c.unread ? " unread" : ""}${c.id === open ? " on" : ""}"${x.side ? ` style="--pb:${friendColor(c.id)?.grad || FIRST_GRAD}"` : ""}><button type="button" class="chat-open" data-chat="${esc(c.id)}">
        <span class="avatar p-b${pic ? " photo" : ""}${x.now() - seen < 120_000 ? " online" : ""}"${pic ? ` style="background-image:url(&quot;${esc(pic)}&quot;)"` : ""}>${pic ? "" : esc(c.emoji)}</span>
        <span class="chat-mid"><b>${esc(nameOf(c))}</b><span>${esc(sub)}</span></span>
        <span class="chat-end"><small>${mutedChat(c) ? ic("bell-off") : ""}${esc(when)}</small>${c.unread ? `<i>${c.unread > 9 ? "9+" : c.unread}</i>` : ""}</span></button></div>`;
    }).join("");
    if ($("homeList").dataset.h !== html) {
      const box = $("homeList"), rows = () => [...box.children], id = (r) => r.querySelector(".chat-open").dataset.chat, first = !box.children.length, had = new Map(rows().map((r) => [id(r), +(r.querySelector(".chat-end i")?.textContent || 0)]));
      // a chat that moves up travels there; a new message makes its count jump
      flip(rows, id, () => { box.dataset.h = html; box.innerHTML = html; });
      if (first) enter(rows(), { y: 22 }); else for (const r of rows()) { const i = r.querySelector(".chat-end i"); if (i && parseInt(i.textContent) > (had.get(id(r)) || 0)) pop(i, .3, "joy"); }
      x.painted();
    }
  }
  setInterval(() => on && (x.side || !x.openId()) && paint(), 30_000);

  // ── a call from a chat that isn't open ──
  function onRing(c) {
    const k = c.state.call; if (!k?.id) return;
    if (ringing?.call === k.id && k.status !== "ringing") return endRing();
    if (x.openId() === c.id) { rang.add(k.id); return; } // that chat's own screen rings
    if (k.to !== "a" || k.status !== "ringing" || rang.has(k.id) || x.now() - ((k.at || 0) + (k.sk || 0)) > RING_MS) return;
    rang.add(k.id);
    if (x.inCall() || ringing) return toast(`${nameOf(c)} is calling`);
    ringing = { id: c.id, call: k.id, t: setTimeout(endRing, RING_MS + 5000) };
    $("ringName").textContent = nameOf(c); $("ringWhat").textContent = k.video ? "Incoming video call" : "Incoming voice call";
    $("ringBar").classList.remove("hidden"); haptic("firm"); if (x.ring(k.id, c.id === MAIN ? "" : c.id, nameOf(c), k.video)) return;
    x.ringStop(k.id); x.playTone("in"); x.notify(nameOf(c), k.video ? "📹 Incoming video call" : "📞 Incoming voice call", c.id);
  }
  function endRing() { if (!ringing) return; clearTimeout(ringing.t); x.ringStop(ringing.call); ringing = null; $("ringBar").classList.add("hidden"); if (!x.inCall()) x.stopTone(); }
  $("ringYes").addEventListener("click", () => { const r = ringing; if (!r || !x.canLeave()) return; endRing(); x.answer(r.call); x.open(r.id); });
  $("ringNo").addEventListener("click", () => {
    const r = ringing; if (!r) return; endRing();
    fs.setDoc(path(r.id, "meta", "state"), { call: { status: "declined", dur: 0, endedAt: Date.now() } }, { merge: true }).catch(() => {});
  });

  // ── adding a friend, and links ──
  async function makeLink(id, phrase) {
    const old = await fs.getDocs(fs.query(fs.collection(db, "invites"), fs.where("chat", "==", id)));
    const token = rand(24);
    await fs.runTransaction(db, async (tx) => { // only the newest link works
      old.forEach((d) => tx.delete(d.ref));
      tx.set(fs.doc(db, "invites", token), { chat: id, exp: fs.Timestamp.fromMillis(x.now() + LINK_DAYS * 864e5) });
    });
    return `${SITE}#i=${token}.${id}.${phrase}`;
  }
  async function addFriend(name, emoji) {
    const main = await mainKey(), id = rand(12), phrase = rand(32), salt = x.b64(crypto.getRandomValues(new Uint8Array(16)));
    const key = await deriveKey(phrase, salt), check = await seal(key, "menuli-ok", "check"), p = await seal(main, phrase, "vault:" + id);
    await fs.runTransaction(db, async (tx) => {
      tx.set(fs.doc(db, "chats", id), { name, emoji, at: Date.now(), members: {} });
      tx.set(path(id, "meta", "state"), { e2e: { salt, check, by: "a", at: Date.now() } });
      tx.set(fs.doc(db, "vault", id), { p });
    });
    await idb("readwrite", (st) => st.put(key, "k:" + salt)).catch(() => {});
    return makeLink(id, phrase);
  }
  const why = (e) => (/^Open your/.test(e.message) ? e.message : e.code === "permission-denied" ? "Firebase said no. The new database rules need publishing first." : "Couldn't reach Firebase. Check your connection and try again.");
  function showLink(name, url) {
    x.openSheet(`${name}'s sign-in link`, `<p class="muted">Send this to ${esc(name)}. It signs in <b>one device, one time</b>, and stops working after ${LINK_DAYS} days.</p>
      <div class="link-box" id="linkBox">${esc(url)}</div>
      <div class="link-acts"><button type="button" class="btn primary" id="linkShare">Share</button><button type="button" class="btn" id="linkCopy">Copy</button></div>
      <p class="muted small">Whoever opens it first gets in, so send it only to them. For another device, make another link.</p>`);
    const copy = async () => { try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch { getSelection().selectAllChildren($("linkBox")); toast("Press and hold the link to copy it"); } };
    $("linkCopy").onclick = copy;
    $("linkShare").onclick = () => { const S = window.Capacitor?.Plugins?.Share, o = { title: "Nook", text: "Here's your Nook sign-in link:", url }; (S ? S.share(o) : navigator.share ? navigator.share(o) : copy())?.catch?.(() => {}); };
  }
  $("addFriend").addEventListener("click", () => {
    const EM = ["🌻", "🌊", "🔥", "🍀", "🦊", "🐼", "⚡", "🎧"]; let em = EM[Math.floor(Math.random() * EM.length)];
    x.openSheet("Add a friend", `<form id="addForm" class="add-form"><label class="field">Their name<input id="addName" maxlength="30" autocomplete="off" placeholder="e.g. Sam" /></label>
      <div class="add-em" id="addEm">${EM.map((e) => `<button type="button" data-em="${e}" class="${e === em ? "on" : ""}">${e}</button>`).join("")}</div>
      <p class="muted small">They get a private chat with you. They can't see your chat list or anyone else in it.</p>
      <p class="error" id="addErr" role="alert"></p><button class="btn primary full" id="addGo">Create sign-in link</button></form>`);
    setTimeout(() => $("addName")?.focus(), 60);
    $("addEm").onclick = (e) => { const b = e.target.closest("[data-em]"); if (!b) return; em = b.dataset.em; $("addEm").querySelectorAll("button").forEach((q) => q.classList.toggle("on", q === b)); };
    $("addForm").onsubmit = async (e) => {
      e.preventDefault(); const name = $("addName").value.trim(); if (!name) return ($("addErr").textContent = "Type their name first");
      const go = $("addGo"); go.disabled = true; go.classList.add("loading"); $("addErr").textContent = "";
      try { showLink(name, await addFriend(name, em)); }
      catch (err) { console.warn(err); go.disabled = false; go.classList.remove("loading"); $("addErr").textContent = why(err); }
    };
  });
  function options(id) {
    const c = chats.get(id); if (!c) return; const n = esc(nameOf(c));
    x.openSheet(nameOf(c), `<div class="opt-list"><button type="button" class="btn full" data-o="link">New sign-in link</button>
      <button type="button" class="btn full" data-o="out">Sign ${n} out everywhere</button><button type="button" class="btn full danger" data-o="gone">Remove from my chats</button></div>
      <p class="muted small">Signing out locks ${n} out until you send a new link. Removing also hides the chat from your list.</p>`);
    let sure = "";
    $("sheetBody").querySelector(".opt-list").onclick = async (e) => {
      const b = e.target.closest("[data-o]"); if (!b) return; const o = b.dataset.o;
      if (o !== "link" && sure !== o) { sure = o; b.textContent = "Tap again to confirm"; return; }
      b.disabled = true;
      try {
        if (o === "link") return showLink(nameOf(c), await makeLink(id, await phraseOf(id)));
        const old = await fs.getDocs(fs.query(fs.collection(db, "invites"), fs.where("chat", "==", id)));
        await fs.runTransaction(db, async (tx) => { old.forEach((d) => tx.delete(d.ref)); tx.update(fs.doc(db, "chats", id), { members: {}, ...(o === "gone" && { hidden: true }) }); });
        x.closeSheet(); if (o === "gone") x.gone(id);
        toast(o === "gone" ? `${nameOf(c)} was removed` : `${nameOf(c)} is signed out`);
      } catch (err) { console.warn(err); b.disabled = false; toast(why(err)); }
    };
  }
  $("homeList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-chat]"); if (b) x.open(b.dataset.chat);
  });
  return {
    start, stop, paint, keyFor, options,
    states: () => [...chats.keys()].map((id) => path(id, "meta", "state")),
    unlocked: () => { for (const c of chats.values()) if (!c.key) preview(c); }, // the phrase was just typed: show the messages in the list
    // the phone's push address arrived after the chats had loaded: save it now, not at the next change
    registered: () => { for (const c of chats.values()) if (c.loaded) x.pushToken(c.state, path(c.id, "meta", "state")); },
    front: () => { if (ringing) { x.ringStop(ringing.call); x.playTone("in"); } }, // the app is on screen again: ring here instead
    flush: () => { if (painting) cancelAnimationFrame(painting); painting = 0; draw(); },
    info: (id) => chats.get(id),
    rowInfo: (id) => { const c = chats.get(id); return { unread: c?.unread || 0, muted: !!c && mutedChat(c), last: c?.last ? at(c.last) : 0 }; },
    stateOf: (id) => path(id, "meta", "state"),
    opened: (id) => { if (ringing?.id === id) endRing(); paint(); },
    // what the Android background check should look at
    watching: () => [...chats.values()].map((c) => ({ id: c.id === MAIN ? "" : c.id, name: nameOf(c), since: c.last ? at(c.last) : Date.now(), mute: c.state.mute?.a || 0 })),
  };
}
