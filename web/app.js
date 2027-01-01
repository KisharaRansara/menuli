// Menuli — shared chat code for the web build and the Electron build.
import { firebaseConfig, cloudinary, people as FIRST, pinToPassword, defaultTheme } from "./config.js";
import { chatList, friendColor, guestChat, joinWithLink, joinWhy, parseLink } from "./chats.js";
import { pushUrl } from "./push-config.js";
import { infoUi, LINK, clean } from "./info.js";
if (Date.now() < Date.UTC(2027, 0, 3)) import("./newyear.js"); // one day only
import { emojiCodes } from "./emoji.js";
import { cheer, confetti, drag, enter as arrive, flip, free, glide, growFrom, growers, haptic, last, morph, move, now, pop, pushAway, put, reduced, roll, rubber, shake, stop, travel } from "./motion.js";

// Show the right screen instantly, before Firebase finishes loading.
const wasSignedIn = !!localStorage.getItem("menuli.last");
document.documentElement.classList.toggle("booting", wasSignedIn);
let fbReady; const fbLoaded = new Promise((r) => (fbReady = r));
setTimeout(() => document.documentElement.classList.remove("booting"), 8000);

// ───────── which chat is open ─────────
// The first chat lives at the top of the database; every added friend's chat is under
// chats/{cid}. "a" is always the owner and "b" the friend. `epoch` goes up each time a
// chat closes, so slow work started in one chat can tell it's no longer on screen.
const people = structuredClone(FIRST);
let acct = null;   // { owner, cid } of whoever is signed in
let cid = null;    // null = the first chat
let epoch = 0, jobs = 0;
const lk = (k) => (cid ? `${k}.${cid}` : k); // things this device remembers per chat

// ───────── helpers ─────────
const $ = (id) => document.getElementById(id);
const brand = window.brand; brand.paint(brand.name === "Menuli"); // brand.js ran before the rest of the page was there
// line icons from the sprite in index.html
const ic = (n, c = "") => `<svg class="ic${c ? " " + c : ""}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const linkify = (s) => {
  s = String(s ?? ""); let out = "", i = 0;
  for (const m of s.matchAll(LINK)) { const u = clean(m[0]); out += `${esc(s.slice(i, m.index))}<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`; i = m.index + u.length; }
  return out + esc(s.slice(i));
};
const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d = new Date()) => `d${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const shiftDay = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmts = new Map(); let fmtZone = 0; // making a formatter is slow, using one isn't; made anew when the phone changes time zone
const fmt = (d, o) => { const z = new Date().getTimezoneOffset(), k = JSON.stringify(o); if (z !== fmtZone) { fmtZone = z; fmts.clear(); } let f = fmts.get(k); if (!f) fmts.set(k, f = new Intl.DateTimeFormat([], o)); return f.format(d); };
const timeStr = (d) => fmt(d, { hour: "numeric", minute: "2-digit" });
const dayLabel = (d) => {
  const t = new Date(); const y = shiftDay(t, -1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: d.getFullYear() === t.getFullYear() ? undefined : "numeric" });
};
const ago = (d) => {
  const s = (nowSrv() - d.getTime()) / 1000;
  if (s < 120) return "active now";
  if (s < 3600) return `active ${Math.round(s / 60)}m ago`;
  if (s < 86400) return `active ${Math.round(s / 3600)}h ago`;
  return `last seen ${d.toLocaleDateString([], { month: "short", day: "numeric" })}`;
};
const toast = (msg) => { const t = $("toast"); if (t.classList.contains("show") && t.textContent !== msg) move(t, { scale: 1 }, { preset: "pop", from: { scale: .92 } }); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600); };
const nudge = () => {
  const c = $("chat"); c.classList.remove("nudged"); void c.offsetWidth; c.classList.add("nudged");
  const p = $("pingBtn"); p.classList.remove("waving"); void p.offsetWidth; p.classList.add("waving");
  haptic("yes");
};

// ───────── profile pictures ─────────
// Stored in meta/state.avatars as Cloudinary URLs; cached on this device so the
// sign-in screen can show them before anyone is signed in.
const AV_KEY = "menuli.avatars";
const safeAv = (u) => typeof u === "string" && /^https:\/\/res\.cloudinary\.com\/[\w\-\/.,:%]+$/.test(u) ? u : null;
let avatars = {};
function loadAvatars() { try { avatars = JSON.parse(localStorage.getItem(lk(AV_KEY))) || {}; } catch { avatars = {}; } }
function saveAvatars(a) { avatars = a; localStorage.setItem(lk(AV_KEY), JSON.stringify(a)); }
function paintAvatars() {
  document.querySelectorAll("[data-av]").forEach((el) => {
    const k = el.dataset.av, u = safeAv(avatars[k]);
    if (el.dataset.src === (u || "")) return;
    el.dataset.src = u || "";
    el.textContent = u ? "" : people[k]?.emoji || "";
    el.style.backgroundImage = u ? `url("${u}")` : "";
    el.classList.toggle("photo", !!u);
    el.classList.remove("av-pop"); void el.offsetWidth; el.classList.add("av-pop");
  });
  $("pfpRemove")?.classList.toggle("hidden", !safeAv(avatars[me || (acct?.owner ? "a" : "")]));
}

// ───────── themes ─────────
const THEMES = {
  midnight: { name: "Midnight", accent: "#4f7cff", bg: "#0c0d12", dark: true },
  violet:   { name: "Violet",   accent: "#8b5cf6", bg: "#0e0c14", dark: true },
  teal:     { name: "Teal",     accent: "#14b8a6", bg: "#0a1012", dark: true },
  ember:    { name: "Ember",    accent: "#f97316", bg: "#110d0b", dark: true },
  graphite: { name: "Graphite", accent: "#a1a1aa", bg: "#0b0b0c", dark: true, ink: "#0b0b0c" },
  day:      { name: "Day",      accent: "#2f6bff", bg: "#f3f4f7" },
  lilac:    { name: "Lilac",    accent: "#7c5cff", bg: "#f5f3fb" },
  sage:     { name: "Sage",     accent: "#16a34a", bg: "#f2f6f3" },
};
function applyTheme(key) {
  const t = THEMES[key] || THEMES.midnight;
  const r = document.documentElement.style;
  r.setProperty("--accent", t.accent); r.setProperty("--accent-2", t.accent); r.setProperty("--bg", t.bg);
  r.setProperty("--c1", t.accent); r.setProperty("--c2", t.accent); r.setProperty("--c3", t.accent);
  r.setProperty("--on-accent", t.ink || "#fff");
  document.documentElement.dataset.theme = THEMES[key] ? key : "midnight";
  document.documentElement.classList.toggle("dark", !!t.dark); window.desktop?.theme?.(!!t.dark); // the window's title bar follows
  document.querySelector('meta[name="theme-color"]').content = t.bg;
  window.Capacitor?.Plugins?.SystemBars?.setStyle?.({ style: t.dark ? "DARK" : "LIGHT" }).catch?.(() => {}); // white or dark clock and icons
  document.querySelectorAll(".theme-swatch").forEach((s) => s.classList.toggle("active", s.dataset.key === key));
}
$("themes").innerHTML = Object.entries(THEMES).map(([k, t], i) =>
  `<button class="theme-swatch" data-key="${k}" style="background:${t.bg};--sw:${t.accent};--i:${i}" aria-label="${t.name}"><span>${t.name}</span></button>`).join("");
$("themes").addEventListener("click", (e) => {
  const b = e.target.closest(".theme-swatch"); if (!b) return;
  haptic("tick"); const r = b.getBoundingClientRect(), st = document.documentElement.style;
  st.setProperty("--vx", `${r.left + r.width / 2}px`); st.setProperty("--vy", `${r.top + r.height / 2}px`);
  if (document.startViewTransition && !reduced()) document.startViewTransition(() => applyTheme(b.dataset.key));
  else applyTheme(b.dataset.key);
  // one theme for the whole app
  for (const k of Object.keys(localStorage)) if (k.startsWith("menuli.theme.v3.")) localStorage.removeItem(k);
  localStorage.setItem("menuli.theme.v3", b.dataset.key);
});
const myTheme = () => localStorage.getItem(lk("menuli.theme.v3")) || localStorage.getItem("menuli.theme.v3") || defaultTheme;
applyTheme(myTheme());
// ───────── entry / PIN ─────────
let me = null;      // "a" | "b"
let other = null;
let joining = false; // signing in with a link: wait until this device is in the chat

// The sign-in screen names nobody: a link opens a friend's chat, a password opens the first one.
let link = parseLink(location.hash);
function renderEntry(mode) {
  mode ||= link ? "join" : "start";
  $("tagline").textContent = mode === "join" ? `${FIRST.a.name} invited you to chat` : "Private chat";
  for (const [id, m] of [["joinCard", "join"], ["startCard", "start"], ["pinForm", "pin"]]) $(id).classList.toggle("hidden", m !== mode);
  $("joinApps").classList.toggle("hidden", !!window.desktop || !!window.Capacitor?.isNativePlatform?.());
  $("joinErr").textContent = $("startErr").textContent = $("pinError").textContent = "";
  if (mode === "pin") { $("pinInput").value = ""; drawDots(); $("pinInput").focus(); }
}
addEventListener("hashchange", () => { const l = parseLink(location.hash); if (l && !acct) { link = l; renderEntry(); } else if (l) dropLink(); });
function dropLink() { link = null; if (/^#i=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); }
$("startForm").addEventListener("submit", (e) => {
  e.preventDefault(); link = parseLink($("linkInput").value);
  if (!link) return (($("startErr").textContent = "That doesn't look like a sign-in link. Paste the whole thing."), shake($("linkInput")));
  $("linkInput").value = ""; renderEntry();
});
$("joinBack").addEventListener("click", () => { dropLink(); renderEntry(); });
$("joinCopy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(`https://kishararansara.github.io/menuli/#i=${link.token}.${link.cid}.${link.phrase}`); toast("Link copied. Paste it in the app"); } catch { toast("Couldn't copy the link"); } });
$("joinGo").addEventListener("click", async () => {
  const b = $("joinGo"); b.disabled = true; b.classList.add("loading"); $("joinErr").textContent = "";
  await fbLoaded; joining = true;
  try { await joinWithLink(link, { auth, db, fa, fs, deriveKey, unseal, idb }); dropLink(); joining = false; enter(auth.currentUser); }
  catch (err) { console.warn(err); joining = false; $("joinErr").textContent = joinWhy(err); shake($("joinGo")); }
  finally { b.disabled = false; b.classList.remove("loading"); }
});
$("pinOpen").addEventListener("click", () => renderEntry("pin"));
renderEntry();
const drawDots = () => { $("pinDots").innerHTML = "<i></i>".repeat($("pinInput").value.length); };
$("pinInput").addEventListener("input", drawDots);
$("pinBack").addEventListener("click", () => renderEntry());
$("pinForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pin = $("pinInput").value.trim();
  if (!pin) return;
  $("pinGo").disabled = true; $("pinError").textContent = "";
  $("pinGo").classList.add("loading");
  try {
    await fbLoaded;
    // no names here, so try the owner's login first and then the other one
    try { await signInWithEmailAndPassword(auth, FIRST.a.email, pinToPassword(pin)); }
    catch (err) { if (!/invalid|wrong|not-found/.test(err.code || "")) throw err; await signInWithEmailAndPassword(auth, FIRST.b.email, pinToPassword(pin)); }
  } catch (err) {
    $("pinError").textContent = err.code === "auth/too-many-requests"
      ? "Too many tries. Wait a bit and try again."
      : /network/.test(err.code || "") ? "No connection. Check your internet and try again."
      : "That password didn't work.";
    $("pinInput").value = ""; drawDots();
    shake($("pinForm"));
    
  } finally { $("pinGo").disabled = false; $("pinGo").classList.remove("loading"); }
});

const FB = "https://www.gstatic.com/firebasejs/13.5.0";
const { initializeApp } = await import(`${FB}/firebase-app.js`);
const win = window.desktop ? { ...await import("./desktop.js"), ...await import("./desktop-mouse.js") } : null; // the Windows app only. No waiting further down: signing in may start any moment from there
const fa = await import(`${FB}/firebase-auth.js`), fs = await import(`${FB}/firebase-firestore.js`);
const { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, setPersistence, browserLocalPersistence } = fa;
const {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, addDoc, updateDoc, setDoc, deleteDoc, onSnapshot, query, orderBy,
  limitToLast, endBefore, serverTimestamp, deleteField, FieldPath, getCountFromServer, getDocFromServer, Timestamp,
  where, limit, getDocs,
} = fs;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
await setPersistence(auth, browserLocalPersistence);
let db;
try {
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch {
  db = initializeFirestore(app, {});
}

fbReady();

// ───────── state ─────────
const col = (n) => (cid ? collection(db, "chats", cid, n) : collection(db, n));
const at = (...p) => (cid ? doc(db, "chats", cid, ...p) : doc(db, ...p));
let stateRef = at("meta", "state");
let state = { nicknames: {}, days: {}, seen: {} };
let messages = [];
let rawMessages = [];
let unsub = [];
let firstLoad = true;
// pings that are events (calls, games, calendar…), not a nudge
const sysPing = (m) => m.type === "ping" && !!(m.call || m.game || m.ttl || m.watch || m.cal || m.play);
const nameOf = (k) => people[k]?.name || k;
const nickOf = (k) => state.nicknames?.[k] || nameOf(k); // nickname *for* k (set by the other person)

onAuthStateChanged(auth, (user) => { if (!joining) enter(user); });

// Signed in: the owner sees the list of chats; everyone else goes straight into their only chat.
function enter(user) {
  const had = !!acct || !!user;
  leaveChat(!user); home?.stop(); // drafts are only thrown away when this device is locked
  const mail = (user?.email || "").toLowerCase(), guest = guestChat(mail);
  acct = mail === FIRST.a.email.toLowerCase() ? { owner: true, cid: null } : mail === FIRST.b.email.toLowerCase() ? { owner: false, cid: null } : guest ? { owner: false, cid: guest } : null;
  document.documentElement.classList.remove("booting");
  document.documentElement.classList.toggle("owner", !!acct?.owner);
  document.documentElement.classList.toggle("guest", !!guest);
  brand.who(!acct ? null : guest ? "guest" : "us"); // "Menuli" for the first two, "Nook" for everyone else
  if (acct) CR?.brand?.({ menuli: !guest })?.catch(() => {}); // the home screen follows when the app is next left
  if (!acct) {
    localStorage.removeItem("menuli.last");
    if (user) signOut(auth);
    show("entry"); if (had) renderEntry(); // just finished loading: keep a half-typed password on screen
    return;
  }
  if (link) { dropLink(); toast("You're already signed in on this device"); }
  localStorage.setItem("menuli.last", acct.owner ? "a" : "b");
  if (acct.owner) { home = homeList(); home.start(); showHome(); initPush(); setTimeout(() => checkUpdate(false), 4000); setTimeout(syncRunner, 3000); }
  else openChat(acct.cid);
  pickUp();
}
const show = (id) => { const from = ["entry", "home", "chat"].find((k) => !$(k).classList.contains("hidden")); if (from !== id) document.documentElement.dataset.from = from || ""; for (const k of ["entry", "home", "chat"]) $(k).classList.toggle("hidden", k !== id); const bar = $("updateBar"), slot = $(id === "home" ? "homeBars" : "chatBars"); if (bar.parentNode !== slot) slot.append(bar); desk?.show(id); };
// not while something is still being sent (it would end up in the wrong chat) or during a call
function canLeave() {
  if (call) { toast("Hang up first"); return false; }
  if (jobs > 0) { toast("Still sending. One moment…"); return false; }
  return true;
}
const rowFace = (id) => $("homeList").querySelector(`[data-chat="${id || "main"}"] .avatar`);
let goneT = 0, holdView = false; // the chat keeps its messages on screen while it slides away, then they're dropped
const dropGone = () => { if (goneT) { clearTimeout(goneT); goneT = 0; if (!me) $("messages").replaceChildren(); } };
function showHome() {
  const was = me && !desk && !$("chat").classList.contains("hidden") ? { id: cid, face: $("otherAvatar").getBoundingClientRect(), sub: $("otherSub").textContent } : null;
  holdView = !!was && !reduced(); leaveChat(); holdView = false; applyTheme(myTheme());
  if (was && !reduced()) { $("otherSub").textContent = was.sub; goneT = setTimeout(dropGone, 650); }
  show("home"); home.opened(""); if (was) { home.flush(); travel("face", was.face, rowFace(was.id), { hide: $("otherAvatar") }); }
  loadAvatars(); $("meName").textContent = people.a.name; $("meAvatar").className = "avatar big p-a"; $("meAvatar").dataset.av = "a"; delete $("meAvatar").dataset.src; paintAvatars();
}
const visits = { list: [], at: -1 }; // the chats you were in, for the mouse's back and forward buttons
function openChat(id) {
  const face = !desk && !$("home").classList.contains("hidden") && rowFace(id)?.getBoundingClientRect();
  dropGone(); leaveChat();
  cid = id; stateRef = at("meta", "state");
  me = acct.owner ? "a" : "b"; other = me === "a" ? "b" : "a";
  const c = home?.info(id || "main");
  Object.assign(people.b, id ? { name: c?.name || localStorage.getItem(lk("menuli.name")) || "Friend", emoji: c?.emoji || localStorage.getItem(lk("menuli.emoji")) || "🙂" } : FIRST.b);
  desk?.who(friendColor(id));
  loadAvatars(); applyTheme(myTheme());
  show("chat");
  const v = visits; if (v.list[v.at] !== (id || "main")) { v.list = [...v.list.slice(0, v.at + 1), id || "main"].slice(-30); v.at = v.list.length - 1; }
  firstLoad = true; openedAt = Date.now() + clockSkew;
  home?.opened(id || "main"); chatSeen();
  if (id && !acct.owner) unsub.push(onSnapshot(doc(db, "chats", id), (s) => {
    const v = s.data(); if (!v) return;
    localStorage.setItem(lk("menuli.name"), v.name || ""); localStorage.setItem(lk("menuli.emoji"), v.emoji || "");
    renamed(v);
  }, denied));
  startChat(); if (face) travel("face", face, $("otherAvatar"), { hide: rowFace(id) });
}
function renamed(v) { if (!me || (people.b.name === v.name && people.b.emoji === v.emoji)) return; people.b.name = v.name; people.b.emoji = v.emoji; paintPeople(); renderMessages(); }
// the owner signed this device out (or the link never finished): lock up and forget the key
function denied(e) {
  if (e?.code !== "permission-denied" || !acct?.cid || joining) return;
  const salt = e2eSalt; if (salt) idb("readwrite", (st) => st.delete("k:" + salt)).catch(() => {});
  brSend({ clear: true }); CR?.forget().catch(() => {}); fcm = null; signOut(auth).then(() => toast("You've been signed out. Ask for a new sign-in link"));
}
function leaveChat(lock) {
  if (me) {
    stopTyping(); flushDraft(); clearInterval(beat); clearTimeout(nickT);
    if (rec) stopRec(false);
    closeCamera();
  }
  epoch++;
  unsub.forEach((u) => u()); unsub = [];
  if (me) forgetAll(lock); else if (lock) { dropPhotos(); info.forget(true); }
  if (lock) for (const k of Object.keys(localStorage)) if (/^menuli\.(draft|name|emoji|avatars)/.test(k)) localStorage.removeItem(k);
  me = other = null; cid = null;
}
let home = null, listMade = null, fcm = null, answerId = null;
// the Windows app's side-by-side layout; null everywhere else
const desk = win && win.desktopUi({ $, ic, esc, toast, openSide: (o) => openSide(o), me: () => me, owner: () => !!acct?.owner, paintAvatars: () => paintAvatars(), closeSections: () => { for (const id of ["gameClose", "playClose", "hubClose", "calClose"]) $(id).click(); if (!$("ytScreen").classList.contains("hidden")) closeYt(); } });
// the profile card and "Photos, files and links"
const info = infoUi({
  $, ic, esc, toast, openSide: (o) => openSide(o), me: () => me, paintAvatars, safeMedia: (u) => safeMedia(u), openFile: (m) => openFile(m), size: (n) => fmtSize(n), visible: (l) => visible(l),
  messages: () => messages, full: () => rawMessages.length >= 400, who: (m) => (m.from === me ? "You" : nickOf(m.from)),
  head: () => ({ who: other, name: nickOf(other), real: people[other].name, sub: $("otherSub").textContent, manage: acct.owner && !!cid }),
  beside: () => !!desk && matchMedia("(min-width: 1180px)").matches, opened: () => refreshCount(),
  photoUrl: (m) => imgUrls.get(m.id), photoBlob: (m) => photoBlob(m), view: (m, el) => viewPhoto(m, el),
  bigAvatar: (el) => { const u = safeAv(avatars[other]); if (u) openLb(u.replace(/\/upload\/c_fill[^/]*\//, "/upload/c_limit,w_1200,q_auto,f_auto/"), "image", el); },
  older: async (from) => {
    const before = from || rawMessages[0]?.createdAt; if (!before) return { list: [], cursor: null, more: false };
    const snap = await getDocs(query(col("messages"), orderBy("createdAt"), endBefore(before), limitToLast(300)));
    const raw = snap.docs.map((d) => ({ id: d.id, ...d.data() })); await decryptAll(raw);
    return { list: visible(raw).map(withPlain), cursor: raw[0]?.createdAt || before, more: raw.length === 300 };
  },
});
$("accessBtn").addEventListener("click", () => { if (cid) home.options(cid); });
// Windows, a friend's phone-less list: their one chat, as a row
function paintOnly() {
  if (!desk || !me || acct.owner) return;
  const m = messages[messages.length - 1], d = m && new Date(msOf(m) || Date.now()), seen = state.seen?.[other]?.toDate?.();
  let line = "Say hi";
  if (m) line = m.call ? (m.call.status === "missed" ? "📞 Missed call" : "📞 Call") : m.play ? "🎮 " + playLine(m) : m.game ? "♟️ " + gameLine(m) : m.ttl ? "Changed disappearing messages" : m.watch ? "📺 Watch together" : m.cal ? "📅 Added a date" : (m.from === me ? "You: " : "") + (noteText(m) || "Message");
  desk.row({ who: other, name: nickOf(other), line, typing: typingOn, online: !!seen && nowSrv() - seen.getTime() < 120_000,
    when: !d ? "" : d.toDateString() === new Date().toDateString() ? timeStr(d) : d.toLocaleDateString([], { month: "short", day: "numeric" }) });
}
const homeList = () => (listMade ||= chatList({
  $, esc, ic, toast, db, fs, seal, unseal, deriveKey, idb, b64, safeAv, first: FIRST.b, now: nowSrv, fmt, playTone, stopTone, openSheet, closeSheet, canLeave,
  openId: () => (me ? cid || "main" : ""), side: !!desk, painted: () => desk?.filter(), inCall: () => !!call,
  open: (id) => { if (desk && me && (cid || "main") === id) return $("textInput").focus(); if (canLeave()) openChat(id === "main" ? null : id); },
  answer: (id) => { answerId = id; }, notify: osNotify,
  gone: (id) => { if (me && cid === id && canLeave()) showHome(); },
  renamed: (id, c) => { if (me && cid === id) renamed(c); },
  ring: ringPhone, ringStop, onScreen,
  pushToken: (st, ref) => { if (fcm && st.tokens?.a !== fcm) setDoc(ref, { tokens: { a: fcm } }, { merge: true }).catch(() => {}); },
}));
$("backBtn").addEventListener("click", () => { if (canLeave()) showHome(); });
$("homeSet").addEventListener("click", () => openSide(true));

function startChat() {
  if (!acct.owner) { initPush(); setTimeout(() => checkUpdate(false), 4000); setTimeout(syncRunner, 3000); }
  const ep = epoch; // decrypting is slow: results that arrive after this chat closed are thrown away
  paintPeople();
  renderHeader(); restoreDraft();

  unsub.push(onSnapshot(stateRef, { includeMetadataChanges: true }, (snap) => {
    state = { nicknames: {}, days: {}, seen: {}, ...(snap.data() || {}) };
    // typing and "last seen" change this document every few seconds: only redo what changed
    if (sliceChanged("av", state.avatars)) { saveAvatars(state.avatars || {}); paintAvatars(); }
    // how far this device's clock is from Firebase's, from our own "last seen" write (before the call check, so a fresh ring isn't judged by a wrong clock)
    const sv = state.seen?.[me]?.toMillis?.();
    if (sv && seenSentAt && !snap.metadata?.hasPendingWrites && !snap.metadata?.fromCache && sv !== skewFrom) { skewFrom = sv; clockSkew = sv - seenSentAt - 80; seenSentAt = 0; try { localStorage.setItem("menuli.skew", String(clockSkew)); } catch {} }
    if (!stateIn) { stateIn = true; if (messages.length && placeLine()) { renderMessages(); showLine(); } setTimeout(markRead, 400); }
    else if (newLine && !snap.metadata?.fromCache && (state.read?.[me] || 0) > readSent) { const l = messages.find((m) => m.id === newLine.id); if (l && state.read[me] >= msOf(l)) dropLine(); } // read on another device
    onCallState(state.call);
    e2eSync(!snap.metadata?.fromCache);
    renderHeader();
    if (sliceChanged("days", state.days)) renderStreak();
    const nk = JSON.stringify(state.nicknames || {});
    if (nk !== renderMessages.nk) { renderMessages.nk = nk; renderMessages(); }
    onTypingState(state.typing?.[other] ?? null);
    const rd = state.read?.[other] || 0, st = JSON.stringify(state.stars?.[me] || {});
    if (rd !== renderMessages.rd || st !== renderMessages.st) { renderMessages.rd = rd; renderMessages.st = st; renderMessages(); }
    if (sliceChanged("pins", state.pins)) renderPins();
    if (sliceChanged("game", [state.game, state.nicknames])) onGameState();
    if (sliceChanged("ttl", state.disappear)) renderDisappear();
    if (sliceChanged("watch", state.watch)) onWatchState();
    if (sliceChanged("cal", state.cal)) calSync();
    if (sliceChanged("play", [state.play, state.nicknames])) playSync();
  }, denied));

  const q = query(col("messages"), orderBy("createdAt"), limitToLast(400));
  let chain = Promise.resolve();
  unsub.push(onSnapshot(q, (snap) => {
    const added = firstLoad ? [] : snap.docChanges().filter((ch) => ch.type === "added").map((ch) => ({ id: ch.doc.id, ...ch.doc.data() }));
    const raw = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
    // decrypting is async, so handle snapshots one after another
    chain = chain.then(async () => {
      if (ep !== epoch) return;
      await decryptAll(raw.concat(added));
      if (ep !== epoch) return;
      // when a message is unsent, an older one moves into the newest 400: that one isn't new
      const newest = Math.max(0, ...rawMessages.filter((m) => m.from === other).map(msOf));
      rawMessages = raw; pruneCaches(raw);
      messages = visible(raw).map(withPlain);
      added.map(withPlain).forEach((m) => {
        if (m.from !== other || msOf(m) <= newest) return;
        if (!pinned) missed++;
        hideTyping(false);
        if (m.type === "ping" && !sysPing(m)) nudge();
        notifyIncoming(m);
      });
      const moved = placeLine();
      renderMessages(firstLoad); info.paint(); if (moved) showLine();
      firstLoad = false; paintToBottom();
      setTimeout(markRead, 400); renderPins(); // after the new message has painted
      setTimeout(sweepExpired, 1500);
    }).catch((e) => console.warn(e));
  }, denied));

  loadQuestion(); unsub.push(() => qUnsub?.()); // once here: loadQuestion runs again on every day change and key load
  heartbeat();
  refreshCount();
  const st = setTimeout(sweepOldExpired, 20_000); unsub.push(() => clearTimeout(st));
}
function paintPeople() {  $("meAvatar").textContent = people[me].emoji;
  $("otherAvatar").textContent = people[other].emoji;
  $("meAvatar").className = `avatar big p-${me}`; $("otherAvatar").className = `avatar p-${other}`;
  $("meAvatar").dataset.av = me; $("otherAvatar").dataset.av = other;
  paintAvatars();
  $("meName").textContent = people[me].name;
  document.querySelectorAll(".other-real").forEach((s) => (s.textContent = people[other].name));
}
// last JSON of each part of meta/state that the screen shows
const slices = new Map();
function sliceChanged(k, v) { const j = JSON.stringify(v ?? null); if (slices.get(k) === j) return false; slices.set(k, j); return true; }
// forget what no longer needs to be in memory: messages that left the newest 400, and photos far off screen
function pruneCaches(raw) {
  const ids = new Set(raw.map((m) => m.id));
  for (const id of plain.keys()) if (!ids.has(id)) plain.delete(id);
  for (const id of seenIds) if (!ids.has(id)) seenIds.delete(id);
  for (const [id, u] of voiceUrls) if (!ids.has(id) && playing?.id !== id) { URL.revokeObjectURL(u); voiceUrls.delete(id); }
  for (const [id, u] of imgUrls) if (!ids.has(id) || (imgUrls.size > 60 && !nodeCache.has(id))) { URL.revokeObjectURL(u); imgUrls.delete(id); }
}
// locking: nothing decrypted stays behind in memory or on screen
function forgetAll(lock) {
  // locking: drop the key from memory (it loads again from this device after the next sign-in) and the unsent draft
  info.forget(!!lock); emo.close(); shots.close(); newLine = null; stateIn = false;
  e2eKey = null; e2eSalt = null; e2eLoading = null;
  plain.clear(); seenIds.clear(); nodeCache.clear(); sepCache.clear(); slices.clear();
  if (lock) dropPhotos(); else { dropBig(); while (imgUrls.size > 30) { const [k, u] = imgUrls.entries().next().value; URL.revokeObjectURL(u); imgUrls.delete(k); } } // going back to the list keeps the small ones, so the chat is there at once next time
  for (const u of voiceUrls.values()) URL.revokeObjectURL(u); voiceUrls.clear();
  messages = []; rawMessages = []; shown = WINDOW;
  sealObs.disconnect(); nearObs.disconnect(); if (!holdView) $("messages").replaceChildren();
  try { player.pause(); player.removeAttribute("src"); } catch {}
  playing = null; wPlain = { e: null, vid: null, title: "", q: [], music: false }; calPlain.clear(); $("calScreen").classList.add("hidden"); $("calBar").classList.add("hidden");
  playS = null; playE = null; playId = null; playP = {}; playUi = {}; playHtml = ""; playPrev = null; drawStrokes = []; clearTimeout(resolveT);
  for (const id of ["playScreen", "hubScreen", "playBar"]) $(id).classList.add("hidden");
  if (yt) closeWatchPlayer();
  closeYt(); ytInfo.clear(); ytChans.clear(); ytCache.clear();
  // everything the next chat must not inherit
  state = { nicknames: {}, days: {}, seen: {} };
  Object.assign(renderMessages, { nk: undefined, rd: undefined, st: undefined });
  clearTimeout(typingTimer); typingOn = false; prevTyping = undefined; typingSentAt = 0; readSent = 0; seenSentAt = 0;
  pinned = true; missed = 0; e2eLater = false; calView = calSel = null; gameSel = gameSeen = gamePending = null; watchSeen = null; watchHidden = false; onceOpen = null;
  replying = editing = null; ta.value = ""; autosize(); syncSend(); closeSearch(); closeSheet(); closeReact(); closeLb(); hideE2e(); openSide(false);
  for (const id of ["replyBar", "pinBar", "gameBar", "watchBar", "questionCard", "gameScreen", "attachMenu", "promo", "uploadBar"]) $(id).classList.add("hidden");
  for (const id of ["qAnswers", "pingInfo", "statMsgs", "otherSub", "pinText", "watchBarText", "gameBarText", "playBarText", "playBody"]) $(id).textContent = "";
  $("qInput").value = $("nickOther").value = ""; delete $("streakCount").dataset.n;
}
const refreshCount = () => { const ep = epoch; getCountFromServer(col("messages")).then((c) => { if (ep === epoch) $("statMsgs").textContent = c.data().count; }).catch(() => {}); };

// presence: write "last seen" while the app is open and visible
let beat, seenSentAt = 0, skewFrom = 0, clockSkew = Number(localStorage.getItem("menuli.skew")) || 0; // last known, until this launch measures it
function heartbeat() {
  clearInterval(beat);
  const ping = () => { if (me && document.visibilityState === "visible") { seenSentAt = Date.now(); setDoc(stateRef, { seen: { [me]: serverTimestamp() } }, { merge: true }).catch(() => {}); } };
  ping(); beat = setInterval(ping, 60_000);
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && me) { setDoc(stateRef, { seen: { [me]: serverTimestamp() } }, { merge: true }).catch(() => {}); } });
setInterval(() => me && renderHeader(), 30_000);

function renderHeader() {
  if (!me) return;
  $("otherName").textContent = nickOf(other);
  $("textInput").placeholder = `Message ${nickOf(other)}`;
  const seen = state.seen?.[other]?.toDate?.();
  $("otherSub").textContent = typingOn ? "typing…" : seen ? ago(seen) : (nickOf(other) !== people[other].name ? people[other].name : "");
  $("otherSub").classList.toggle("is-typing", typingOn);
  $("otherAvatar").classList.toggle("online", !!seen && nowSrv() - seen.getTime() < 120_000);
  $("nickMe").textContent = state.nicknames?.[me] || "—";
  if (document.activeElement !== $("nickOther")) $("nickOther").value = state.nicknames?.[other] || "";
  paintOnly(); info.paint(); paintMute();
}

// ───────── streak ─────────
function streakInfo() {
  const days = state.days || {};
  const both = (k) => days[k]?.a && days[k]?.b;
  const today = new Date();
  let start = today, pending = false;
  if (!both(dayKey(today))) { start = shiftDay(today, -1); pending = true; }
  let n = 0;
  for (let d = start; both(dayKey(d)); d = shiftDay(d, -1)) n++;
  // best streak ever
  const keys = Object.keys(days).filter(both).sort();
  let best = 0, run = 0, prev = null;
  for (const k of keys) {
    const d = new Date(+k.slice(1, 5), +k.slice(5, 7) - 1, +k.slice(7, 9));
    run = prev && dayKey(shiftDay(prev, 1)) === k ? run + 1 : 1;
    best = Math.max(best, run); prev = d;
  }
  return { n, pending: pending && n > 0, best: Math.max(best, n) };
}
function renderStreak() {
  const { n, pending, best } = streakInfo();
  const prevN = $("streakCount").dataset.n;
  roll($("streakCount"), n); $("streakCount").dataset.n = n;
  $("streak").className = `streak ${n ? "alive" : "dead"} ${pending ? "pending" : ""}`;
  if (prevN !== undefined && prevN !== String(n)) { cheer($("streak")); if (n > +prevN) haptic("yes"); }
  const today = state.days?.[dayKey()] || {};
  $("streak").title = pending
    ? `${n}-day streak! Keep it alive today: ${today[me] ? "" : "you"}${!today[me] && !today[other] ? " and " : ""}${today[other] ? "" : nickOf(other)} still need to send something.`
    : n ? `${n}-day streak 🔥 You both messaged today.` : "Start a streak: both send a message today.";
  $("statBest").textContent = best; $("infoStreak").textContent = $("streak").title;
}
// run something later, but only if this chat is still the open one
const here = (fn) => { const ep = epoch; return () => { if (ep === epoch) return fn(); }; };
async function markToday() {
  const k = dayKey(), ref = stateRef, who = me;
  if (state.days?.[k]?.[me]) return;
  await updateDoc(ref, new FieldPath("days", k, who), true).catch(() =>
    setDoc(ref, { days: { [k]: { [who]: true } } }, { merge: true }));
}

// ───────── typing + seen ─────────
// typing: meta/state.typing[me] gets a fresh value every few seconds while you
// type and is removed when you stop or send. The other side shows "typing…"
// whenever that value changes, and hides it after 6s without a change.
// seen: meta/state.read[me] = time of the newest message you've had on screen.
const KIND_LABEL = { image: "📷 Photo", video: "🎥 Video", audio: "🎤 Voice message", file: "📄 File" };
const msOf = (m) => m.createdAt?.toDate?.().getTime() || Date.now();
const receiptEl = document.createElement("div"); receiptEl.className = "receipt";
const typingEl = document.createElement("div"); typingEl.className = "msg typing-row";
typingEl.innerHTML = `<div class="bubble typing-bubble" aria-label="typing"><i></i><i></i><i></i></div>`;
let typingOn = false, typingTimer = null, prevTyping, typingSentAt = 0, readSent = 0;
function onTypingState(v) {
  if (prevTyping === undefined) { prevTyping = v; return; } // what was there before we opened the app doesn't count
  if (v === prevTyping) return;
  prevTyping = v;
  if (v) { const was = typingOn; typingOn = true; stop(typingEl); clearTimeout(typingTimer); typingTimer = setTimeout(() => hideTyping(), 6000); if (!was) { renderHeader(); renderMessages(); } }
  else hideTyping();
}
function hideTyping(render = true) {
  clearTimeout(typingTimer); if (!typingOn) return;
  typingOn = false; renderHeader(); if (!render) return;
  if (!typingEl.isConnected || reduced()) return renderMessages();
  move(typingEl, { scale: .5, opacity: 0 }, { preset: "press", hold: true }).then(() => { stop(typingEl); if (!typingOn && me) renderMessages(); });
}
function sendTyping() {
  if (!me) return;
  if (!ta.value.trim()) return stopTyping();
  if (Date.now() - typingSentAt < 3000) return;
  typingSentAt = Date.now();
  setDoc(stateRef, { typing: { [me]: typingSentAt } }, { merge: true }).catch(() => {});
}
function stopTyping() {
  if (!typingSentAt || !me) return;
  typingSentAt = 0;
  setDoc(stateRef, { typing: { [me]: deleteField() } }, { merge: true }).catch(() => {});
}
function markRead() {
  if (!me || !stateIn || !messages.length || document.visibilityState !== "visible" || (native && !appActive)) return;
  let t = 0;
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i].from === other) { t = msOf(messages[i]); break; }
  if (!t || t <= Math.max(readSent, state.read?.[me] || 0)) return;
  readSent = t;
  // a short log of when you read up to which message, for "Message info"
  const prevLog = state.readLog?.[me];
  const log = [...(Array.isArray(prevLog) ? prevLog : []), { t, at: Date.now() }].slice(-40);
  setDoc(stateRef, { read: { [me]: t }, readLog: { [me]: log } }, { merge: true }).catch(() => {});
}
document.addEventListener("visibilitychange", () => setTimeout(markRead, 300));
addEventListener("focus", () => setTimeout(markRead, 300));

// ───────── messages ─────────
const nodeCache = new Map();
const seenIds = new Set();
let forceScroll = false;
let boxSize = "";
let pinned = true; // is the view stuck to the newest message?
let missed = 0; // new messages that came in while you were scrolled up
let trimT = 0;
function paintToBottom() {
  clearTimeout(trimT); if (pinned && shown > WINDOW * 1.5 && !newLine) trimT = setTimeout(here(() => { if (!pinned || newLine || document.visibilityState !== "visible") return; shown = WINDOW; renderMessages(false, true); $("messages").scrollTop = $("messages").scrollHeight; }), 2500);
  $("toBottom").classList.toggle("show", !pinned);
  if (pinned) missed = 0;
  roll($("toBottomCount"), missed ? (missed > 99 ? "99+" : missed) : "");
  $("toBottom").classList.toggle("has-count", !!missed);
}
$("messages").addEventListener("scroll", () => {
  const b = $("messages"), was = pinned;
  if (desk && boxSize !== b.clientWidth + "x" + b.clientHeight) return; // moved by the window changing size, not by you
  pinned = b.scrollHeight - b.scrollTop - b.clientHeight < 140;
  if (was !== pinned) paintToBottom();
}, { passive: true });
// Windows: resizing the window re-wraps the messages; stay on the newest one
if (desk) new ResizeObserver(() => { const b = $("messages"); boxSize = b.clientWidth + "x" + b.clientHeight; if (pinned) b.scrollTop = b.scrollHeight; }).observe($("messages"));
$("toBottom").addEventListener("click", () => {
  const b = $("messages");
  if (messages.length > shown) { shown = WINDOW; renderMessages(false, true); }
  b.scrollTo({ top: b.scrollHeight, behavior: reduced() ? "auto" : "smooth" });
  pinned = true; paintToBottom();
});
// Images arrive after layout; keep the newest message in view if we were at the bottom.
$("messages").addEventListener("load", (e) => {
  if (e.target.dataset?.fade) e.target.classList.add("ready"); // no inline onload: the page has a CSP
  if (pinned) $("messages").scrollTop = $("messages").scrollHeight;
}, true);
// the "3 new messages" line: above the first message that came in since you last looked
let newLine = null, stateIn = false, openedAt = 0; // { id, n }
const away = () => document.visibilityState !== "visible" || (native && !appActive);
const newEl = document.createElement("div"); newEl.className = "day-sep new-sep";
function placeLine() {
  const read = state.read?.[me]; if (!stateIn || !me || !read) return false;
  const since = Math.max(readSent, read), out = away(), was = newLine?.id;
  const from = newLine ? messages.findIndex((m) => m.id === newLine.id) : messages.findIndex((m) => m.from === other && !m.ttl && msOf(m) > since && (out || msOf(m) < openedAt));
  if (from < 0) { newLine = null; return !!was; }
  if (newLine && !out && Date.now() - openedAt > 15_000) return false; // what comes in while you watch isn't "new"
  newLine = { id: messages[from].id, n: Math.max(newLine?.n || 0, messages.slice(from).filter((m) => m.from === other && !m.ttl && (out || msOf(m) < openedAt)).length) };
  newEl.textContent = newLine.n === 1 ? "1 new message" : `${newLine.n} new messages`;
  return was !== newLine.id;
}
// open the chat at the line when the new messages don't fit on the screen
function showLine() {
  const el = newLine && nodeCache.get(newLine.id), b = $("messages"); if (!el || !newEl.isConnected) return;
  const top = newEl.getBoundingClientRect().top - b.getBoundingClientRect().top - (parseFloat(getComputedStyle(b).scrollPaddingTop) || 0);
  if (top < 0) { b.scrollTo({ top: b.scrollTop + top - 8, behavior: "auto" }); pinned = false; missed = newLine.n; paintToBottom(); }
}
const dropLine = () => { if (newLine) { newLine = null; newEl.remove(); } };
document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible") dropLine(); });
const GROUP_GAP = 5 * 60 * 1000;
// Only the newest messages are in the page; scrolling to the top brings in more.
// Keeping the page small is what keeps scrolling and updates smooth on phones.
const WINDOW = 80;
let shown = WINDOW;
const sepCache = new Map();
$("messages").addEventListener("scroll", () => {
  const b = $("messages");
  if (b.scrollTop < 300 && shown < messages.length && !renderMessages.busy) {
    renderMessages.busy = true;
    requestAnimationFrame(() => {
      const before = b.scrollHeight - b.scrollTop;
      shown = Math.min(messages.length, shown + WINDOW);
      renderMessages(false, true);
      b.scrollTop = b.scrollHeight - before; // keep your place
      renderMessages.busy = false;
    });
  }
}, { passive: true });
function renderMessages(jump = false, older = false) {
  const box = $("messages");
  if (!messages.length) {
    box.innerHTML = `<div class="empty"><div class="empty-icon">${ic("message")}</div>No messages yet.<br>Say hi to ${esc(nickOf(other))}!</div>`;
    return;
  }
  if (jump) shown = WINDOW;
  if (newLine) { const i = messages.findIndex((m) => m.id === newLine.id); if (i < 0) newLine = null; else shown = Math.max(shown, messages.length - i + 5); }
  const want = [];
  const used = new Set();
  const when = (m) => m.createdAt?.toDate?.() || new Date();
  const joins = (x, y) => x && y && x.type !== "ping" && y.type !== "ping" && x.from === y.from &&
    when(x).toDateString() === when(y).toDateString() && Math.abs(when(y) - when(x)) < GROUP_GAP;
  const start = Math.max(0, messages.length - shown);
  let lastDay = start > 0 ? when(messages[start - 1]).toDateString() : null;
  let fresh = 0;
  for (let i = start; i < messages.length; i++) {
    const m = messages[i];
    const d = when(m);
    const dl = d.toDateString();
    if (dl !== lastDay) {
      const label = dayLabel(d);
      let sep = sepCache.get(dl);
      if (!sep || sep.textContent !== label) { sep = document.createElement("div"); sep.className = "day-sep"; sep.textContent = label; sepCache.set(dl, sep); }
      want.push(sep); lastDay = dl;
    }
    const first = !joins(messages[i - 1], m);
    const last = !joins(m, messages[i + 1]);
    const sig = JSON.stringify([m.text, m.media, m.reactions, first, last, nickOf(m.from), m.createdAt?.seconds, m.pending, m.replyTo, nickOf(m.replyTo?.from), m.locked, !!state.stars?.[me]?.[m.id], m.media?.name, m.edited, m.viewed, !!m.expiresAt]);
    let el = nodeCache.get(m.id);
    if (!el || el.dataset.sig !== sig) {
      const fresh_ = buildMsg(m, d, first, last);
      fresh_.dataset.sig = sig;
      if (el?.isConnected) { unwatchImgs(el); el.replaceWith(fresh_); }
      el = fresh_;
      nodeCache.set(m.id, el);
    }
    if (!seenIds.has(m.id)) {
      seenIds.add(m.id);
      if (jump && i >= messages.length - 12) {
        el.classList.add("intro");
        el.style.animationDelay = `${120 + (i - (messages.length - 12)) * 45}ms`;
        el.addEventListener("animationend", () => { el.classList.remove("intro"); el.style.animationDelay = ""; }, { once: true });
      } else if (!jump && !older) {
        el.classList.add("enter");
        el.style.animationDelay = `${Math.min(fresh++, 4) * 40}ms`;
        el.addEventListener("animationend", () => { el.classList.remove("enter"); el.style.animationDelay = ""; }, { once: true });
      }
    }
    used.add(m.id);
    if (newLine?.id === m.id) want.push(newEl);
    want.push(el);
  }
  for (const id of nodeCache.keys()) if (!used.has(id)) nodeCache.delete(id);
  // "Sent" / "Seen" under your newest message, when it's the last thing in the chat
  const lastM = messages[messages.length - 1];
  if (lastM && lastM.from === me && !lastM.pending && !sysPing(lastM)) {
    const at = msOf(lastM), rd = state.read?.[other] || 0;
    const txt = rd >= at ? "Seen" : "Sent";
    if (receiptEl.textContent !== txt) { receiptEl.textContent = txt; receiptEl.classList.toggle("seen", txt === "Seen"); if (txt === "Seen") { receiptEl.classList.remove("pop"); void receiptEl.offsetWidth; receiptEl.classList.add("pop"); } }
    want.push(receiptEl);
  }
  if (desk) { const rd = state.read?.[other] || 0; desk.ticks(messages.slice(start).map((m) => [m, nodeCache.get(m.id)]), (m) => m.from === me && !m.pending && msOf(m) <= rd); paintOnly(); if (start === 0 && messages.length < 400) want.unshift(desk.top(other, nickOf(other))); }
  if (typingOn) want.push(typingEl);
  // Patch the page in place: only new, changed or moved nodes are touched.
  const patch = () => {
    let cur = box.firstChild;
    for (const node of want) {
      if (cur === node) { cur = cur.nextSibling; continue; }
      box.insertBefore(node, cur);
    }
    while (cur) { const n = cur.nextSibling; unwatchImgs(cur); cur.remove(); cur = n; }
  };
  const kept = new Set(want), gone = !jump && !older && [...box.children].some((n) => n.classList.contains("unsending") && !kept.has(n)); // one was unsent: the gap closes
  gone ? flip(() => [...box.children].filter((n) => n.dataset.id), (n) => n.dataset.id, () => { patch(); if (pinned) box.scrollTop = box.scrollHeight; }, { win: !!desk }) : patch();
  box.querySelectorAll("img[data-seal]:not([data-watch])").forEach((img) => { img.dataset.watch = 1; sealObs.observe(img); });
  box.querySelectorAll(".bubble.media img:not(.ready, .failed, [data-near])").forEach((img) => { img.dataset.near = 1; nearObs.observe(img); });
  if (older) return;
  if (jump || forceScroll || pinned) {
    const smooth = !jump && !forceScroll && !reduced();
    box.scrollTo({ top: box.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    pinned = true;
  }
  forceScroll = false;
}

// a node leaving the page: stop watching its photos, or the observer keeps it alive
function unwatchImgs(node) { node.querySelectorAll?.("img[data-watch], img[data-near]").forEach((i) => { sealObs.unobserve(i); nearObs.unobserve(i); delete i.dataset.watch; delete i.dataset.near; }); }
// a message that's just 1 to 3 emojis shows them big, like WhatsApp
function bigEmoji(t) {
  t = String(t || "").trim();
  if (!t || t.length > 40 || !/^[\p{Extended_Pictographic}\p{Emoji_Component}\u200D\uFE0F\s]+$/u.test(t) || /^[\d#*\s]+$/.test(t)) return 0;
  const n = [...new Intl.Segmenter().segment(t.replace(/\s/g, ""))].length;
  return n <= 3 ? n : 0;
}
function buildMsg(m, d, first, last) {
  const mine = m.from === me;
  const el = document.createElement("div");
  el.className = `msg ${mine ? "mine" : ""} ${first ? "g-first" : ""} ${last ? "g-last" : ""}`;
  el.dataset.id = m.id;
  if (m.type === "ping" && m.call) {
    el.className = "msg ping-row call-row";
    const c = m.call, dur = c.dur ? ` · ${fmtDur(c.dur)}` : "";
    const label = c.status === "completed" ? `${c.video ? "Video" : "Voice"} call${dur}`
      : c.status === "declined" ? (mine ? "Call declined" : "You declined a call")
      : (mine ? "No answer" : `Missed call from ${esc(nickOf(m.from))}`);
    el.innerHTML = `<div class="bubble ping${c.status === "completed" ? "" : " missed"}"><span class="call-ico">${ic(c.video ? "video" : "phone")}</span> ${label} · ${timeStr(d)}</div>`;
    return el;
  }
  if (m.type === "ping" && m.ttl) {
    el.className = "msg ping-row";
    const secs = Number(m.ttl.secs) || 0, who = mine ? "You" : esc(nickOf(m.from));
    el.innerHTML = `<div class="bubble ping">${ic("timer")} ${secs ? `${who} turned on disappearing messages. New messages disappear after ${TTL_LABEL[secs] || "a while"}.` : `${who} turned off disappearing messages.`} · ${timeStr(d)}</div>`;
    return el;
  }
  if (m.type === "ping" && m.watch) {
    el.className = "msg ping-row game-row";
    const who = mine ? "You" : esc(nickOf(m.from)), mu = !!m.watch.music;
    el.innerHTML = `<button type="button" class="bubble ping" data-watchjoin="1">${ic(mu ? "music" : "tv")} ${who} started ${mu ? "listening to music" : "watching a video"} together${mine ? "" : " · tap to join"} · ${timeStr(d)}</button>`;
    return el;
  }
  if (m.type === "ping" && m.cal) {
    el.className = "msg ping-row game-row";
    el.innerHTML = `<button type="button" class="bubble ping" data-calday="${esc(/^\d{4}-\d\d-\d\d$/.test(m.cal.day || "") ? m.cal.day : "")}">${ic("calendar")} ${mine ? "You" : esc(nickOf(m.from))} added a date to our calendar · ${timeStr(d)}</button>`;
    return el;
  }
  if (m.type === "ping" && m.play) {
    el.className = "msg ping-row game-row";
    const won = m.play.event === "end" && (m.play.win === "a" || m.play.win === "b");
    el.innerHTML = `<button type="button" class="bubble ping" data-playping="1">${ic(won ? "trophy" : "gamepad")} ${esc(playLine(m))} · ${timeStr(d)}</button>`;
    return el;
  }
  if (m.type === "ping" && m.game) {
    el.className = "msg ping-row game-row";
    el.innerHTML = `<button type="button" class="bubble ping" data-game="1">${ic("pawn")} ${esc(gameLine(m))} · ${timeStr(d)}</button>`;
    return el;
  }
  if (m.type === "ping") {
    el.className = "msg ping-row";
    el.innerHTML = `<div class="bubble ping"><span class="ping-heart">${ic("hand")}</span> ${mine ? "You nudged " + esc(nickOf(other)) : esc(nickOf(m.from)) + " nudged you"} · ${timeStr(d)}</div>`;
    return el;
  }
  let html = "";
  if (first) html += `<div class="sender s-${m.from}">${esc(nickOf(m.from))}</div>`;
  const q = m.replyTo && typeof m.replyTo === "object" ? m.replyTo : null;
  const quote = q ? `<button type="button" class="quote q-${q.from === "a" ? "a" : "b"}" data-jump="${esc(String(q.id || ""))}"><b>${q.from === me ? "You" : esc(nickOf(q.from))}</b><span>${KIND_LABEL[q.kind] || ""}${KIND_LABEL[q.kind] && q.text ? " · " : ""}${esc(String(q.text || ""))}</span></button>` : "";
  if (m.media?.kind === "audio") {
    const w = Array.isArray(m.media.wave) && m.media.wave.length ? m.media.wave.slice(0, 48) : Array(40).fill(6);
    html += `<div class="bubble voice${q ? " has-quote" : ""}">${quote}<div class="vrow"><button type="button" class="vplay" aria-label="Play voice message">${ic("play")}</button><div class="vwave">${w.map((h) => `<i style="height:${4 + Math.max(0, Math.min(31, h | 0))}px"></i>`).join("")}</div><button type="button" class="vspeed hidden">1×</button><span class="vdur">${fmtDur(m.media.dur || 0)}</span></div></div>`;
  } else if (m.viewOnce) {
    const opened = !!m.viewed;
    const label = mine ? (opened ? "Opened" : "Photo · not opened yet") : (opened ? "Opened" : "Photo · tap to view");
    html += `<div class="bubble once${opened ? " opened" : ""}"><button type="button" class="once-row"${!mine && !opened ? ' data-once="1"' : ""}><span class="once-ico">1</span>${label}</button></div>`;
  } else if (m.media?.kind === "file") {
    const name = String(m.media.name || "File"), ext = (name.match(/\.([a-z0-9]{1,5})$/i)?.[1] || "file").toUpperCase();
    html += `<div class="bubble file${q ? " has-quote" : ""}">${quote}<button type="button" class="frow" data-file="1"><span class="fico">${esc(ext)}</span><span class="fmeta"><b>${esc(name)}</b><small>${fmtSize(m.media.size)} · ${native ? "Tap to open" : "Tap to download"}</small></span><span class="fdl">${ic("download")}</span></button>${m.text ? `<div class="caption">${linkify(m.text)}</div>` : ""}</div>`;
  } else if (m.media?.sealed && m.media.kind === "image") {
    // encrypted photo: a tiny blurred preview shows until this device decrypts it
    const mw = Number(m.media.w) || 0, mh = Number(m.media.h) || 0, ok = imgUrls.get(m.id);
    const prev = typeof m.media.prev === "string" && m.media.prev.startsWith("data:image/") ? m.media.prev : "";
    const ratio = mw > 0 && mh > 0 ? ` style="aspect-ratio:${mw}/${mh}"` : "";
    html += `<div class="bubble media${q ? " has-quote" : ""}">${quote}<img${ok || prev ? ` src="${esc(ok || prev)}"` : ""} data-full="sealed" data-kind="image" alt="photo" class="sealed-img${ok ? " ready" : " pending"}"${ok ? "" : ' data-seal="1"'}${ratio}>${m.text ? `<div class="caption">${linkify(m.text)}</div>` : ""}</div>`;
  } else if (m.media) {
    const thumb = esc(m.media.thumb || m.media.url);
    const mw = Number(m.media.w) || 0, mh = Number(m.media.h) || 0;
    const ratio = mw > 0 && mh > 0 ? ` style="aspect-ratio:${mw}/${mh}"` : "";
    const inner = m.media.kind === "video"
      ? `<div class="vthumb" data-full="${esc(m.media.url)}" data-kind="video"${ratio}><img loading="lazy" src="${thumb}" alt="video" data-fade="1"></div>`
      : `<img loading="lazy" src="${thumb}" data-full="${esc(m.media.url)}" data-kind="image" alt="photo"${ratio} data-fade="1">`;
    html += `<div class="bubble media${q ? " has-quote" : ""}">${quote}${inner}${m.text ? `<div class="caption">${linkify(m.text)}</div>` : ""}</div>`;
  } else {
    const big = !q && bigEmoji(m.text);
    html += m.locked ? `<div class="bubble locked-msg" data-unlock="1">${ic("lock")} Encrypted message · tap to unlock</div>`
      : `<div class="bubble${q ? " has-quote" : ""}${big ? ` emoji-only e${big}` : ""}">${quote}${linkify(m.text)}</div>`;
    const yv = !m.locked && (String(m.text || "").match(YT_RE) || [])[1]; // only real links (an 11-letter word isn't a video)
    if (yv) html += `<button type="button" class="watch-link" data-yt="${esc(yv)}" data-t="${ytStart(m.text)}">${ic("tv")} Watch together</button>`;
  }
  html += `<button type="button" class="reply-btn" aria-label="Reply">${ic("reply")}</button>`;
  const r = Object.values(m.reactions || {});
  if (r.length) html += `<div class="reacts">${r.map((e) => `<span>${esc(e)}</span>`).join("")}</div>`;
  const meta = `${state.stars?.[me]?.[m.id] ? ic("star", "fill") : ""}${m.expiresAt ? ic("timer") : ""}${m.edited ? "Edited · " : ""}${timeStr(d)}`;
  if (last && !desk) html += `<div class="meta">${meta}${m.pending ? " · sending…" : ""}</div>`;
  el.innerHTML = html;
  desk?.stamp(el, m, mine, last, meta, timeStr(d));
  return el;
}

async function sendMessage(data) {
  const msgId = Array.from(crypto.getRandomValues(new Uint8Array(10)), (x) => x.toString(16).padStart(2, "0")).join("");
  const msgRef = at("messages", msgId), ttl = Number(state.disappear) || 0, day = here(markToday), chat = cid; // fixed before anything slow happens
  forceScroll = true;
  if (data.type === "ping") {
    await addDoc(col("messages"), { from: me, createdAt: serverTimestamp(), ...data });
  } else {
    // words (text, caption, the quoted reply) are locked with the shared phrase;
    // Firebase only ever sees scrambled text
    if (!e2eKey) { showE2e(); throw new Error("locked"); }
    const { text, replyTo, ...rest } = data;
    let x = null; // media details that should stay private (a file's name and size)
    if (rest.media?.secret) { x = rest.media.secret; rest.media = { ...rest.media }; delete rest.media.secret; }
    const id = msgId;
    const enc = await seal(e2eKey, { t: text || "", r: replyTo || null, ...(x && { x }) }, me);
    plain.set(id, { e: enc, t: text || "", r: replyTo || null, x });
    await setDoc(msgRef, { from: me, createdAt: serverTimestamp(), ...rest, text: "", enc, ...(ttl > 0 && { expiresAt: Timestamp.fromMillis(nowSrv() + ttl * 1000) }) });
  }
  day();
  pushNotify(data, chat);
}

// ───────── phone notifications (Android app) ─────────
// The app registers its device with Firebase Cloud Messaging and saves the
// device token in meta/state.tokens. After each send, we ask the push sender
// (a free Cloudflare Worker) to notify the other person's phone.
const PN = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.PushNotifications : null;
const pushOn = () => !!(pushUrl && PN && fcm); // only once this phone is registered: until then the 15-minute check keeps going
async function initPush() {
  enableNativeNotifs();
  if (!PN || !acct || !pushUrl) return;
  try {
    let perm = await PN.checkPermissions();
    if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await PN.requestPermissions();
    if (perm.receive !== "granted") return;
    await PN.createChannel?.({ id: "messages", name: "Messages", description: "New messages", importance: 5, visibility: 0, vibration: true, lights: true }).catch(() => {});
    await PN.removeAllListeners();
    PN.addListener("registration", ({ value }) => {
      if (!acct || !value) return;
      // a friend's token names the sign-in it belongs to, so a phone that was signed out stops getting messages
      if (acct.cid) value = `${auth.currentUser?.uid}|${value}`;
      fcm = value; // the owner's phone registers with every chat (see chats.js)
      if (acct.owner) home?.registered();
      if (!acct.owner && me && state.tokens?.[me] !== value) setDoc(stateRef, { tokens: { [me]: value } }, { merge: true }).catch(() => {});
    });
    PN.addListener("registrationError", (e) => console.warn("push registration failed", e));
    PN.addListener("pushNotificationActionPerformed", (e) => { // a tapped notification opens its chat
      const c = e?.notification?.data?.chat, id = c && c !== "main" ? c : null;
      if (acct?.owner && c && !(me && cid === id) && canLeave()) openChat(id);
    });
    await PN.register();
  } catch (e) { console.warn("push setup failed", e); }
}
// Closed-app notifications travel through Google's push service. With this on
// they show the message text (like the in-app notifications do); off, they only
// say that a message came in.
const PUSH_PREVIEW = true;
const PUSH_NOTE = pushUrl && PUSH_PREVIEW ? " Phone notifications show the message text, so that text passes through Cloudflare's and Google's notification services unlocked." : "";
// "started a game", "added a date"…: a line in the chat, and a notification for the other phone
function addPing(what) { const chat = cid, d = { type: "ping", ...what }; return addDoc(col("messages"), { from: me, createdAt: serverTimestamp(), ...d }).then(() => pushNotify(d, chat)); }
function pushNotify(data, chat = cid) {
  // games are worded from this phone's side ("You started…"), so they get their own line for the other phone
  const text = data.play ? `🎮 ${data.play.event === "start" ? "Wants to play" : "Finished"} ${data.play.name || "a game"}` : data.game ? (data.game.event === "start" ? "♟️ Wants to play chess" : "♟️ Your chess game has ended") : noteText({ from: me, ...data });
  if (text === null || (muted(other) && !data.call)) return; // nothing worth a notification, or they muted this chat
  pushSend({ type: "text", text: PUSH_PREVIEW ? String(text || "").slice(0, 200) : "" }, chat);
}
function pushSend(body, chat) {
  if (!pushUrl || !auth.currentUser) return;
  auth.currentUser.getIdToken().then((tok) => fetch(pushUrl, {
    method: "POST", keepalive: true,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
    body: JSON.stringify({ chat, ...body }),
  })).catch(() => {});
}

// ───────── voice calls ─────────
// Audio goes straight between the two devices (WebRTC, always encrypted with
// DTLS-SRTP). Firebase is only used to "dial": the offer/answer live in
// meta/state.call. Both screens show 4 emojis made from the two devices'
// encryption fingerprints; if they match, nobody is in the middle.
const ICE_SERVERS = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
// A direct call isn't possible between some networks (mobile data, mostly). Then it goes through a relay, which
// the push sender gives a day pass for. The relay only passes on sound that is already encrypted end to end.
let pass = { at: 0, list: null, wait: null };
function relayServers() {
  if (pass.list && Date.now() - pass.at < 10 * 3600e3) return Promise.resolve(pass.list);
  if (!pushUrl || !auth.currentUser) return Promise.resolve(null);
  return pass.wait ||= (async () => {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 5000);
    try {
      const u = new URL(pushUrl); u.searchParams.set("ice", "1"); // a sender without this answers with something else, which is fine
      const r = await (await fetch(u, { headers: { Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }, signal: stop.signal })).json();
      const list = Array.isArray(r.iceServers) ? r.iceServers.filter((s) => s?.urls) : [];
      if (list.some((s) => s.credential)) { pass = { at: Date.now(), list, wait: null }; return list; }
    } catch (e) { console.warn("no relay", e.message); } finally { clearTimeout(t); pass.wait = null; }
    return null;
  })();
}
const RING_MS = 45_000;
let call = null;
const seenCalls = new Set();
const fmtDur = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const EMO = "🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🦆🦉🐴🦄🐝🦋🐌🐞🐢🐍🐙🦀🐬🐳🌵🌲🌴🍀🍁🍄🌻🌙⭐🔥🌈☀️❄️🍎🍋🍉🍇🍓🍒🍑🥥🥑🌽🥕🍩🍪🎂🍿🎈🎁⚽🎸".match(/\p{Extended_Pictographic}\uFE0F?/gu);

function callUi(mode, status) {
  const scr = $("callScreen"), first = scr.classList.contains("hidden") && !callMini, face = first && [$("infoAvatar"), $("otherAvatar")].find((n) => n.checkVisibility() && n.offsetWidth)?.getBoundingClientRect(); if (first) stop(scr); scr.classList.remove("hidden"); scr.dataset.mode = mode;
  $("callName").textContent = nickOf(other);
  const av = $("callAvatar"); av.dataset.av = other; av.className = `avatar call-avatar p-${other}`; av.dataset.src = "x"; paintAvatars();
  $("callStatus").textContent = status;
  $("callAccept").classList.toggle("hidden", mode !== "incoming");
  $("callMute").classList.toggle("hidden", mode !== "active");
  const vid = !!call?.video;
  scr.classList.toggle("video", vid);
  const camOn = !!call?.stream?.getVideoTracks().length;
  $("callCam").classList.toggle("hidden", mode === "incoming" || (!vid && mode !== "active"));
  $("callCam").setAttribute("aria-label", !camOn ? "Turn on video" : $("callCam").classList.contains("on") ? "Turn camera on" : "Turn camera off");
  scr.classList.toggle("no-cam", vid && !camOn);
  $("callFlip").classList.toggle("hidden", !vid || mode === "incoming" || !call?.multiCam || !!call?.share);
  $("callShare").classList.toggle("hidden", !CAN_SHARE || mode !== "active");
  if (vid && call?.pc && !call.loud) { call.loud = true; callAudio("setSpeaker", { on: true, usual: true }); } // became a video call
  paintSpeaker();
  $("callEnd").setAttribute("aria-label", mode === "incoming" ? "Decline" : "Hang up");
  $("callMin").classList.toggle("hidden", mode === "incoming");
  if (mode === "incoming") restoreCall(); else if (callMini) { scr.classList.add("hidden"); paintPip(); }
  if (first && !callMini) { if (mode === "incoming") arrive([$("callName"), $("callStatus"), ...document.querySelectorAll(".call-actions .call-btn:not(.hidden)")], { y: 24, step: 45, preset: "joy" }); else travel("call", face, $("callAvatar")); }
}
// minimize: the call keeps going in a small floating bubble
let callMini = false;
function paintPip() {
  const pip = $("callPip"); if (!callMini || !call) return pip.classList.add("hidden");
  pip.classList.remove("hidden");
  const rv = $("remoteVideo").srcObject, vid = !!(call.video && rv && !$("callScreen").classList.contains("remote-off"));
  pip.classList.toggle("video", vid);
  if (vid && $("pipVideo").srcObject !== rv) $("pipVideo").srcObject = rv;
  if (!vid) $("pipVideo").srcObject = null;
  const av = $("pipAvatar"); av.dataset.av = other; av.className = `avatar pip-avatar p-${other}`; av.dataset.src = "x"; paintAvatars();
  $("pipName").textContent = nickOf(other);
  $("pipTime").textContent = $("callStatus").textContent;
  $("pipMute").classList.toggle("hidden", !call.connectedAt);
  $("pipMute").classList.toggle("on", $("callMute").classList.contains("on")); morph($("pipMute"), ic($("callMute").classList.contains("on") ? "mic-off" : "mic"));
}
// a dragged call bubble stays on screen when the window gets smaller
function keepPip() {
  const pip = $("callPip"); if (!pip.classList.contains("moved") || pip.classList.contains("hidden")) return;
  const r = pip.getBoundingClientRect();
  pip.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, r.left)) + "px"; pip.style.top = Math.max(6, Math.min(innerHeight - r.height - 6, r.top)) + "px";
}
addEventListener("resize", keepPip);
function minimizeCall() {
  if (!call || $("callScreen").dataset.mode === "incoming") return;
  const face = $("callAvatar").getBoundingClientRect(); callMini = true; paintPip(); keepPip(); growFrom($("callScreen"), $("callPip")); $("callScreen").classList.add("hidden");
  move($("callPip"), { scale: 1, opacity: 1 }, { preset: "pop", from: { scale: .5, opacity: 0 } }); if (!$("callPip").classList.contains("video")) travel("call", face, $("pipAvatar"));
}
function restoreCall() {
  if (!callMini) return;
  const face = $("pipAvatar").getBoundingClientRect(), vid = $("callPip").classList.contains("video"); growFrom($("callScreen"), $("callPip")); callMini = false; $("callPip").classList.add("hidden"); $("pipVideo").srcObject = null;
  if (call) { $("callScreen").classList.remove("hidden"); if (!vid) travel("call", face, $("callAvatar")); }
}
$("callMin").addEventListener("click", minimizeCall);
$("pipEnd").addEventListener("click", (e) => { e.stopPropagation(); $("callEnd").click(); });
$("pipMute").addEventListener("click", (e) => { e.stopPropagation(); $("callMute").click(); paintPip(); });
{ // drag the bubble anywhere; a tap (no drag) opens the call again
  const pip = $("callPip"); let d = null;
  pip.addEventListener("pointerdown", (e) => { if (e.target.closest(".pip-btn")) return; const r = pip.getBoundingClientRect(), fly = getComputedStyle(pip).translate.split(" ").map(parseFloat); stop(pip); const l = pip.offsetLeft + (fly[0] || 0), t = pip.offsetTop + (fly[1] || 0); d = { x: e.clientX, y: e.clientY, l, t, moved: false, s: [[performance.now(), l, t]] }; pip.setPointerCapture(e.pointerId); });
  pip.addEventListener("pointermove", (e) => {
    if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return; d.moved = true;
    const X = innerWidth - pip.offsetWidth - 6, Y = innerHeight - pip.offsetHeight - 6, soft = (v, hi) => (v < 6 ? 6 + rubber(v - 6, 160) : v > hi ? hi + rubber(v - hi, 160) : v);
    d.px = soft(d.l + dx, X); d.py = soft(d.t + dy, Y); pip.style.left = `${d.px}px`; pip.style.top = `${d.py}px`;
    const T = performance.now(); d.s.push([T, d.px, d.py]); while (d.s.length > 2 && T - d.s[0][0] > 90) d.s.shift();
    pip.style.right = "auto"; pip.style.bottom = "auto"; pip.classList.add("dragging", "moved");
  });
  pip.addEventListener("pointerup", () => { if (!d) return; const q = d; d = null; pip.classList.remove("dragging"); if (!q.moved) return restoreCall();
    const a = q.s[0], b = q.s.at(-1), dt = (b[0] - a[0]) / 1000, fresh = performance.now() - b[0] < 90 && dt > .004, vx = fresh ? (b[1] - a[1]) / dt : 0, vy = fresh ? (b[2] - a[2]) / dt : 0;
    const X = Math.max(6, Math.min(innerWidth - pip.offsetWidth - 6, q.px + vx * .16)), Y = Math.max(6, Math.min(innerHeight - pip.offsetHeight - 6, q.py + vy * .16));
    pip.style.left = `${X}px`; pip.style.top = `${Y}px`; move(pip, { x: 0, y: 0 }, { preset: "screen", from: { x: q.px - X, y: q.py - Y }, v: { x: vx, y: vy } });
  });
  pip.addEventListener("pointercancel", () => { d = null; pip.classList.remove("dragging"); keepPip(); });
  pip.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") restoreCall(); });
}
function closeCallUi() {
  callMini = false; $("callPip").classList.add("hidden"); $("pipVideo").srcObject = null;
  const scr = $("callScreen"); scr.classList.add("hidden"); scr.classList.remove("video", "remote-off", "cam-off", "their-share", "sharing");
  $("shareChip").classList.add("hidden"); // a call that ended while someone shared must not open the next one in the sharing layout
  $("callSafety").classList.add("hidden"); $("callMute").classList.remove("on"); $("callCam").classList.remove("on");
  $("remoteVideo").srcObject = null; $("localVideo").srcObject = null;
}

// ring tones made in code (no sound files): a soft ringback for the caller, a ring for the callee
let tone = null;
function playTone(kind) {
  stopTone();
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const beep = () => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.frequency.value = kind === "in" ? 660 : 440; o.type = "sine";
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(kind === "in" ? .25 : .08, t + .05);
      g.gain.setValueAtTime(kind === "in" ? .25 : .08, t + (kind === "in" ? .8 : 1.2)); g.gain.linearRampToValueAtTime(0, t + (kind === "in" ? .9 : 1.3));
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 1.4);
      if (kind === "in") navigator.vibrate?.([600, 300, 600]);
    };
    beep(); const iv = setInterval(beep, kind === "in" ? 2000 : 3000);
    tone = { ctx, iv };
  } catch {}
}
function stopTone() { if (tone) { clearInterval(tone.iv); tone.ctx.close().catch(() => {}); tone = null; } navigator.vibrate?.(0); }

function waitIce(pc) {
  return new Promise((res) => {
    if (pc.iceGatheringState === "complete") return res();
    // the call is set up in one go, so the ways to reach this device have to be known first: at least a public
    // address, or the relay when there is one. Usually well under a second; a slow connection gets more time
    const t0 = Date.now(), need = pc.relay ? " typ relay" : " typ srflx";
    const t = setInterval(() => {
      const ms = Date.now() - t0, got = pc.localDescription?.sdp.includes(need);
      if (pc.iceGatheringState === "complete" || pc.signalingState === "closed" || (got && ms > (pc.relay ? 600 : 2500)) || ms > 7000) { clearInterval(t); res(); }
    }, 100);
  });
}
// their picture is hidden when no frames arrive or when they've turned their camera off
const remoteOff = () => { $("callScreen").classList.toggle("remote-off", !!(call && (call.trackOff || (call.peerCamOff && !call.peerShare)))); if (callMini) paintPip(); };
const AUDIO_C = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const camC = (facing) => ({ facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } });
async function newPeer(video, caller = false) {
  const relayed = relayServers(); let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_C, video: video ? camC("user") : false }); }
  catch (e) {
    if (!video) throw e;
    stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_C }); // no camera (or it was refused): join with voice only
    toast("Camera unavailable, so they'll only hear you");
  }
  const servers = await relayed, pc = new RTCPeerConnection({ iceServers: servers ? [...ICE_SERVERS, ...servers] : ICE_SERVERS });
  pc.relay = !!servers;
  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
  if (video) {
    // always offer to receive video, even if our own camera failed
    if (!stream.getVideoTracks().length) pc.addTransceiver("video", { direction: "recvonly" });
    $("localVideo").srcObject = stream;
    navigator.mediaDevices.enumerateDevices().then((d) => { if (call) { call.multiCam = d.filter((x) => x.kind === "videoinput").length > 1; } }).catch(() => {});
  } else if (caller) pc.addTransceiver("video", { direction: "sendrecv" }); // a spare video slot, so either of you can turn the camera on mid-call
  pc.ontrack = (e) => {
    const rs = e.streams[0] || new MediaStream([e.track]);
    // only an audio track goes to the speaker: the spare video slot of a voice call has a stream of its own, and putting it here would silence the call
    if (e.track.kind === "audio") { const a = $("remoteAudio"); if (a.srcObject !== rs) { a.srcObject = rs; a.play().catch(() => {}); } }
    if (e.track.kind === "video") {
      const v = $("remoteVideo"); v.srcObject = rs; v.play().catch(() => {});
      const set = () => { if (call) call.trackOff = e.track.muted; remoteOff(); };
      e.track.onmute = set; e.track.onunmute = set; set();
    }
  };
  pc.onconnectionstatechange = () => {
    if (!call || call.pc !== pc) return;
    if (pc.connectionState === "connected" && !call.connectedAt) onConnected();
    if (pc.connectionState === "failed") { toast(call.connectedAt ? "The call was cut off" : "The call couldn't connect on this network"); hangUp("ended"); }
  };
  return { pc, stream };
}
async function safetyEmojis(pc) {
  const fp = (sdp) => (sdp?.match(/a=fingerprint:\S+ ([0-9A-F:]+)/i) || [])[1] || "";
  const both = [fp(pc.localDescription?.sdp), fp(pc.remoteDescription?.sdp)].sort().join("|");
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(both)));
  return [0, 1, 2, 3].map((i) => EMO[h[i] % EMO.length]).join(" ");
}
async function onConnected() {
  const c = call; c.connectedAt = Date.now(); stopTone();
  callUi("active", "0:00");
  c.tick = setInterval(() => { $("callStatus").textContent = fmtDur((Date.now() - call.connectedAt) / 1000); if (callMini) paintPip(); }, 1000);
  const emojis = await safetyEmojis(c.pc).catch(() => "");
  if (call !== c) return; // hung up meanwhile
  $("callEmoji").textContent = emojis; $("callSafety").classList.remove("hidden"); haptic("tap");
}
const writeCall = (c) => setDoc(stateRef, { call: c }, { merge: true });

async function startCall(video = false) {
  if (call || !me) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) return toast("Calls aren't supported on this device");
  if (rec) stopRec(false);
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  call = { id, role: "caller", video };
  callUi("outgoing", "Calling…");
  try {
    const { pc, stream } = await newPeer(video, true);
    if (!call || call.id !== id) { stream.getTracks().forEach((t) => t.stop()); pc.close(); return; }
    Object.assign(call, { pc, stream });
    callServiceOn(); call.loud = video; callAudio("start", { speaker: video });
    await pc.setLocalDescription(await pc.createOffer());
    await waitIce(pc);
    if (!call || call.id !== id) return;
    // share is cleared too: a call that ended while sharing must not make the next one look shared
    call.ring = { id, from: me, to: other, status: "ringing", at: Date.now(), sk: clockSkew, video, offer: { type: "offer", sdp: pc.localDescription.sdp }, answer: deleteField(), dur: deleteField(), answeredAt: deleteField(), endedAt: deleteField(), cam: deleteField(), share: deleteField() };
    await writeCall(call.ring);
    if (!call || call.id !== id) return; // their call won (both pressed call at once)
    playTone("out");
    call.rang = { id, chat: cid }; pushSend({ type: "call", id, video }, cid); // their phone rings, even with the app closed
    call.timeout = setTimeout(() => { if (call?.id === id && !call.connectedAt && !call.answered) hangUp("missed"); }, RING_MS);
  } catch (e) {
    console.warn(e);
    toast(e?.name === "NotAllowedError" ? "Allow the microphone to make calls" : "Couldn't start the call");
    cleanupCall();
  }
}
async function acceptCall() {
  const c = call; if (!c || c.role !== "callee" || c.pc) return;
  if (rec) stopRec(false);
  stopTone(); ringStop(c.id); callUi("connecting", "Connecting…");
  try {
    const { pc, stream } = await newPeer(c.video);
    // they hung up while the mic was opening: let go of it, and don't start the call notification
    if (call !== c) { stream.getTracks().forEach((t) => t.stop()); pc.close(); return; }
    Object.assign(c, { pc, stream, answered: true });
    clearTimeout(c.timeout);
    callServiceOn(); c.loud = !!c.video; callAudio("start", { speaker: !!c.video });
    await pc.setRemoteDescription(c.offer);
    // accept their spare video slot both ways, so video can be switched on later
    pc.getTransceivers().forEach((t) => { if (t.receiver.track?.kind === "video" && !t.sender.track && t.direction === "recvonly") t.direction = "sendrecv"; });
    await pc.setLocalDescription(await pc.createAnswer());
    await waitIce(pc);
    if (call !== c || state.call?.id !== c.id || state.call?.status !== "ringing") { if (call === c) cleanupCall(); return; } // cancelled meanwhile: don't overwrite it
    await writeCall({ status: "active", answer: { type: "answer", sdp: pc.localDescription.sdp }, answeredAt: Date.now() });
  } catch (e) {
    console.warn(e);
    if (call !== c) return;
    toast(e?.name === "NotAllowedError" ? "Allow the microphone to answer calls" : "Couldn't answer the call");
    hangUp("declined");
  }
}
async function hangUp(status) {
  const c = call; if (!c) return;
  const dur = c.connectedAt ? Math.round((Date.now() - c.connectedAt) / 1000) : 0;
  const final = c.connectedAt ? "ended" : status;
  cleanupCall(); if (c.role === "caller" && !c.ring) return; // hung up before it ever rang
  // cleaned up first, so our own write coming back doesn't count twice
  writeCall({ status: final, dur, endedAt: Date.now(), ...(c.share && { share: { [me]: false } }) }).catch(() => {});
  if (c.role === "caller") logCall(final === "ended" ? "completed" : final === "declined" ? "declined" : "missed", dur, c.video);
}
function logCall(status, dur, video) {
  addDoc(col("messages"), { from: me, type: "ping", createdAt: serverTimestamp(), call: { status, dur: dur || 0, ...(video && { video: true }) } }).then(here(markToday)).catch(() => {});
  if (status === "missed") pushSend({ type: "text", text: "📞 Missed call" }, cid);
}
// Android: a foreground service keeps the mic (and the call) alive with the
// screen off or while you're in another app. Its notification has Hang up.
const FGS = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.ForegroundService : null;
let fgsOn = false, fgsReady = false;
async function callServiceOn() {
  if (!FGS || fgsOn) return;
  fgsOn = true;
  try {
    if (!fgsReady) {
      await FGS.createNotificationChannel?.({ id: "calls", name: "Ongoing calls", description: "Shown while you're on a call", importance: 2 }).catch(() => {});
      FGS.addListener?.("buttonClicked", (e) => { if (e?.buttonId === 1 && call) hangUp(call.connectedAt ? "ended" : call.role === "callee" ? "declined" : "cancelled"); });
      fgsReady = true;
    }
    await FGS.startForegroundService({ id: 7101, title: `${call?.video ? "Video call" : "Call"} with ${nickOf(other)}`, body: "Tap to go back to the call", smallIcon: "ic_stat_menuli", serviceType: 128, silent: true, notificationChannelId: "calls", buttons: [{ id: 1, title: "Hang up" }] });
  } catch (e) { console.warn("call service", e); fgsOn = false; }
}
function callServiceOff() {
  if (!FGS || !fgsOn) return;
  fgsOn = false;
  FGS.stopForegroundService().catch(() => {});
}
// Android: which speaker the call uses. Voice calls start on the earpiece (or a headset),
// video calls on the loudspeaker; the button switches. Browsers can't choose, so no button there.
const CA = window.Capacitor?.isNativePlatform?.() && window.Capacitor.isPluginAvailable?.("CallAudio") ? window.Capacitor.Plugins?.CallAudio : null;
let audioRoute = "";
function paintSpeaker() {
  const on = audioRoute === "speaker", b = $("callSpeaker");
  b.classList.toggle("hidden", !CA || !call || $("callScreen").dataset.mode === "incoming");
  b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", on ? "Turn loudspeaker off" : "Turn loudspeaker on");
}
function gotRoute(o) { if (o?.route) { audioRoute = o.route; paintSpeaker(); } }
CA?.addListener?.("route", gotRoute);
const callAudio = (what, o) => CA?.[what](o).then(gotRoute).catch((e) => console.warn("call audio", e));
$("callSpeaker").addEventListener("click", () => { if (call) { haptic("tick"); callAudio("setSpeaker", { on: audioRoute !== "speaker" }); } });
// no longer ringing (answered, declined, given up): every phone of theirs goes quiet
function ringOver(c) { if (!c?.rang) return; const r = c.rang; c.rang = null; pushSend({ type: "callend", id: r.id }, r.chat); }
// Android: the phone itself rings while Menuli isn't on screen (mobile/native/CallRing.java)
const CR = window.Capacitor?.isNativePlatform?.() && window.Capacitor.isPluginAvailable?.("CallRing") ? window.Capacitor.Plugins?.CallRing : null;
const onScreen = () => appActive && document.visibilityState === "visible";
function ringPhone(id, chat, name, video) { if (!CR || onScreen()) return false; CR.ring({ id, chat: chat || "", name, video: !!video }).catch(() => {}); return true; }
function ringStop(id) { CR?.stop({ id }).catch(() => {}); }
// answered on the lock screen or the notification: open that chat and pick up
CR?.addListener?.("answer", (a) => { picked = { id: a.id, chat: a.chat || null }; pickUp(); });
let picked = null;
function pickUp() {
  const p = picked; if (!p || !acct) return; // still signing in: enter() calls this again
  picked = null;
  if (call?.id === p.id) return acceptCall();
  if (call) return;
  answerId = p.id; clearTimeout(pickUp.t);
  pickUp.t = setTimeout(() => { if (answerId === p.id) { answerId = null; toast("That call has ended"); } }, 15_000);
  if (acct.owner && !(me && cid === p.chat)) { if (canLeave()) openChat(p.chat); else answerId = null; }
  else if (me && state.call) onCallState(state.call);
}
// back on screen while it still rings: the call screen takes over from the phone's own ringing
function ringHere() { if (CR && onScreen() && call?.role === "callee" && !call.pc) { ringStop(call.id); if (!tone) playTone("in"); } home?.front(); }
function cleanupCall() {
  const c = call; call = null; stopTone(); callServiceOff(); ringOver(c);
  if (c?.role === "callee") ringStop(c.id);
  if (c?.pc) callAudio("stop"); audioRoute = "";
  if (c) { clearTimeout(c.timeout); clearInterval(c.tick); c.stream?.getTracks().forEach((t) => t.stop()); c.share?.track.stop(); try { c.pc?.close(); } catch {} }
  $("remoteAudio").srcObject = null;
  closeCallUi();
}
function onCallState(c) {
  if (!c || !me || !c.id) return;
  if (answerId === c.id && c.status !== "ringing" && call?.id !== c.id) { answerId = null; toast("That call has ended"); }
  // a new call to me
  // c.at is the caller's clock; c.sk turns it into server time, so a wrong clock on either phone doesn't matter
  if (c.to === me && c.status === "ringing" && !seenCalls.has(c.id) && nowSrv() - ((c.at || 0) + (c.sk || 0)) < RING_MS) {
    seenCalls.add(c.id);
    if (call && call.role === "caller" && !call.connectedAt && !call.answered && c.from === other) {
      // both pressed call at once: the call with the smaller id goes ahead on both phones
      if (c.id < call.id) cleanupCall();
      else { if (call.ring) writeCall(call.ring).catch(() => {}); return; } // ours wins; put it back if theirs overwrote it
    }
    if (call) return; // already on a call
    call = { id: c.id, role: "callee", offer: c.offer, video: !!c.video };
    // the caller's phone normally ends an unanswered call; stop ringing here too in case that phone went away
    const id = c.id, cid0 = cid;
    call.timeout = setTimeout(() => { if (call?.id === id && !call.answered) cleanupCall(); }, RING_MS + 5000);
    const label = c.video ? "📹 Incoming video call" : "📞 Incoming voice call";
    relayServers(); // ready by the time you answer
    callUi("incoming", c.video ? "Incoming video call" : "Incoming voice call");
    if (answerId === c.id) { answerId = null; acceptCall(); return; } // already answered from the chat list or the lock screen
    if (ringPhone(c.id, cid0, nickOf(other), c.video)) return;
    ringStop(c.id);
    playTone("in");
    if (native && !(appActive && document.visibilityState === "visible")) LN?.schedule({ notifications: [{ id: ++lnId, title: nickOf(other), body: label, channelId: "messages", smallIcon: "ic_stat_menuli", iconColor: "#4F7CFF" }] }).catch(() => {});
    else if (!native && !isDesktop && document.visibilityState !== "visible" && window.Notification?.permission === "granted") { try { new Notification(nickOf(other), { body: label, icon: brand.icon, tag: "menuli-call" }); } catch {} }
    if (isDesktop) window.desktop.notify(nickOf(other), label, cid || "main");
    return;
  }
  if (!(c.to === me && c.status === "ringing")) seenCalls.add(c.id); // a ring that only looked too old is checked again once the clock skew is known
  if (!call || call.id !== c.id) return;
  call.voiceStart ??= !call.video; // a voice call: their camera only counts once they turn it on
  if (!call.video && c.cam?.[other] === true && call.connectedAt) { call.video = true; callUi("active", $("callStatus").textContent); toast(`${nickOf(other)} turned on video`); }
  const ps = c.share?.[other] === true;
  if (ps && !call.video && call.connectedAt) { call.video = true; callUi("active", $("callStatus").textContent); }
  if (ps !== !!call.peerShare) { call.peerShare = ps; $("callScreen").classList.toggle("their-share", ps); paintShareChip(); if (ps) toast(`${nickOf(other)} is sharing their screen`); }
  if (call.video) { call.peerCamOff = call.voiceStart ? c.cam?.[other] !== true : c.cam?.[other] === false; remoteOff(); }
  if (call.role === "caller" && c.status === "active" && c.answer && !call.answered) {
    call.answered = true; clearTimeout(call.timeout); stopTone(); ringOver(call);
    $("callStatus").textContent = "Connecting…";
    call.pc.setRemoteDescription(c.answer).catch((e) => { console.warn(e); hangUp("ended"); });
  }
  if (call.role === "callee" && !call.answered && c.status === "active") { cleanupCall(); return; } // answered on another device
  if (["ended", "declined", "missed", "cancelled"].includes(c.status)) {
    const was = call;
    const dur = c.dur || (was.connectedAt ? Math.round((Date.now() - was.connectedAt) / 1000) : 0);
    cleanupCall(); // before logging, so the log write can't re-enter here
    if (was.role === "caller") logCall(c.status === "ended" ? "completed" : c.status === "declined" ? "declined" : "missed", dur, was.video);
    if (c.status === "declined" && was.role === "caller") toast(`${nickOf(other)} is busy`);
  }
}
$("callBtn").addEventListener("click", () => startCall(false));
$("videoBtn").addEventListener("click", () => startCall(true));
function setCam(on) {
  const t = call?.stream?.getVideoTracks()[0]; if (!t || t.enabled === on) return;
  t.enabled = on;
  $("callCam").classList.toggle("on", !t.enabled); $("callScreen").classList.toggle("cam-off", !t.enabled);
  $("callCam").setAttribute("aria-label", t.enabled ? "Turn camera off" : "Turn camera on");
  writeCall({ cam: { [me]: t.enabled } }).catch(() => {});
}
$("callCam").addEventListener("click", () => { const t = call?.stream?.getVideoTracks()[0]; if (!t) return upgradeVideo(); call.camAway = false; setCam(!t.enabled); });
// voice → video without hanging up: the camera goes into the spare video slot
async function upgradeVideo() {
  const c = call; if (!c?.pc) return;
  if (!c.connectedAt) return toast("Wait until the call connects");
  const tr = c.pc.getTransceivers().find((t) => t.receiver.track?.kind === "video" && !t.stopped && !t.sender.track);
  if (!tr || !/send/.test(tr.currentDirection || "")) return toast(`${nickOf(other)} needs the newest ${brand.name} to switch to video`);
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: camC("user") });
    const vt = s.getVideoTracks()[0];
    if (call !== c) { vt.stop(); return; }
    await tr.sender.replaceTrack(vt);
    c.stream.addTrack(vt); c.video = true; c.facing = "user";
    $("localVideo").srcObject = c.stream; $("localVideo").classList.add("mirror");
    navigator.mediaDevices.enumerateDevices().then((d) => { if (call === c) { c.multiCam = d.filter((x) => x.kind === "videoinput").length > 1; callUi("active", $("callStatus").textContent); } }).catch(() => {});
    callUi("active", $("callStatus").textContent); remoteOff(); if (callMini) paintPip();
    writeCall({ cam: { [me]: true } }).catch(() => {});
  } catch (e) { console.warn(e); toast(e?.name === "NotAllowedError" ? "Allow the camera to turn on video" : "Couldn't turn on the camera"); }
}
// screen sharing (computers only: phone browsers and the Android app can't capture the screen, but they can watch)
const CAN_SHARE = !window.Capacitor?.isNativePlatform?.() && !!navigator.mediaDevices?.getDisplayMedia && !matchMedia("(pointer: coarse)").matches;
function paintShareChip() {
  const mine = !!call?.share, theirs = !!call?.peerShare;
  $("shareChip").classList.toggle("hidden", !mine && !theirs);
  $("shareChip").innerHTML = mine ? `<span class="live-dot"></span>You're sharing your screen <button type="button" id="shareStop">Stop</button>` : theirs ? `<span class="live-dot"></span>${esc(nickOf(other))} is sharing their screen` : "";
  $("callShare").classList.toggle("on", mine);
  $("callShare").setAttribute("aria-label", mine ? "Stop sharing" : "Share your screen");
  $("callScreen").classList.toggle("sharing", mine);
}
async function startShare() {
  const c = call; if (!c?.pc || c.share) return;
  if (!c.connectedAt) return toast("Wait until the call connects");
  const tr = c.pc.getTransceivers().find((t) => t.receiver.track?.kind === "video" && !t.stopped && /send/.test(t.currentDirection || ""));
  if (!tr) return toast(`${nickOf(other)} needs the newest ${brand.name} to see your screen`);
  let s;
  try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 }, width: { max: 1920 }, height: { max: 1080 } }, audio: false }); }
  catch (e) { if (e?.name !== "NotAllowedError" && e?.name !== "AbortError") toast("Couldn't share your screen"); return; }
  const st = s.getVideoTracks()[0];
  if (call !== c || !st) { s.getTracks().forEach((t) => t.stop()); return; }
  try { st.contentHint = "detail"; } catch {}
  const prev = tr.sender.track;
  try { await tr.sender.replaceTrack(st); } catch (e) { console.warn(e); st.stop(); return toast("Couldn't share your screen"); }
  c.share = { track: st, sender: tr.sender, prev };
  st.addEventListener("ended", () => stopShare());
  $("localVideo").srcObject = s; $("localVideo").classList.remove("mirror");
  paintShareChip(); callUi("active", $("callStatus").textContent);
  writeCall({ share: { [me]: true } }).catch(() => {});
}
async function stopShare() {
  const c = call, sh = c?.share; if (!sh) return;
  c.share = null;
  sh.track.stop();
  try { await sh.sender.replaceTrack(sh.prev && sh.prev.readyState === "live" ? sh.prev : null); } catch {}
  if (call !== c) return;
  $("localVideo").srcObject = c.stream?.getVideoTracks().length ? c.stream : null; $("localVideo").classList.toggle("mirror", c.facing !== "environment");
  paintShareChip(); callUi("active", $("callStatus").textContent);
  writeCall({ share: { [me]: false } }).catch(() => {});
}
$("callShare").addEventListener("click", () => (call?.share ? stopShare() : startShare()));
$("shareChip").addEventListener("click", (e) => { if (e.target.id === "shareStop") stopShare(); });
// Windows app: pick which screen or window to share
window.desktop?.onPickScreen?.((list) => new Promise((res) => {
  let done = false; const fin = (v) => { if (done) return; done = true; $("sheetWrap").classList.remove("top"); $("sheetWrap").removeEventListener("click", onClick); closeSheet(); res(v); };
  openSheet("Share your screen", `<div class="screen-pick">${list.map((x) => `<button type="button" class="screen-opt" data-src="${esc(x.id)}"><img alt="" src="${esc(x.thumb)}" /><span>${esc(x.name)}</span></button>`).join("")}</div>`);
  $("sheetWrap").classList.add("top");
  const onClick = (e) => {
    const b = e.target.closest(".screen-opt"); if (b) return fin(b.dataset.src);
    if (e.target === $("sheetWrap") || e.target.closest("#sheetClose")) fin(null);
  };
  $("sheetWrap").addEventListener("click", onClick);
}));
// Android can't use the camera in the background: show "camera off" while away
function callAway(away) {
  const t = call?.video && call.stream?.getVideoTracks()[0]; if (!t) return;
  if (away && t.enabled) { call.camAway = true; setCam(false); }
  else if (!away && call.camAway) { call.camAway = false; setCam(true); }
}
$("callFlip").addEventListener("click", async () => {
  const c = call; if (!c?.pc || !c.stream) return;
  const old = c.stream.getVideoTracks()[0]; if (!old) return;
  c.facing = c.facing === "environment" ? "user" : "environment";
  try {
    const ns = await navigator.mediaDevices.getUserMedia({ video: camC(c.facing) });
    const nt = ns.getVideoTracks()[0]; nt.enabled = old.enabled;
    await c.pc.getSenders().find((x) => x.track?.kind === "video")?.replaceTrack(nt);
    c.stream.removeTrack(old); old.stop(); c.stream.addTrack(nt);
    $("localVideo").srcObject = c.stream; $("localVideo").classList.toggle("mirror", c.facing === "user");
  } catch (e) { console.warn(e); toast("Couldn't switch camera"); }
});
$("callAccept").addEventListener("click", acceptCall);
$("callEnd").addEventListener("click", () => {
  if (!call) return closeCallUi();
  if (call.role === "callee" && !call.answered) hangUp("declined");
  else hangUp(call.connectedAt ? "ended" : "cancelled");
});
$("callMute").addEventListener("click", () => {
  const t = call?.stream?.getAudioTracks()[0]; if (!t) return;
  t.enabled = !t.enabled; $("callMute").classList.toggle("on", !t.enabled);
  morph($("callMute"), ic(t.enabled ? "mic" : "mic-off")); haptic("tick");
});
addEventListener("pagehide", () => { if (call) hangUp(call.connectedAt ? "ended" : call.role === "callee" ? "declined" : "cancelled"); });

// ───────── end-to-end encryption ─────────
// You both type the same secret phrase once on each device. The device turns it
// into an AES-256 key (PBKDF2, 310k rounds) and keeps only that key, in this
// device's storage. meta/state.e2e holds a random salt and a small encrypted
// "check" so a wrong phrase is caught. The phrase itself is never stored or sent.
const E2E_ROUNDS = 310_000;
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const normPhrase = (p) => p.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const enc8 = (x) => new TextEncoder().encode(x);
let e2eKey = null, e2eSalt = null, e2eLater = false;
const plain = new Map(); // message id → { t, r } once decrypted
function idb(mode, fn) {
  return new Promise((res, rej) => {
    const r = indexedDB.open("menuli", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("keys");
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction("keys", mode); const q = fn(tx.objectStore("keys"));
      tx.oncomplete = () => { r.result.close(); res(q?.result); }; tx.onerror = () => rej(tx.error);
    };
  });
}
async function deriveKey(phrase, salt) {
  const base = await crypto.subtle.importKey("raw", enc8(normPhrase(phrase)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: unb64(salt), iterations: E2E_ROUNDS, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// the sender is mixed in, so a message can't be passed off as the other person's
async function seal(key, obj, aad) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc8(aad) }, key, enc8(JSON.stringify(obj))));
  return `1.${b64(iv)}.${b64(ct)}`;
}
async function unseal(key, s, aad) {
  const [v, iv, ct] = String(s).split(".");
  if (v !== "1") throw new Error("unknown format");
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv), additionalData: enc8(aad) }, key, unb64(ct))));
}
async function decryptAll(list) {
  if (!e2eKey) return;
  await Promise.all(list.filter((m) => m.enc && plain.get(m.id)?.e !== m.enc).map(async (m) => {
    try { const p = await unseal(e2eKey, m.enc, m.from); plain.set(m.id, { e: m.enc, t: String(p.t || ""), r: p.r && typeof p.r === "object" ? p.r : null, x: p.x && typeof p.x === "object" ? p.x : null }); }
    catch { /* not readable with this key: stays locked */ }
  }));
}
function withPlain(m) {
  if (!m.enc) return m;
  const p = plain.get(m.id);
  return p ? { ...m, text: p.t, replyTo: p.r, ...(p.x && m.media && { media: { ...m.media, ...p.x } }) } : { ...m, text: "", replyTo: null, locked: m.type !== "media" };
}
async function refreshPlain() {
  const ep = epoch;
  await decryptAll(rawMessages);
  if (ep !== epoch) return;
  messages = visible(rawMessages).map(withPlain);
  renderMessages();
}
// runs on every fresh (non-cache) meta/state: load this device's key for the current salt
// (only asks you to set one up once the server has confirmed nobody has yet)
let e2eLoading = null;
async function e2eSync(fresh) {
  const ep = epoch, id = cid;
  let salt = state.e2e?.salt || null;
  // A snapshot without the phrase (an empty cache or offline read) is not a reason to drop the key we have:
  // only a *different* phrase is. Dropping it here made a voice message recorded meanwhile fail to send.
  if (!salt && e2eSalt) salt = e2eSalt;
  if (salt !== e2eSalt) {
    e2eSalt = salt; e2eKey = null;
    // an added friend's chat never asks the owner for a phrase: it comes from the vault (chats.js)
    const p = e2eLoading = !salt ? Promise.resolve(null) : id && acct?.owner ? home.keyFor(id, state.e2e) : idb("readonly", (st) => st.get("k:" + salt)).catch(() => null);
    const k = await p;
    if (p !== e2eLoading) return; // a newer salt came in meanwhile
    e2eKey = k || null;
    if (e2eKey) { refreshPlain(); if (me) { loadQuestion(); onWatchState(); calSync(); playSync(); } }
  } else if (e2eLoading) await e2eLoading;
  if (ep !== epoch) return;
  renderE2e();
  const open = !$("e2eScreen").classList.contains("hidden");
  if (e2eKey) { if (open) hideE2e(); return; }
  if (open && salt && $("e2eScreen").dataset.mode === "setup") showE2e(); // someone set it meanwhile: switch to "enter"
  else if (!open && !e2eLater && me && !cid && (salt || fresh)) showE2e();
}
function renderE2e() {
  $("e2eBtn").classList.toggle("hidden", !!cid);
  if (cid) { $("e2eInfo").textContent = e2eKey ? "On. Messages are locked before they leave this device." + PUSH_NOTE : "This device can't read this chat."; return; }
  $("e2eInfo").textContent = e2eKey ? "On. Messages are locked with your secret phrase before they leave this device." + PUSH_NOTE
    : state.e2e ? "Locked on this device. Enter your secret phrase to read and send messages." : "Not set up yet.";
  $("e2eBtn").textContent = e2eKey ? "Forget phrase on this device" : state.e2e ? "Enter secret phrase" : "Set up secret phrase";
  $("e2eBtn").classList.toggle("danger", !!e2eKey);
}
function showE2e() {
  if (cid) return toast(acct?.owner ? "Open your first chat and enter your secret phrase to unlock this one" : "This device can't read the chat. Ask for a new sign-in link");
  const setup = !state.e2e;
  $("e2eTitle").textContent = setup ? "Pick a secret phrase" : "Enter your secret phrase";
  $("e2eText").textContent = setup
    ? `Your messages get scrambled with this phrase before they leave your device. Tell ${nickOf(other)} the phrase in person, not in this chat. If you both forget it, the messages can't be read.`
    : state.e2e.by === me ? "You set up a secret phrase on another device. Type it here once and this device will remember it."
    : `${nickOf(other)} set up a secret phrase. Type the one you agreed on. You only do this once on this device.`;
  $("e2ePhrase2").classList.toggle("hidden", !setup);
  $("e2eGo").textContent = setup ? "Turn on encryption" : "Unlock";
  $("e2eErr").textContent = ""; $("e2ePhrase").value = ""; $("e2ePhrase2").value = "";
  $("e2eScreen").dataset.mode = setup ? "setup" : "unlock";
  $("e2eScreen").classList.remove("hidden");
  setTimeout(() => $("e2ePhrase").focus(), 50);
}
let yay = 0, yayT = 0; // just unlocked: the lock gets its moment first
function hideE2e() { clearTimeout(yayT); const left = yay - performance.now(); if (left > 0 && !$("e2eScreen").classList.contains("hidden")) yayT = setTimeout(hideE2e, left); else $("e2eScreen").classList.add("hidden"); }
$("e2eShow").addEventListener("change", (e) => { $("e2ePhrase").type = $("e2ePhrase2").type = e.target.checked ? "text" : "password"; });
$("e2eLater").addEventListener("click", () => { e2eLater = true; hideE2e(); });
$("e2eForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const phrase = $("e2ePhrase").value, err = (t) => { $("e2eErr").textContent = t; shake($("e2eForm")); };
  if (normPhrase(phrase).length < 8) return err("Use at least 8 characters. A short sentence works best.");
  const go = $("e2eGo"), label = go.textContent; go.disabled = true; go.textContent = "Working…";
  try {
    let e2e = state.e2e;
    if (!e2e) {
      // double-check with the server so we never replace a phrase someone already set
      e2e = (await getDocFromServer(stateRef)).data()?.e2e;
      if (e2e) { state.e2e = e2e; showE2e(); return err(`${nickOf(other)} just set a phrase. Type that one.`); }
      if (normPhrase(phrase) !== normPhrase($("e2ePhrase2").value)) return err("The two phrases don't match.");
      // a new phrase has to hold up to guessing by computer: four or more words that don't go together
      if (normPhrase(phrase).split(" ").length < 4 || normPhrase(phrase).length < 16) return err("Use 4 or more words that don't go together, like “lamp river purple seven”.");
      const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      const key = await deriveKey(phrase, salt);
      e2e = { salt, check: await seal(key, "menuli-ok", "check"), by: me, at: Date.now() };
      await setDoc(stateRef, { e2e }, { merge: true });
      state.e2e = e2e;
      await keep(key, salt);
      toast("Encryption is on");
      return;
    }
    const key = await deriveKey(phrase, e2e.salt);
    if (await unseal(key, e2e.check, "check").catch(() => null) !== "menuli-ok") return err("That's not the phrase. Check with " + nickOf(other) + ".");
    await keep(key, e2e.salt);
    toast("Unlocked");
  } catch (x) { console.warn(x); err("Something went wrong. Try again."); }
  finally { go.disabled = false; go.textContent = label; }
});
async function keep(key, salt) {
  if (!me) return;
  if (!$("e2eScreen").classList.contains("hidden")) { cheer(document.querySelector(".e2e-icon")); haptic("yes"); yay = performance.now() + (reduced() ? 0 : 420); }
  e2eKey = key; e2eSalt = salt; e2eLoading = Promise.resolve(key); // wins over any load still in flight
  await idb("readwrite", (st) => st.put(key, "k:" + salt)).catch((x) => console.warn("couldn't save key", x));
  if (acct?.owner) home?.unlocked();
  hideE2e(); renderE2e(); refreshPlain(); if (me) { loadQuestion(); onWatchState(); }
}
$("e2eBtn").addEventListener("click", async () => {
  if (!e2eKey) { openSide(false); e2eLater = false; return showE2e(); }
  await idb("readwrite", (st) => st.delete("k:" + e2eSalt)).catch(() => {});
  info.forget(); dropPhotos(); e2eKey = null; e2eLoading = null; plain.clear(); e2eLater = true; renderE2e(); refreshPlain();
  toast("This device forgot the phrase");
});
$("messages").addEventListener("click", (e) => { if (e.target.closest("[data-unlock]")) { e2eLater = false; showE2e(); } });

// ───────── attach: camera, photos & videos, files ─────────
const fmtSize = (n) => !n ? "" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`;
$("attachBtn").addEventListener("click", (e) => { e.stopPropagation(); $("attachMenu").classList.toggle("hidden"); });
document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#attachMenu, #attachBtn")) $("attachMenu").classList.add("hidden"); });
$("attachMenu").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  $("attachMenu").classList.add("hidden");
  if (!e2eKey && b.dataset.act !== "games" && b.dataset.act !== "watch") return showE2e();
  if (b.dataset.act === "games") return openGames();
  if (b.dataset.act === "watch") return openYt(false);
  if (b.dataset.act === "listen") return openYt(true);
  if (b.dataset.act === "cal") return openCal();
  if (b.dataset.act === "media") $("fileInput").click();
  else if (b.dataset.act === "file") $("docInput").click();
  else openCamera();
});
$("docInput").addEventListener("change", async (e) => {
  const files = [...e.target.files]; e.target.value = "";
  for (const f of files) await sendFile(f);
});
// the words in the message box, as a caption: takes them out of the box
function takeText() {
  if (editing) return "";
  const t = ta.value.trim(); if (t) { ta.value = ""; autosize(); syncSend(); flushDraft(); }
  return t;
}
// Files are encrypted on this device before upload, name and size included.
async function sendFile(file) {
  if (!e2eKey) return showE2e();
  if (file.size > 10_000_000) return toast("Files must be under 10 MB");
  const caption = takeText(); // now, so what you type during the upload is left alone
  const bar = $("uploadBar"); bar.classList.remove("hidden");
  const setP = (p) => { $("uploadFill").style.setProperty("--p", p.toFixed(3)); $("uploadText").textContent = `Sending ${file.name}… ${Math.round(p * 100)}%`; };
  setP(0);
  try {
    const sealed = await sealBytes(e2eKey, new Uint8Array(await file.arrayBuffer()), me);
    const res = await uploadToCloudinary(new File([sealed], "file.enc", { type: "application/octet-stream" }), setP);
    const replyTo = takeReply();
    await sendMessage({ type: "media", media: { kind: "file", url: res.secure_url, sealed: 1, secret: { name: file.name.slice(0, 120), size: file.size, mime: file.type || "application/octet-stream" } }, text: caption, ...(replyTo && { replyTo }) });
  } catch (err) { console.error(err); if (err.message !== "locked") toast(`Couldn't send the file: ${sendWhy(err)}`); if (caption && !ta.value) { ta.value = caption; autosize(); syncSend(); } }
  finally { bar.classList.add("hidden"); }
}
async function openFile(m) {
  if (!safeMedia(m.media.url)) return;
  if (m.media.sealed && !e2eKey) return showE2e();
  toast("Opening…");
  try {
    let bytes = new Uint8Array(await (await fetch(m.media.url)).arrayBuffer());
    if (m.media.sealed) bytes = await openBytes(e2eKey, bytes, m.from);
    const name = String(m.media.name || "file").replace(/[\\/:*?"<>|]/g, "_");
    const FS = window.Capacitor?.Plugins?.Filesystem, SH = window.Capacitor?.Plugins?.Share;
    if (native && FS && SH) {
      // Android: save to the app's cache, then the share sheet lets you open or save it
      let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const { uri } = await FS.writeFile({ path: name, data: btoa(bin), directory: "CACHE" });
      await SH.share({ title: name, files: [uri] });
      return;
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: m.media.mime || "application/octet-stream" }));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) { console.warn(err); toast("Couldn't open that file"); }
}
$("messages").addEventListener("click", (e) => {
  const f = e.target.closest("[data-file]"); if (!f) return;
  const m = messages.find((x) => x.id === f.closest(".msg")?.dataset.id); if (m) openFile(m);
});

// view-once photos: encrypted like files, opened one time, then gone for good
async function sendViewOnce(blob) {
  if (!e2eKey) return showE2e();
  const bar = $("uploadBar"); bar.classList.remove("hidden");
  const setP = (p) => { $("uploadFill").style.setProperty("--p", p.toFixed(3)); $("uploadText").textContent = `Sending view-once photo… ${Math.round(p * 100)}%`; };
  setP(0);
  try {
    const sealed = await sealBytes(e2eKey, new Uint8Array(await blob.arrayBuffer()), me);
    const res = await uploadToCloudinary(new File([sealed], "once.enc", { type: "application/octet-stream" }), setP);
    await sendMessage({ type: "media", viewOnce: true, media: { kind: "image", url: res.secure_url, sealed: 1, mime: "image/jpeg" }, text: "" });
  } catch (err) { console.error(err); if (err.message !== "locked") toast(`Couldn't send the photo: ${sendWhy(err)}`); }
  finally { bar.classList.add("hidden"); }
}
let onceOpen = null;
$("messages").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-once]"); if (!b) return;
  const m = messages.find((x) => x.id === b.closest(".msg")?.dataset.id); if (!m || m.viewed) return;
  if (!e2eKey) return showE2e();
  if (!safeMedia(m.media?.url)) return;
  try {
    const bytes = await openBytes(e2eKey, new Uint8Array(await (await fetch(m.media.url)).arrayBuffer()), m.from);
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
    onceOpen = { id: m.id, url }; clearTimeout(closeLb.t);
    $("lbBody").innerHTML = `<img src="${url}" alt="" class="once-img"><div class="once-note">View once · this photo closes for good</div>`;
    const lb = $("lightbox"); lbM = null; lb.classList.remove("nav", "hidden", "closing"); lb.style.removeProperty("--dim"); lbShow(null); lbFrom(null); haptic("tap");
    setDoc(at("messages", m.id), { viewed: true, media: deleteField() }, { merge: true }).catch(() => toast("Opening once needs the new Firebase rules"));
  } catch (err) { console.warn(err); toast("Couldn't open the photo"); }
});

// in-app camera (works the same on the website, Windows and Android)
let cam = null;
let camTry = 0; // closing the camera, or leaving the chat, cancels one that is still opening
async function openCamera(facing = cam?.facing || "environment", again) {
  if (!navigator.mediaDevices?.getUserMedia) return $("fileInput").click();
  closeCameraStream(); const n = ++camTry;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    if (n !== camTry) { stream.getTracks().forEach((t) => t.stop()); return; }
    cam = { stream, facing };
    const v = $("camVideo"); v.srcObject = stream; v.classList.toggle("mirror", facing === "user");
    camMode("live"); $("camScreen").classList.remove("hidden");
    // only show the switch button when there's more than one camera
    navigator.mediaDevices.enumerateDevices().then((d) => $("camFlip").classList.toggle("invisible", d.filter((x) => x.kind === "videoinput").length < 2)).catch(() => {});
  } catch (err) {
    console.warn(err); if (n !== camTry) return;
    if (cam && !again) { toast("Couldn't switch camera"); return openCamera(cam.facing, true); } // back to the one that worked
    closeCamera(); toast(err?.name === "NotAllowedError" ? "Allow the camera to take photos" : "Couldn't open the camera");
  }
}
function closeCameraStream() { cam?.stream?.getTracks().forEach((t) => t.stop()); if (cam) cam.stream = null; }
function closeCamera() { camTry++; closeCameraStream(); cam = null; $("camScreen").classList.add("hidden"); $("camVideo").srcObject = null; if ($("camShot").src.startsWith("blob:")) URL.revokeObjectURL($("camShot").src); }
function camMode(m) { $("camLive").classList.toggle("hidden", m !== "live"); $("camReview").classList.toggle("hidden", m !== "review"); $("camShot").classList.toggle("hidden", m !== "review"); $("camVideo").classList.toggle("hidden", m === "review"); }
$("camClose").addEventListener("click", closeCamera);
$("camFlip").addEventListener("click", () => { const i = $("camFlip").firstElementChild; if (!reduced()) i.animate({ transform: ["rotate(-180deg)", "none"] }, { duration: 500, easing: "cubic-bezier(.3, 1.3, .5, 1)" }); return openCamera(cam?.facing === "user" ? "environment" : "user"); });
$("camSnap").addEventListener("click", () => {
  const v = $("camVideo"); if (!v.videoWidth) return;
  const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
  const g = c.getContext("2d");
  if (cam?.facing === "user") { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(v, 0, 0);
  $("camScreen").classList.remove("snap"); void $("camScreen").offsetWidth; $("camScreen").classList.add("snap"); haptic("firm");
  c.toBlob((b) => { if (!cam || !b) return; cam.shot = b; cam.text = editing ? "" : ta.value.trim(); $("camShot").src = URL.createObjectURL(b); camMode("review"); $("camCaption").value = cam.text; }, "image/jpeg", 0.9);
});
$("camRetake").addEventListener("click", () => camMode("live"));
$("camOnce").addEventListener("click", () => { const on = $("camOnce").getAttribute("aria-pressed") !== "true"; $("camOnce").setAttribute("aria-pressed", String(on)); $("camOnce").classList.toggle("on", on); haptic("tick"); pop($("camOnce"), .8); toast(on ? "View once: they can open it one time" : "View once off"); });
$("camSend").addEventListener("click", async () => {
  const b = cam?.shot, typed = cam?.text; if (!b) return;
  const caption = $("camCaption").value.trim();
  const once = $("camOnce").getAttribute("aria-pressed") === "true";
  $("camOnce").setAttribute("aria-pressed", "false"); $("camOnce").classList.remove("on");
  closeCamera();
  if (once) return sendViewOnce(b);
  if (typed && ta.value.trim() === typed) takeText();
  await uploadAndSend(new File([b], `photo-${Date.now()}.jpg`, { type: "image/jpeg" }), caption);
});
$("camCaption").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("camSend").click(); } });

// ───────── games: chess ─────────
// The game lives in meta/state.game: who's white, the list of moves, and how
// it ended. Both phones replay the moves with chess.js, so either one can check
// that a move is legal. Starting and finishing a game also leaves a line in the chat.
let ChessLib = null;
const loadChess = async () => ChessLib ||= (await import("./vendor/chess.js")).Chess;
const GLYPH = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
let gameSel = null, gameSeen = null, gamePending = null;
const game = () => state.game?.kind === "chess" ? state.game : null;
function gameLine(m) {
  const g = m.game || {}, who = m.from === me ? "You" : nickOf(m.from), opp = m.from === me ? nickOf(other) : "you";
  if (g.event === "start") return `${who} started a chess game`;
  if (g.event === "resign") return `${who} resigned. ${m.from === me ? nickOf(other) + " wins" : "You win"}`;
  if (g.event === "mate") return `Checkmate! ${who} beat ${opp}`;
  if (g.event === "draw") return `Chess game ended in a draw (${g.why || "draw"})`;
  return "Chess";
}
async function logGame(event, extra = {}) {
  await addPing({ game: { kind: "chess", event, ...extra } }).catch(() => {});
}
$("messages").addEventListener("click", (e) => { if (e.target.closest("[data-game]")) openChess(); });
$("gameBar").addEventListener("click", () => openChess());
async function openChess() {
  try { await loadChess(); } catch (err) { console.warn(err); return toast("Couldn't load chess"); }
  if (!game() || game().status !== "active") { if (!game()) return newGame(); }
  $("gameScreen").classList.remove("hidden");
  renderBoard();
}
async function newGame() {
  await loadChess();
  // whoever lost (or didn't start) last time gets white
  const last = game(), white = last ? (last.white === me ? other : me) : me;
  const g = { kind: "chess", id: Date.now().toString(36), white, black: white === "a" ? "b" : "a", moves: [], status: "active", by: me, at: Date.now(), result: deleteField(), winner: deleteField() };
  await setDoc(stateRef, { game: g }, { merge: true });
  logGame("start", { white });
  gameSel = null;
  $("gameScreen").classList.remove("hidden");
  renderBoard();
}
function replay(g) {
  const c = new ChessLib();
  for (const mv of g.moves || []) { try { c.move(mv); } catch { break; } }
  return c;
}
function renderBoard() {
  const g = game(); if (!g || !ChessLib || $("gameScreen").classList.contains("hidden")) return;
  const c = replay(g), myColor = g.white === me ? "w" : "b", myTurn = g.status === "active" && c.turn() === myColor;
  const flip = myColor === "b";
  const hist = c.history({ verbose: true }), lastMv = hist[hist.length - 1];
  const legal = gameSel ? c.moves({ square: gameSel, verbose: true }) : [];
  const targets = new Map(legal.map((mv) => [mv.to, mv]));
  const checkSq = c.inCheck() ? c.board().flat().find((p) => p && p.type === "k" && p.color === c.turn())?.square : null;
  let html = "";
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const rank = flip ? r + 1 : 8 - r, file = flip ? 7 - f : f;
    const sq = "abcdefgh"[file] + rank, p = c.get(sq), dark = (file + rank) % 2 === 0;
    const cls = ["sq", dark ? "dark" : "light", gameSel === sq ? "sel" : "", lastMv && (lastMv.from === sq || lastMv.to === sq) ? "last" : "", targets.has(sq) ? (p ? "cap" : "dot") : "", checkSq === sq ? "check" : ""].join(" ");
    const coord = (f === 0 ? `<i class="rk">${rank}</i>` : "") + (r === 7 ? `<i class="fl">${"abcdefgh"[file]}</i>` : "");
    html += `<button type="button" class="${cls}" data-sq="${sq}">${coord}${p ? `<span class="pc ${p.color}">${GLYPH[p.type]}\uFE0E</span>` : ""}</button>`;
  }
  const key = `${g.id}:${hist.length}`, fresh = renderBoard.key && renderBoard.key !== key && renderBoard.key.startsWith(g.id + ":"); renderBoard.key = key;
  if (renderBoard.html === html && $("board").children.length) { /* the same board again: leave a gliding piece alone */ } else $("board").innerHTML = renderBoard.html = html;
  if (fresh && lastMv) { // the piece glides over from where it stood
    const at = (q) => $("board").querySelector(`[data-sq="${q}"]`), a = at(lastMv.from), b = at(lastMv.to), pc = b?.querySelector(".pc"); if (pc) { move(pc, { x: 0, y: 0 }, { preset: "screen", from: { x: a.offsetLeft - b.offsetLeft, y: a.offsetTop - b.offsetTop } }); b.style.zIndex = 2; }
    const rk = lastMv.san?.startsWith("O-O") && (lastMv.san === "O-O" ? ["h", "f"] : ["a", "d"]); if (rk) { const ra = at(rk[0] + lastMv.to[1]), rb = at(rk[1] + lastMv.to[1]); move(rb?.querySelector(".pc"), { x: 0 }, { preset: "screen", from: { x: ra.offsetLeft - rb.offsetLeft } }); }
    if (c.isCheckmate() && g.winner === me) won($("board")); if (c.inCheck()) haptic("firm");
  }
  $("board").classList.toggle("my-turn", myTurn);
  // captured pieces
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, cnt = { w: {}, b: {} };
  c.board().flat().forEach((p) => { if (p) cnt[p.color][p.type] = (cnt[p.color][p.type] || 0) + 1; });
  const taken = (col) => Object.keys(start).map((t) => GLYPH[t].repeat(Math.max(0, start[t] - (cnt[col][t] || 0)))).join("");
  const mat = (col) => Object.keys(start).reduce((s, t) => s + (cnt[col][t] || 0) * VAL[t], 0);
  const oppColor = myColor === "w" ? "b" : "w", diff = mat(myColor) - mat(oppColor);
  $("gameMeTaken").innerHTML = `<span class="pcs ${oppColor}">${taken(oppColor)}</span>${diff > 0 ? ` +${diff}` : ""}`;
  $("gameThemTaken").innerHTML = `<span class="pcs ${myColor}">${taken(myColor)}</span>${diff < 0 ? ` +${-diff}` : ""}`;
  $("gameThemName").textContent = nickOf(other);
  for (const [id, k] of [["gameThemAv", other], ["gameMeAv", me]]) { const av = $(id); av.className = `avatar p-${k}`; av.dataset.av = k; av.textContent = people[k].emoji; }
  paintAvatars();
  // status
  let st;
  if (g.status !== "active") st = g.result === "resign" ? (g.winner === me ? `${nickOf(other)} resigned. You win!` : "You resigned") : g.result === "mate" ? (g.winner === me ? "Checkmate. You win!" : `Checkmate. ${nickOf(other)} wins`) : `Draw (${g.result})`;
  else st = myTurn ? (c.inCheck() ? "Your move. You're in check!" : "Your move") : `${nickOf(other)}'s move…`;
  $("gameStatus").textContent = st;
  $("gameResign").classList.toggle("hidden", g.status !== "active");
  $("gameNew").classList.toggle("hidden", g.status === "active");
}
$("board").addEventListener("click", (e) => {
  const b = e.target.closest("[data-sq]"); const g = game(); if (!b || !g || g.status !== "active" || gamePending) return;
  const c = replay(g), myColor = g.white === me ? "w" : "b";
  if (c.turn() !== myColor) return toast(`It's ${nickOf(other)}'s move`);
  const sq = b.dataset.sq, p = c.get(sq);
  if (gameSel) {
    const opts = c.moves({ square: gameSel, verbose: true }).filter((mv) => mv.to === sq);
    if (opts.length) {
      if (opts.length > 1) return askPromotion(opts, (mv) => playMove(g, c, mv));
      return playMove(g, c, opts[0]);
    }
  }
  gameSel = p && p.color === myColor && gameSel !== sq ? sq : null;
  renderBoard();
});
// you won something
function won(el) { const b = el.getBoundingClientRect(); haptic("yes"); cheer(el); confetti(b.left + b.width / 2, b.top + Math.min(b.height / 2, 220)); }
function askPromotion(opts, done) {
  const pr = $("promo"), col = opts[0].color;
  pr.innerHTML = opts.map((mv) => `<button type="button" data-p="${mv.promotion}"><span class="pc ${col}">${GLYPH[mv.promotion]}\uFE0E</span></button>`).join("");
  pr.classList.remove("hidden");
  pr.onclick = (e) => { const b = e.target.closest("[data-p]"); if (!b) return; pr.classList.add("hidden"); done(opts.find((mv) => mv.promotion === b.dataset.p)); };
}
async function playMove(g, c, mv) {
  const res = c.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
  gameSel = null; haptic("tick");
  const upd = { ...g, moves: [...(g.moves || []), res.san], at: Date.now() };
  let end = null;
  if (c.isCheckmate()) end = { status: "over", result: "mate", winner: me };
  else if (c.isDraw() || c.isStalemate()) end = { status: "over", result: c.isStalemate() ? "stalemate" : c.isThreefoldRepetition() ? "repetition" : c.isInsufficientMaterial() ? "not enough pieces" : "50-move rule" };
  Object.assign(upd, end || {});
  gamePending = true;
  state.game = upd; renderBoard(); // show it right away
  try { await setDoc(stateRef, { game: upd }, { merge: true }); }
  catch { toast("Couldn't send your move"); }
  finally { gamePending = false; }
  if (end) logGame(end.result === "mate" ? "mate" : "draw", end.result === "mate" ? {} : { why: end.result });
}
$("gameResign").addEventListener("click", async (e) => {
  const b = e.currentTarget, g = game(); if (!g || g.status !== "active") return;
  if (!b.classList.contains("confirm")) { b.classList.add("confirm"); b.textContent = "Sure?"; setTimeout(() => { b.classList.remove("confirm"); b.textContent = "Resign"; }, 3000); return; }
  b.classList.remove("confirm"); b.textContent = "Resign";
  await setDoc(stateRef, { game: { ...g, status: "over", result: "resign", winner: other, at: Date.now() } }, { merge: true }).catch(() => toast("Couldn't resign"));
  logGame("resign");
});
$("gameNew").addEventListener("click", () => newGame());
$("gameClose").addEventListener("click", () => { $("gameScreen").classList.add("hidden"); gameSel = null; });
// called on every meta/state change: refresh the board, the chat bar, and tell you when they've moved
function onGameState() {
  const g = game(), bar = $("gameBar");
  if (!g || g.status !== "active") bar.classList.add("hidden");
  else {
    const n = (g.moves || []).length, whiteToMove = n % 2 === 0, myMove = (g.white === me) === whiteToMove;
    $("gameBarText").textContent = myMove ? "Your move" : `${nickOf(other)}'s move`;
    bar.classList.toggle("my-move", myMove);
    bar.classList.remove("hidden");
  }
  const sig = g ? `${g.id}:${(g.moves || []).length}:${g.status}` : null;
  if (gameSeen !== null && sig && sig !== gameSeen && g.status === "active" && (g.moves || []).length) {
    const n = g.moves.length, lastByWhite = n % 2 === 1, lastByMe = (g.white === me) === lastByWhite;
    if (!lastByMe && !(document.visibilityState === "visible" && !$("gameScreen").classList.contains("hidden")))
      notifyIncoming({ from: other, type: "text", text: `♟️ moved ${g.moves[n - 1]}. Your turn!` });
  }
  gameSeen = sig;
  if (ChessLib) renderBoard();
}

// ───────── games hub: 57 games for two, plus chess ─────────
// meta/state.play = { id, g, first, e, turn, over, win, r, at, by, p: { a, b } }.
// e is the whole game, encrypted (AAD "play:"+id); turn/over/win are copied out so the
// chat bar can say whose turn it is. In games where you both answer at once, each phone
// writes its own sealed answer to p[me], tagged with the round; once both answers for the
// round are in, a phone works out the result (the rules for that never use randomness).
let GAMES = null, GBYID = null;
const loadGames = async () => {
  if (!GAMES) { const [a, b] = await Promise.all([import("./games.js"), import("./games2.js")]); GAMES = [...a.BOARD, ...b.MORE]; GBYID = new Map(GAMES.map((g) => [g.id, g])); }
  return GAMES;
};
const HUB_CATS = ["All", "Board", "Dice & cards", "Word", "Party"];
let playS = null, playE = null, playId = null, playP = {}, playUi = {}, playBusy = false, playHtml = "", hubCat = "All", resolveT = 0, playChain = Promise.resolve(), playPrev = null;
let drawStrokes = [], drawCur = null;
const playDef = () => (state.play && GBYID?.get(state.play.g)) || null;
function playCtx(s) {
  const g = playDef(), sim = !!g?.simul?.(s), mineP = playP[me], theirP = playP[other];
  return { me, other, first: state.play?.first, my: !s.over && s.turn === me, nick: nickOf, you: (p) => (p === me ? "You" : esc(nickOf(p))), ui: playUi, rnd: Math.random,
    mine: sim && mineP?.r === s.r ? mineP.v : null, theirsIn: sim && theirP?.r === s.r };
}
const playSync = () => (playChain = playChain.then(playSyncNow).catch((e) => console.warn(e)));
async function playSyncNow() {
  const pl = state.play, ep = epoch;
  if (!pl?.id || !me) { playS = null; playId = null; paintPlayBar(); renderPlay(); return; }
  try { await loadGames(); } catch { return; }
  if (ep !== epoch) return;
  if (pl.id !== playId) { playId = pl.id; playUi = {}; playE = null; playS = null; playP = {}; drawStrokes = []; playHtml = ""; }
  if (e2eKey) {
    if (pl.e && pl.e !== playE) { try { playS = await unseal(e2eKey, pl.e, "play:" + pl.id); playE = pl.e; } catch { playS = null; } }
    for (const k of ["a", "b"]) {
      const raw = pl.p?.[k];
      if (!raw) { delete playP[k]; continue; }
      if (playP[k]?.raw === raw) continue;
      try { playP[k] = { raw, ...(await unseal(e2eKey, raw, `play:${pl.id}:${k}`)) }; } catch { delete playP[k]; }
    }
  }
  if (ep !== epoch) { playS = playE = playId = null; playP = {}; if (me) playSync(); return; }
  maybeResolve(); paintPlayBar(); renderPlay(); playNotify();
}
// both answers are in: the phone that answered last works it out; the other one steps in if that doesn't happen
function maybeResolve() {
  clearTimeout(resolveT);
  const g = playDef(), s = playS; if (!g || !s || s.over || !g.simul?.(s)) return;
  const a = playP.a, b = playP.b; if (!a || !b || a.r !== s.r || b.r !== s.r) return;
  const r = s.r, last = (playP[me].at || 0) >= (playP[other].at || 0);
  resolveT = setTimeout(async () => {
    const s2 = playS; if (!s2 || s2.r !== r || s2.over || playBusy) return;
    const base = structuredClone(s2); base.say = ""; delete base.sayBy;
    await writePlay(g.resolve(base, { a: playP.a.v, b: playP.b.v }, playCtx(s2)));
  }, last ? 0 : 2500);
}
async function writePlay(n) {
  const pl = state.play; if (!pl || !e2eKey) return;
  const wasOver = !!playS?.over;
  const e = await seal(e2eKey, n, "play:" + pl.id);
  const up = { e, turn: n.turn ?? null, over: !!n.over, win: n.win ?? null, r: n.r ?? 0, at: Date.now() };
  playS = n; playE = e; state.play = { ...pl, ...up };
  paintPlayBar(); renderPlay();
  playBusy = true;
  try { await setDoc(stateRef, { play: up }, { merge: true }); } catch { toast("Couldn't send that move"); } finally { playBusy = false; }
  if (n.over && !wasOver) logPlay("end", { win: n.ended ? null : n.win ?? null });
}
async function logPlay(event, extra = {}) {
  const g = playDef(); if (!g) return;
  await addPing({ play: { g: g.id, name: g.name, event, ...extra } }).catch(() => {});
}
function playLine(m) {
  const p = m.play || {}, name = String(p.name || "a game"), who = m.from === me ? "You" : nickOf(m.from);
  if (p.event === "start") return `${who} started ${name}`;
  if (p.win === "draw") return GBYID?.get(p.g)?.endless || GBYID?.get(p.g)?.coop ? `${name}: finished` : `${name} ended in a draw`;
  if (p.win === me) return `You won ${name}!`;
  if (p.win === other) return `${nickOf(other)} won ${name}`;
  return `${who} ended ${name}`;
}
async function startPlay(gid) {
  if (!me) return;
  if (!e2eKey) return showE2e();
  await loadGames(); const g = GBYID.get(gid); if (!g) return;
  const last = state.play, first = last?.first === me ? other : me;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const s = g.init({ first, rnd: Math.random });
  const e = await seal(e2eKey, s, "play:" + id);
  const pl = { id, g: gid, first, e, turn: s.turn ?? null, over: false, win: null, r: s.r ?? 0, by: me, at: Date.now() };
  playId = id; playUi = {}; playS = s; playE = e; playP = {}; drawStrokes = []; playHtml = "";
  state.play = { ...pl, p: {} };
  openPlayScreen();
  try { await setDoc(stateRef, { play: { ...pl, p: deleteField() } }, { merge: true }); } catch { return toast("Couldn't start the game"); }
  logPlay("start");
}
async function pgMove(d) {
  const g = playDef(), s = playS; if (!g || !s || s.over || playBusy) return;
  const c = playCtx(s);
  if (g.simul?.(s)) {
    if (c.mine != null) return;
    const v = g.submit(structuredClone(s), d, c); if (typeof v === "string") return toast(v);
    const pl = state.play, at = Date.now(), raw = await seal(e2eKey, { r: s.r, v: v.v, at }, `play:${pl.id}:${me}`);
    playP[me] = { raw, r: s.r, v: v.v, at }; haptic("tick");
    paintPlayBar(); renderPlay();
    try { await setDoc(stateRef, { play: { p: { [me]: raw } } }, { merge: true }); } catch { toast("Couldn't send your answer"); }
    maybeResolve(); return;
  }
  if (s.turn !== me) return toast(`It's ${nickOf(other)}'s turn`);
  const n = structuredClone(s); n.say = ""; n.sayBy = me;
  const r = g.act(n, d, c); if (typeof r === "string") return toast(r);
  haptic("tick");
  if (d.pic) drawStrokes = [];
  $("playBody").querySelectorAll("input:not([type=hidden]):not([type=radio]),textarea").forEach((i) => (i.value = ""));
  await writePlay(r);
}
function playStatus(g, s, c) {
  if (s.over) return s.ended ? `${s.endedBy === me ? "You" : nickOf(s.endedBy)} ended the game` : s.win === "draw" ? (g.endless || g.coop ? "Finished" : "It's a draw") : s.win === me ? "You win!" : `${nickOf(s.win)} wins`;
  if (g.simul?.(s)) return c.mine != null ? (c.theirsIn ? "Revealing…" : `Waiting for ${nickOf(other)}…`) : c.theirsIn ? `${nickOf(other)} is ready. Your pick` : "Your pick";
  return s.turn === me ? "Your turn" : `${nickOf(other)}'s turn`;
}
function openPlayScreen() {
  $("hubScreen").classList.add("hidden"); $("playHowText").classList.add("hidden");
  $("playScreen").classList.remove("hidden"); openSide(false); playHtml = ""; renderPlay();
}
// after a move the board is drawn anew: what moved glides over, what is new pops in
const CELLS = ".pg-cell, .hx, .mo-pt, .pit, .sow-store";
function settlePieces(body, was) {
  if (reduced()) return; const cells = [...body.querySelectorAll(CELLS)]; if (cells.length !== was.length || cells.length > 260) return;
  const diff = cells.map((n, i) => i).filter((i) => cells[i].innerHTML !== was[i][0]); if (diff.length > 24) return;
  for (const i of diff) {
    const p = cells[i].firstElementChild, inner = cells[i].innerHTML; if (!p || /\b(drop|flip)\b/.test(p.className?.baseVal ?? p.className)) continue;
    const from = diff.filter((k) => k !== i && was[k][0] === inner && !cells[k].innerHTML); // it was there a moment ago, and that place is empty now
    if (from.length === 1) { const a = was[from[0]][1], b = cells[i].getBoundingClientRect(); move(p, { x: 0, y: 0 }, { preset: "screen", from: { x: a.left - b.left, y: a.top - b.top } }); } else if (!was[i][0]) pop(p, .3);
  }
}
function renderPlay() {
  if ($("playScreen").classList.contains("hidden")) return;
  const g = playDef(), s = playS, body = $("playBody");
  $("playTitle").textContent = g?.name || "Games";
  if (!g || !s) { $("playStatus").textContent = ""; $("playSay").textContent = ""; body.innerHTML = `<p class="muted pg-note">${e2eKey ? "Loading the game…" : "Unlock your messages to play."}</p>`; playHtml = ""; return; }
  const c = playCtx(s);
  $("playStatus").textContent = playStatus(g, s, c);
  $("playScreen").classList.toggle("my-turn", !s.over && (c.my || (g.simul?.(s) && c.mine == null)));
  $("playHowText").textContent = g.how;
  $("playSay").textContent = s.say && s.sayBy ? `${s.sayBy === me ? "You" : nickOf(s.sayBy)} ${s.say}` : "";
  let html; try { html = g.view(s, c); } catch (err) { console.warn(err); html = `<p class="pg-note">Something went wrong showing this game.</p>`; }
  if (html !== playHtml) {
    const keep = {}, foc = document.activeElement?.closest?.("#playBody") ? document.activeElement.name : null;
    body.querySelectorAll("input[name]:not([type=hidden]):not([type=radio]),textarea[name]").forEach((i) => { if (i.value) keep[i.name] = i.value; });
    const before = playHtml && [...body.querySelectorAll(CELLS)].map((n) => [n.innerHTML, n.getBoundingClientRect()]); body.innerHTML = html; playHtml = html; if (before) settlePieces(body, before);
    for (const [k, v] of Object.entries(keep)) { const i = body.querySelector(`[name="${CSS.escape(k)}"]`); if (i && !i.value && i.type !== "hidden") i.value = v; }
    if (foc) body.querySelector(`[name="${CSS.escape(foc)}"]`)?.focus();
    mountPlay(body);
  }
  if (s.over && renderPlay.open === state.play.id) { cheer($("playStatus")); if (s.win === me && !s.ended) won(body); }
  renderPlay.open = s.over ? "" : state.play.id;
  $("playAgain").classList.toggle("hidden", !s.over);
  $("playOther").classList.toggle("hidden", !s.over);
  $("playEnd").classList.toggle("hidden", !!s.over);
}
// Draw and Guess: strokes are kept as points from 0 to 255 so a drawing stays small
const drawPt = (e, cv) => { const r = cv.getBoundingClientRect(); return [Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 255), Math.round(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * 255)]; };
function paintStrokes(cv, strokes) {
  const x = cv.getContext("2d"), w = cv.width, h = cv.height;
  x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
  x.strokeStyle = "#1d1b26"; x.lineWidth = w / 110; x.lineCap = x.lineJoin = "round";
  for (const st of strokes) {
    if (!st.length) continue;
    x.beginPath(); x.moveTo(st[0][0] / 255 * w, st[0][1] / 255 * h);
    if (st.length === 1) x.lineTo(st[0][0] / 255 * w + 0.1, st[0][1] / 255 * h);
    for (const p of st.slice(1)) x.lineTo(p[0] / 255 * w, p[1] / 255 * h);
    x.stroke();
  }
}
function encodeStrokes(strokes) {
  let st = strokes.filter((s) => s.length), out = "";
  for (let k = 0; k < 6; k++) {
    out = st.map((s) => s.map((p) => p.join(",")).join(",")).join(";");
    if (out.length <= 14000) return out;
    st = st.map((s) => s.filter((_, i) => i % 2 === 0 || i === s.length - 1));
  }
  return out.slice(0, 14000).replace(/[,;]\d*$/, "");
}
const decodeStrokes = (t) => String(t || "").split(";").map((s) => { const n = s.split(",").map(Number), pts = []; for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]); return pts; });
function mountPlay(root) {
  for (const cv of root.querySelectorAll("canvas[data-show]")) paintStrokes(cv, decodeStrokes(cv.dataset.show));
  for (const cv of root.querySelectorAll("canvas[data-draw]")) {
    paintStrokes(cv, drawStrokes);
    cv.onpointerdown = (e) => { e.preventDefault(); cv.setPointerCapture?.(e.pointerId); drawCur = [drawPt(e, cv)]; drawStrokes.push(drawCur); paintStrokes(cv, drawStrokes); };
    cv.onpointermove = (e) => { if (!drawCur) return; const p = drawPt(e, cv), q = drawCur[drawCur.length - 1]; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 2) return; drawCur.push(p); paintStrokes(cv, drawStrokes); };
    cv.onpointerup = cv.onpointercancel = () => { drawCur = null; };
  }
}
$("playBody").addEventListener("click", (e) => {
  const u = e.target.closest("[data-ui]");
  if (u) { const [k, ...rest] = u.dataset.ui.split(":"); if (k === "clear") drawStrokes = []; else playUi[k] = rest.join(":"); playHtml = ""; renderPlay(); return; }
  const b = e.target.closest("[data-mv]"); if (!b || b.disabled) return;
  const d = { mv: b.dataset.mv };
  if (b.dataset.with === "pic") { if (!drawStrokes.some((s) => s.length)) return toast("Draw something first"); d.pic = encodeStrokes(drawStrokes); }
  pgMove(d);
});
$("playBody").addEventListener("submit", (e) => {
  const f = e.target.closest("form[data-pform]"); if (!f) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(f));
  if (e.submitter?.name) d[e.submitter.name] = e.submitter.value;
  pgMove(d);
});
$("playHow").addEventListener("click", () => $("playHowText").classList.toggle("hidden"));
$("playClose").addEventListener("click", () => { $("playScreen").classList.add("hidden"); playHtml = ""; });
$("playAgain").addEventListener("click", () => { const g = playDef(); if (g) startPlay(g.id); });
$("playOther").addEventListener("click", () => { $("playScreen").classList.add("hidden"); openGames(); });
$("playEnd").addEventListener("click", async (e) => {
  const b = e.currentTarget, s = playS; if (!s || s.over) return;
  if (!b.classList.contains("confirm")) { b.classList.add("confirm"); b.textContent = "End it?"; setTimeout(() => { b.classList.remove("confirm"); b.textContent = "End game"; }, 3000); return; }
  b.classList.remove("confirm"); b.textContent = "End game";
  const n = structuredClone(s); Object.assign(n, { over: true, ended: true, endedBy: me, turn: null, win: null, say: "" });
  await writePlay(n);
});
$("playBar").addEventListener("click", () => openPlayScreen());
function paintPlayBar() {
  const pl = state.play, bar = $("playBar"), g = playDef();
  if (!pl || !g || pl.over || !me) { bar.classList.add("hidden"); return; }
  const s = playS && playId === pl.id ? playS : null;
  let txt, mine;
  if (s && g.simul?.(s)) { const c = playCtx(s); mine = c.mine == null; txt = mine ? (c.theirsIn ? `${nickOf(other)} answered. Your pick` : "Your pick") : `Waiting for ${nickOf(other)}`; }
  else { mine = pl.turn === me; txt = mine ? "Your turn" : `${nickOf(other)}'s turn`; }
  $("playBarTitle").textContent = g.name; $("playBarText").textContent = txt;
  bar.classList.toggle("my-move", mine); bar.classList.remove("hidden");
}
// tell you when it's your go (not while you're looking at the game)
function playNotify() {
  const pl = state.play, g = playDef(), s = playS;
  const now = pl && s && playId === pl.id ? { id: pl.id, turn: pl.turn, theirs: !!playCtx(s).theirsIn, over: !!pl.over } : null;
  const prev = playPrev; playPrev = now;
  if (!now || !prev || prev.id !== now.id || now.over) return;
  if (document.visibilityState === "visible" && !$("playScreen").classList.contains("hidden")) return;
  const sim = g.simul?.(s);
  if (!sim && now.turn === me && prev.turn !== me) notifyIncoming({ from: other, type: "text", text: `🎮 ${g.name}: your turn` });
  else if (sim && now.theirs && !prev.theirs && playCtx(s).mine == null) notifyIncoming({ from: other, type: "text", text: `🎮 ${g.name}: answered, your pick` });
}
// the hub
async function openGames() {
  if (!me) return;
  try { await loadGames(); } catch { return toast("Couldn't load the games"); }
  $("hubList").dataset.cat = ""; $("hubScreen").classList.remove("hidden"); openSide(false); paintHub();
}
function paintHub() {
  if ($("hubScreen").classList.contains("hidden") || !GAMES) return;
  $("hubSub").textContent = `${GAMES.length + 1} games for the two of you`;
  $("hubTabs").innerHTML = HUB_CATS.map((k) => `<button type="button" role="tab" class="${k === hubCat ? "on" : ""}" data-cat="${esc(k)}">${esc(k)}</button>`).join("");
  const pl = state.play, live = pl && !pl.over ? pl.g : null, ch = game(), chessLive = ch?.status === "active";
  const item = (id, icon, name, blurb, now) => `<button type="button" class="hub-game${now ? " live" : ""}" data-play="${esc(id)}"><span class="hg-pic"><img loading="lazy" decoding="async" alt="" src="assets/games/${esc(id)}.webp" />${now ? `<i class="hg-live">${ic("play", "fill")} Playing</i>` : ""}</span><span class="hg-txt"><b><span class="hg-ico">${ic(icon)}</span>${esc(name)}</b><small>${now ? "In progress · tap to continue" : esc(blurb)}</small></span></button>`;
  const chess = item("chess", "pawn", "Chess", "The real thing, with every rule.", chessLive);
  let html = "";
  if (live || chessLive) html += `<div class="hub-sec">Playing now</div><div class="hub-grid">${live ? item(live, GBYID.get(live).icon, GBYID.get(live).name, "", true) : ""}${chessLive ? chess : ""}</div>`;
  for (const cat of HUB_CATS.slice(1)) {
    if (hubCat !== "All" && hubCat !== cat) continue;
    const list = GAMES.filter((g) => g.cat === cat);
    html += `<div class="hub-sec">${esc(cat)} <small>${list.length + (cat === "Board" ? 1 : 0)}</small></div><div class="hub-grid">${cat === "Board" ? chess : ""}${list.map((g) => item(g.id, g.icon, g.name, g.blurb, g.id === live)).join("")}</div>`;
  }
  const same = $("hubList").dataset.cat === hubCat; $("hubList").classList.toggle("still", same); $("hubList").dataset.cat = hubCat; $("hubList").innerHTML = html;
}
$("hubTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-cat]"); if (!b) return; hubCat = b.dataset.cat; paintHub(); $("hubList").scrollTop = 0; });
$("hubList").addEventListener("click", (e) => {
  const b = e.target.closest("[data-play]"); if (!b) return;
  const id = b.dataset.play;
  if (id === "chess") { $("hubScreen").classList.add("hidden"); return openChess(); }
  const pl = state.play, live = pl && !pl.over ? pl.g : null;
  if (live === id) return openPlayScreen();
  if (live && !b.classList.contains("confirm")) {
    b.classList.add("confirm"); b.querySelector("small").textContent = `Tap again to end ${GBYID.get(live)?.name || "the other game"} and start this`;
    setTimeout(() => paintHub(), 3500); return;
  }
  startPlay(id);
});
$("hubClose").addEventListener("click", () => $("hubScreen").classList.add("hidden"));

// ───────── watch YouTube together ─────────
// meta/state.watch = { vid, t, playing, atL, sk, by, title, id }: where the video
// was (t seconds) and whether it was playing, at the writer's clock time atL.
// sk is the writer's clock offset from Firebase's, so the other phone can work
// out how far the video has moved since. Each phone keeps its player within
// about a second of that; play, pause and skipping on either side update it.
const YT_RE = /(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/i;
// "?t=90", "&t=1m30s", "&start=90": start there
const ytStart = (s) => { const m = String(s || "").match(/[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?\b/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const ytId = (s) => { const t = String(s || "").trim(); return (t.match(YT_RE) || [])[1] || (/^[\w-]{11}$/.test(t) ? t : null); };
// the video and its title are encrypted (field e); only timing is readable to Firebase
// e also holds the queue ("up next") and whether it's music
let wPlain = { e: null, vid: null, title: "", q: [], music: false };
const W = () => { const w = state.watch; return w?.e && w.e === wPlain.e && wPlain.vid ? { ...w, vid: wPlain.vid, title: wPlain.title, q: wPlain.q, music: wPlain.music } : null; };
const cleanQ = (q) => (Array.isArray(q) ? q : []).map((x) => ({ vid: ytId(x?.vid), title: String(x?.title || "").slice(0, 120) })).filter((x) => x.vid).slice(0, 50);
const sealWatch = async (vid, title, q = [], music = false) => { q = cleanQ(q); const e = await seal(e2eKey, { vid, title, q, m: music ? 1 : 0 }, "watch"); wPlain = { e, vid, title, q, music }; return e; };
let yt = null, ytApi = null, ytVid = null, applying = 0, watchHidden = false, watchSeen = null, watchTick = null;
const nowSrv = () => Date.now() + clockSkew;
const wAt = (w) => (Number(w.atL) || Date.now()) + (Number(w.sk) || 0);
const wPos = (w) => (Number(w.t) || 0) + (w.playing ? Math.max(0, nowSrv() - wAt(w)) / 1000 : 0);
// The apps (app:// and https://localhost) get YouTube "error 153", so they play
// through web/yt.html on the website, which looks like a YouTube player here.
const YT_PROXY = "https://kishararansara.github.io/menuli/yt.html", YT_PROXY_O = new URL(YT_PROXY).origin;
const ytViaProxy = () => (!!window.Capacitor?.isNativePlatform?.() || !!window.desktop) && location.origin !== YT_PROXY_O;
class YtProxy {
  constructor(vid, start, ev) {
    this.s = -1; this.t = start; this.at = Date.now(); this.title = "";
    const f = document.createElement("iframe");
    f.id = "ytHost"; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.src = `${YT_PROXY}?v=${encodeURIComponent(vid)}&start=${Math.floor(start)}`;
    $("ytHost").replaceWith(f); this.f = f;
    this.on = (e) => {
      if (e.source !== f.contentWindow || e.origin !== YT_PROXY_O || !e.data?.menuliYt) return;
      const m = e.data;
      if (m.type === "tick") { this.s = m.s; this.t = +m.t || 0; this.at = Date.now(); if (m.title) this.title = String(m.title); }
      else if (m.type === "ready") ev.onReady?.();
      else if (m.type === "state") { this.s = m.data; ev.onStateChange?.({ data: m.data }); }
      else if (m.type === "error") ev.onError?.({ data: m.data });
    };
    addEventListener("message", this.on);
  }
  cmd(m) { this.f.contentWindow?.postMessage(m, YT_PROXY_O); }
  getPlayerState() { return this.s; }
  getCurrentTime() { return this.s === 1 ? this.t + (Date.now() - this.at) / 1000 : this.t; }
  getVideoData() { return { title: this.title }; }
  playVideo() { this.cmd({ cmd: "play" }); }
  pauseVideo() { this.cmd({ cmd: "pause" }); }
  seekTo(t) { this.t = t; this.at = Date.now(); this.cmd({ cmd: "seek", t }); }
  loadVideoById(o) { this.t = o.startSeconds || 0; this.at = Date.now(); this.cmd({ cmd: "load", v: o.videoId, t: o.startSeconds }); }
  destroy() { removeEventListener("message", this.on); this.f.remove(); }
}
function loadYT() {
  if (ytViaProxy()) return Promise.resolve();
  return ytApi ||= new Promise((res, rej) => {
    if (window.YT?.Player) return res();
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); res(); };
    const sc = document.createElement("script"); sc.src = "https://www.youtube.com/iframe_api"; sc.async = true;
    sc.onerror = () => { ytApi = null; rej(new Error("youtube")); };
    document.head.appendChild(sc);
    setTimeout(() => { if (!window.YT?.Player) { ytApi = null; rej(new Error("youtube timeout")); } }, 15000);
  });
}
async function writeWatch(patch, plainPatch) {
  if (!W()) return;
  const { title, ...rest } = patch;
  const next = { ...state.watch, ...rest, atL: Date.now(), sk: clockSkew, by: me };
  if (title !== undefined || plainPatch) {
    if (!e2eKey) return;
    const p = { vid: wPlain.vid, title: title ?? wPlain.title, q: wPlain.q, ...plainPatch };
    next.e = await sealWatch(p.vid, p.title, p.q, wPlain.music);
  }
  state.watch = next; // act on it right away here
  setDoc(stateRef, { watch: next }, { merge: true }).catch(() => toast("Couldn't sync the video"));
}
// ───────── the YouTube screen ─────────
// A full-screen, YouTube-style place to find something to watch or listen to together:
// a home feed of what's popular (by topic), search, channel pages, and a "now playing"
// page under the shared player with what's up next and more to watch.
// Everything comes from the YouTube Data API (free daily quota) with the project's Google
// API key. Results are cached, and a search only happens when you press Search.
const YT_API = "https://www.googleapis.com/youtube/v3/";
const ytCache = new Map();
let ytSeq = 0;
async function ytData(path, params) {
  const url = `${YT_API}${path}?${new URLSearchParams({ ...params, key: firebaseConfig.apiKey })}`;
  const hit = ytCache.get(url); if (hit && Date.now() - hit.at < 3 * 3600e3) return hit.data;
  const r = await fetch(url);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const why = data?.error?.errors?.[0]?.reason || data?.error?.status || String(r.status); throw Object.assign(new Error(why), { why, status: r.status }); }
  ytCache.set(url, { at: Date.now(), data }); if (ytCache.size > 80) ytCache.delete(ytCache.keys().next().value);
  return data;
}
const unent = (t) => { const d = document.createElement("textarea"); d.innerHTML = String(t || ""); return d.value; };
const isoDur = (d) => { const m = String(d || "").match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); if (!m) return ""; const s = (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0); if (!s) return d === "P0D" ? "Live" : ""; const h = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60; return h ? `${h}:${pad2(mm)}:${pad2(ss)}` : `${mm}:${pad2(ss)}`; };
const ytNum = (n) => { n = +n || 0; for (const [d, u] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]]) if (n >= d) { const x = n / d; return (x < 10 ? Math.floor(x * 10) / 10 : Math.floor(x)) + u; } return String(n); };
const ytAgo = (iso) => { const s = (Date.now() - Date.parse(iso)) / 1000; if (!(s >= 0)) return ""; for (const [d, n] of [[31536000, "year"], [2592000, "month"], [604800, "week"], [86400, "day"], [3600, "hour"], [60, "minute"]]) if (s >= d) { const k = Math.floor(s / d); return `${k} ${n}${k > 1 ? "s" : ""} ago`; } return "just now"; };
const ytRecent = () => { try { return JSON.parse(localStorage.getItem(lk("menuli.ytRecent")) || "[]"); } catch { return []; } };
function ytRemember(v) { if (!v?.vid) return; const { vid, title, ch, chId, dur } = v; const list = [{ vid, title, ch, chId, dur }, ...ytRecent().filter((x) => x.vid !== vid)].slice(0, 12); localStorage.setItem(lk("menuli.ytRecent"), JSON.stringify(list)); }
function ytErrorText(why) {
  if (/quota/i.test(why)) return "YouTube's free daily limit is used up. It resets tomorrow; pasting a link in the search box still works.";
  if (/accessNotConfigured|SERVICE_DISABLED|disabled|blocked|PERMISSION_DENIED|forbidden|403/i.test(why)) return "YouTube browsing isn't switched on for this app yet. Pasting a link in the search box still works.";
  return "Couldn't reach YouTube. Check your connection and try again.";
}
// topics on the home screen (YouTube's own categories; "popular" is for Sri Lanka)
const YT_CATS = [["", "All"], ["10", "Music"], ["20", "Gaming"], ["17", "Sports"], ["24", "Entertainment"], ["23", "Comedy"], ["1", "Movies & animation"], ["25", "News"], ["27", "Learning"], ["28", "Science & tech"], ["26", "Style & how-to"], ["2", "Cars"], ["15", "Animals"], ["19", "Travel"], ["22", "Vlogs"]];
const ytInfo = new Map();   // video id → what we know about it
const ytChans = new Map();  // channel id → { img, subs, vids, name }
let yv = null, ytStack = [], ytMusic = false, ytNext = null, ytLoading = false;
function ytItem(x) {
  const s = x.snippet || {};
  const v = { vid: x.id, title: unent(s.title), ch: unent(s.channelTitle), chId: s.channelId || "", dur: s.liveBroadcastContent === "live" ? "Live" : isoDur(x.contentDetails?.duration), views: x.statistics?.viewCount || "", at: s.publishedAt || "", cat: s.categoryId || "" };
  ytInfo.set(v.vid, v); ytTitles.set(v.vid, v.title); return v;
}
// full details for some videos (one quota unit for up to 50)
async function ytVideos(ids) {
  ids = ids.filter(Boolean); if (!ids.length) return [];
  const d = await ytData("videos", { part: "snippet,contentDetails,statistics", id: ids.join(","), maxResults: 50 });
  const by = new Map((d.items || []).map((x) => [x.id, ytItem(x)]));
  return ids.map((id) => by.get(id)).filter(Boolean);
}
// channel pictures and subscriber counts, then put the pictures in place
async function ytFillChannels(ids) {
  ids = [...new Set(ids.filter((id) => id && !ytChans.has(id)))].slice(0, 50);
  if (ids.length) {
    try {
      const d = await ytData("channels", { part: "snippet,statistics", id: ids.join(","), maxResults: 50 });
      for (const c of d.items || []) ytChans.set(c.id, { img: c.snippet?.thumbnails?.default?.url || "", name: unent(c.snippet?.title), subs: c.statistics?.hiddenSubscriberCount ? "" : c.statistics?.subscriberCount, vids: c.statistics?.videoCount });
    } catch { /* pictures are a nice-to-have */ }
  }
  for (const b of document.querySelectorAll("#ytScreen .yt-av[data-ytch]:not(.has)")) {
    const c = ytChans.get(b.dataset.ytch); if (!c?.img) continue;
    b.classList.add("has"); b.innerHTML = `<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(c.img)}" />`;
  }
  for (const s of document.querySelectorAll("#ytScreen [data-subs]")) { const c = ytChans.get(s.dataset.subs); if (c?.subs) s.textContent = `${ytNum(c.subs)} subscribers`; }
}
const ytMeta = (v, withCh = true) => [withCh && v.ch, v.views && `${ytNum(v.views)} views`, v.at && ytAgo(v.at)].filter(Boolean).map(esc).join(" · ");
const ytDurTag = (v) => v.dur ? `<i class="${v.dur === "Live" ? "live" : ""}">${esc(v.dur)}</i>` : "";
const ytAvatar = (v) => {
  const c = ytChans.get(v.chId), letter = esc((v.ch || "?").trim().charAt(0).toUpperCase());
  if (!v.chId) return `<span class="yt-av">${letter}</span>`;
  return `<button type="button" class="yt-av${c?.img ? " has" : ""}" data-ytch="${esc(v.chId)}" data-chname="${esc(v.ch)}" aria-label="Open ${esc(v.ch)}">${c?.img ? `<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(c.img)}" />` : letter}</button>`;
};
const ytQueueBtn = () => W() ? `<button type="button" class="icon-btn yt-qbtn" data-ytgo="queue" aria-label="Add to up next" title="Add to up next">${ic("plus")}</button>` : "";
function ytCard(v, i = 0) {
  return `<article class="yt-card" style="--i:${Math.min(i, 8)}" data-vid="${esc(v.vid)}">
    <button type="button" class="yt-cthumb" data-ytgo="now" aria-label="Play ${esc(v.title)}"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.vid)}/hqdefault.jpg" />${ytDurTag(v)}</button>
    <div class="yt-cinfo">${ytAvatar(v)}<button type="button" class="yt-ctext" data-ytgo="now"><b>${esc(v.title)}</b><small>${ytMeta(v)}</small></button>${ytQueueBtn()}</div>
  </article>`;
}
function ytMini(v) {
  return `<article class="yt-mini" data-vid="${esc(v.vid)}">
    <button type="button" class="yt-cthumb" data-ytgo="now" aria-label="Play ${esc(v.title)}"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.vid)}/mqdefault.jpg" />${ytDurTag(v)}</button>
    <button type="button" class="yt-ctext" data-ytgo="now"><b>${esc(v.title)}</b><small>${esc(v.ch || "")}</small></button>
  </article>`;
}
const ytShelf = (title, list) => list.length ? `<section class="yt-shelf"><h3>${title}</h3><div class="yt-shelf-row">${list.map(ytMini).join("")}</div></section>` : "";
const ytWait = `<div class="yt-wait"><span class="spin"></span></div>`;

function openYt(music = false, view) {
  const w = W(); if (w) music = w.music;
  ytMusic = music; ytStack = []; yv = null;
  const s = $("ytScreen");
  s.classList.toggle("music", music); s.classList.remove("hidden"); openSide(false);
  $("ytQ").value = ""; $("ytQ").placeholder = music ? "Search songs and artists" : "Search YouTube";
  ytGo(view && (view.k !== "now" || w) ? view : { k: "home", cat: music ? "10" : "" });
}
function ytGo(v, replace) {
  if (yv?.k === "now" && v.k === "now") replace = true; // one "now playing" page is enough
  if (yv && !replace) { yv.scroll = $("ytScreen").scrollTop; ytStack.push(yv); }
  if (v.k === "now") ytStack = ytStack.filter((x) => x.k !== "now");
  yv = v; ytRender();
}
function ytBack() { if (!ytStack.length) return closeYt(); yv = ytStack.pop(); if (yv.k === "now" && !W()) return ytBack(); ytRender(); }
function closeYt() {
  $("ytScreen").classList.add("hidden"); ++ytSeq; yv = null; ytStack = [];
  ytNowMode(false);
}
// "now playing": the shared player sits on top of this screen
function ytNowMode(on) {
  const was = document.documentElement.classList.contains("ytnow"), pane = $("watchPanel"), a = was !== on && !pane.classList.contains("hidden") && pane.querySelector(".watch-frame").getBoundingClientRect();
  document.documentElement.classList.toggle("ytnow", on);
  if (a?.width) { const f = pane.querySelector(".watch-frame"), b = f.getBoundingClientRect(); if (b.width) move(f, { x: 0, y: 0, scale: 1 }, { from: { x: a.left + a.width / 2 - b.left - b.width / 2, y: a.top + a.height / 2 - b.top - b.height / 2, scale: a.width / b.width } }); }
  $("ytScreen").classList.toggle("now", on);
  if (on && !was) openWatch();
}
function ytRender() {
  const v = yv, s = $("ytScreen"); if (!v) return;
  ytNext = null; ytLoading = false;
  ytNowMode(v.k === "now");
  $("ytChips").classList.toggle("hidden", v.k !== "home");
  if (v.k === "home") {
    $("ytChips").innerHTML = (ytMusic ? [["10", "Popular"], ["", "Everything"]] : YT_CATS).map(([id, name]) => `<button type="button" class="${id === v.cat ? "on" : ""}" data-ytcat="${id}">${name}</button>`).join("");
    $("ytChips").querySelector(".on")?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }
  if (v.k !== "search" && document.activeElement !== $("ytQ")) $("ytQ").value = "";
  s.scrollTop = 0;
  paintYtMini();
  if (v.k === "now") return ytRenderNow();
  let head = "";
  if (v.k === "home" && v.cat === (ytMusic ? "10" : "")) head = ytShelf(ytMusic ? "Played recently" : "Watched recently", ytRecent().slice(0, 10));
  if (v.k === "search") head = `<h3 class="yt-h">Results for “${esc(v.q)}”</h3>`;
  if (v.k === "ch") {
    const c = ytChans.get(v.id) || {};
    head = `<div class="yt-chan">${ytAvatar({ chId: v.id, ch: c.name || v.name })}<div><b>${esc(c.name || v.name || "Channel")}</b><small data-subs="${esc(v.id)}">${c.subs ? `${ytNum(c.subs)} subscribers` : ""}</small></div></div><h3 class="yt-h">Videos</h3>`;
    ytFillChannels([v.id]);
  }
  $("ytFeed").innerHTML = `${head}<div class="yt-list" id="ytList">${ytWait}</div><div class="yt-more" id="ytMore"></div>`;
  ytLoad(false);
}
async function ytLoad(more) {
  const v = yv; if (!v) return;
  if (more && (!ytNext || ytLoading)) return;
  const seq = more ? ytSeq : ++ytSeq, page = more ? { pageToken: ytNext } : {};
  ytLoading = true; if (more) $("ytMore").innerHTML = ytWait;
  try {
    let list = [], next = null;
    if (v.k === "home" || v.k === "now") {
      const chart = (cat) => ytData("videos", { part: "snippet,contentDetails,statistics", chart: "mostPopular", regionCode: "LK", maxResults: 20, ...(cat && { videoCategoryId: cat }), ...page });
      // under a video, fall back to everything popular when its topic has no chart here
      const d = await chart(v.cat).catch((err) => { if (v.k !== "now" || !v.cat || more) throw err; v.cat = ""; return chart(""); });
      list = (d.items || []).map(ytItem); next = d.nextPageToken;
    } else if (v.k === "search") {
      const d = await ytData("search", { part: "snippet", type: "video", videoEmbeddable: "true", maxResults: 20, q: v.q, ...(ytMusic && { videoCategoryId: 10 }), ...page });
      list = await ytVideos((d.items || []).map((x) => x.id?.videoId)); next = d.nextPageToken;
    } else if (v.k === "ch") {
      const d = await ytData("playlistItems", { part: "contentDetails", playlistId: "UU" + v.id.slice(2), maxResults: 20, ...page });
      list = await ytVideos((d.items || []).map((x) => x.contentDetails?.videoId)); next = d.nextPageToken;
    }
    if (seq !== ytSeq || yv !== v) return;
    if (v.k === "now") list = list.filter((x) => x.vid !== v.vid && !v.seen?.has(x.vid));
    ytNext = next || null;
    const box = $("ytList"), n = box.querySelectorAll(".yt-card").length;
    if (!more) box.innerHTML = list.length ? "" : `<p class="muted yt-msg">${v.k === "search" ? `No videos found for “${esc(v.q)}”.` : v.k === "ch" ? "No videos here." : "Nothing popular here right now. Try another topic or search."}</p>`;
    box.insertAdjacentHTML("beforeend", list.map((x, i) => ytCard(x, more ? 0 : i)).join(""));
    if (!more && v.scroll) { $("ytScreen").scrollTop = v.scroll; v.scroll = 0; }
    ytFillChannels(list.map((x) => x.chId));
    if (!list.length && n) ytNext = null;
  } catch (err) {
    if (seq !== ytSeq || yv !== v) return;
    const why = err.why || err.message;
    if (!more) $("ytList").innerHTML = `<p class="muted yt-msg">${err.status === 404 || /notFound/i.test(why) ? "Nothing popular here right now. Try another topic or search." : ytErrorText(why)}</p>`;
    ytNext = null;
  } finally {
    if (yv === v) { ytLoading = false; const m = $("ytMore"); if (m) m.innerHTML = ytNext ? `<button type="button" class="btn ghost small" data-ytmore>Show more</button>` : ""; }
  }
}
// load more as you scroll near the bottom
$("ytScreen").addEventListener("scroll", () => {
  const s = $("ytScreen"); if (ytNext && !ytLoading && s.scrollTop + s.clientHeight > s.scrollHeight - 700) ytLoad(true);
}, { passive: true });

// the page under the player: what's playing, up next, more from the channel, more like it
async function ytRenderNow() {
  const w = W(), v = yv; if (!w) return ytBack();
  const tok = v.tok = {}, vid = w.vid, live = () => yv === v && v.tok === tok;
  v.vid = vid; v.seen = new Set([vid]);
  let info = ytInfo.get(vid);
  const paint = () => {
    const x = info || { vid, title: w.title, ch: "" };
    $("ytFeed").innerHTML = `<div class="yt-now">
      <h2>${esc(x.title || w.title || (w.music ? "A song" : "A video"))}</h2>
      <div class="yt-now-meta"><span class="yt-live" id="ytNowLive"></span>${ytMeta(x, false)}</div>
      ${x.ch ? `<div class="yt-now-ch">${ytAvatar(x)}<button type="button" class="yt-now-chname"${x.chId ? ` data-ytch="${esc(x.chId)}" data-chname="${esc(x.ch)}"` : ""}><b>${esc(x.ch)}</b><small data-subs="${esc(x.chId || "")}">${ytChans.get(x.chId)?.subs ? `${ytNum(ytChans.get(x.chId).subs)} subscribers` : ""}</small></button></div>` : ""}
      <div class="yt-now-acts">
        <button type="button" class="yt-pill" data-ytact="chat">${ic("message")} Chat</button>
        <button type="button" class="yt-pill" data-ytact="browse">${ic("search")} ${w.music ? "Find a song" : "Find a video"}</button>
        <button type="button" class="yt-pill hidden" data-ytact="next" id="ytNowNext">${ic("skip")} Next</button>
        <button type="button" class="yt-pill danger" data-ytact="stop">${ic("stop")} Stop for both</button>
      </div>
      <div class="yt-upnext hidden" id="ytNowQueue"></div>
    </div>
    <div id="ytFromCh"></div>
    <h3 class="yt-h">${w.music ? "More songs" : "More to watch"}</h3>
    <div class="yt-list" id="ytList">${ytWait}</div><div class="yt-more" id="ytMore"></div>`;
    paintYtNow();
  };
  paint();
  if (!info?.at) { try { [info] = await ytVideos([vid]); } catch { /* keep the title we have */ } if (!live()) return; if (info) paint(); }
  v.cat = w.music ? "10" : info?.cat || "";
  ytFillChannels(info?.chId ? [info.chId] : []);
  // more from this channel (two quota units)
  if (info?.chId) {
    ytData("playlistItems", { part: "contentDetails", playlistId: "UU" + info.chId.slice(2), maxResults: 12 })
      .then((d) => ytVideos((d.items || []).map((x) => x.contentDetails?.videoId).filter((id) => id !== vid)))
      .then((list) => { if (!live() || !list.length) return; list.forEach((x) => v.seen.add(x.vid)); $("ytFromCh").innerHTML = ytShelf(`More from ${esc(info.ch)}`, list); })
      .catch(() => {});
  }
  // what's popular in the same topic
  ytLoad(false);
}
function paintYtNow() {
  const w = W(); if (yv?.k !== "now" || !w || !$("ytNowLive")) return;
  $("ytNowLive").textContent = w.playing ? (w.music ? "Playing together" : "Watching together") : "Paused";
  $("ytNowLive").classList.toggle("paused", !w.playing);
  $("ytNowNext").classList.toggle("hidden", !w.q.length);
  const qs = w.q.map((x) => x.vid).join("|"), box = $("ytNowQueue");
  if (box.dataset.q !== qs) {
    box.dataset.q = qs; box.classList.toggle("hidden", !w.q.length);
    box.innerHTML = w.q.length ? `<h3 class="yt-h">Up next</h3>` + w.q.map((x, i) => `<div class="wq-item"><img alt="" loading="lazy" src="https://i.ytimg.com/vi/${esc(x.vid)}/mqdefault.jpg" /><span>${esc(x.title || (w.music ? `Song ${i + 2}` : `Video ${i + 2}`))}</span><button type="button" class="icon-btn" data-wqdel="${i}" aria-label="Remove from up next">${ic("x")}</button></div>`).join("") : "";
  }
}
// a little "now playing" bar while you look around
function paintYtMini() {
  const w = W(), bar = $("ytMini"), on = !!w && !!yv && yv.k !== "now";
  bar.classList.toggle("hidden", !on); if (!on) return;
  bar.querySelector("img").src = `https://i.ytimg.com/vi/${w.vid}/mqdefault.jpg`;
  $("ytMiniTitle").textContent = w.title || (w.music ? "A song" : "A video");
  $("ytMiniSub").textContent = w.playing ? (w.music ? "Playing together · tap to open" : "Watching together · tap to open") : "Paused · tap to open";
}
function ytPlay(card, how) {
  const vid = card?.dataset.vid; if (!vid) return;
  const v = ytInfo.get(vid) || ytRecent().find((x) => x.vid === vid) || { vid, title: card.querySelector("b")?.textContent || "" };
  ytTitles.set(vid, v.title); ytRemember(v);
  if (how === "queue" && W()) { card.classList.add("added"); return queueAdd(vid); }
  startWatch(vid, 0, ytMusic).then(() => { if (W()?.vid === vid && yv) ytGo({ k: "now" }); });
}
$("ytSearch").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("ytQ").value.trim(); $("ytQ").blur();
  if (!q) return ytGo({ k: "home", cat: ytMusic ? "10" : "" }, yv?.k === "home");
  const id = ytId(q); // a pasted link works here too
  if (id) { $("ytQ").value = ""; if (W()) return queueAdd(id); return startWatch(id, ytStart(q), ytMusic).then(() => { if (W()?.vid === id && yv) ytGo({ k: "now" }); }); }
  if (yv?.k === "search" && yv.q === q) return;
  ytGo({ k: "search", q }, yv?.k === "search");
});
$("ytClose").addEventListener("click", ytBack);
$("ytMini").addEventListener("click", () => ytGo({ k: "now" }));
$("ytScreen").addEventListener("click", (e) => {
  const t = e.target;
  const cat = t.closest("[data-ytcat]"); if (cat) return ytGo({ k: "home", cat: cat.dataset.ytcat }, true);
  if (t.closest("[data-ytmore]")) return ytLoad(true);
  const ch = t.closest("[data-ytch]"); if (ch) { if (yv?.k === "ch" && yv.id === ch.dataset.ytch) return; return ytGo({ k: "ch", id: ch.dataset.ytch, name: ch.dataset.chname || "" }); }
  const del = t.closest("[data-wqdel]"); if (del) { const w = W(); if (!w) return; const q = w.q.slice(); q.splice(+del.dataset.wqdel, 1); return writeWatch({}, { q }).then(paintWatch); }
  const act = t.closest("[data-ytact]");
  if (act) {
    const a = act.dataset.ytact;
    if (a === "chat") return closeYt();
    if (a === "browse") return ytGo({ k: "home", cat: ytMusic ? "10" : "" });
    if (a === "next") return $("watchNext").click();
    if (a === "stop") { act.classList.add("confirm"); setTimeout(() => act.classList.remove("confirm"), 3000); return $("watchEnd").click(); }
  }
  const go = t.closest("[data-ytgo]"); if (go) return ytPlay(go.closest("[data-vid]"), go.dataset.ytgo);
});
async function queueAdd(vid) {
  const w = W(); if (!w) return;
  if (w.q.length >= 50) return toast("The queue is full");
  await writeWatch({}, { q: [...w.q, { vid, title: await ytTitle(vid) }] });
  paintWatch(); toast("Added to the queue");
}
// the next song in the queue; only one phone moves it on
async function queueNext(fromVid) {
  const w = W(); if (!w || w.vid !== fromVid || !w.q.length) return false;
  const [nx, ...rest] = w.q;
  ytVid = null; // load it fresh
  await writeWatch({ t: 0, playing: true }, { vid: nx.vid, title: nx.title || "", q: rest });
  syncWatch(true); paintWatch(); return true;
}
// a song's name, from YouTube's public oEmbed (best effort)
const ytTitles = new Map();
async function ytTitle(vid) {
  if (ytTitles.has(vid)) return ytTitles.get(vid);
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + vid)}`);
    const t = r.ok ? String((await r.json()).title || "").slice(0, 120) : ""; ytTitles.set(vid, t); return t;
  } catch { return ""; }
}
async function startWatch(vid, t0 = 0, music = false) {
  if (!me) return;
  if (!e2eKey) return showE2e();
  if (W()?.vid === vid) { openWatch(); return; }
  const old = W(); if (old) music = old.music;
  const w = { e: await sealWatch(vid, ytTitles.get(vid) || "", old?.q || [], music), t: Math.max(0, Math.min(t0, 86400)), playing: true, atL: Date.now(), sk: clockSkew, by: me, id: Date.now().toString(36), host: me };
  state.watch = w; watchHidden = false; ytVid = old ? null : ytVid;
  await setDoc(stateRef, { watch: w }, { merge: true }).catch(() => toast("Couldn't start it"));
  if (!old) addPing({ watch: { event: "start", ...(music && { music: true }) } }).catch(() => {});
  if (call && !callMini) minimizeCall();
  openWatch();
}
async function openWatch() {
  const w = W(); if (!w) return;
  watchHidden = false;
  $("watchPanel").classList.remove("hidden"); document.documentElement.classList.add("watching");
  $("watchBar").classList.add("hidden");
  const typing = document.activeElement === $("textInput");
  sizeWatch(typing ? W_STRIP : watchH, false); watchAuto = typing && watchIsMini();
  if (call && !callMini) minimizeCall();
  try { await loadYT(); } catch (err) { console.warn(err); $("watchTitle").textContent = "Couldn't load YouTube. Check your connection"; return; }
  if (!yt) {
    const vars = { playsinline: 1, rel: 0, modestbranding: 1, start: Math.floor(wPos(w)) };
    if (/^https?:/.test(location.origin)) vars.origin = location.origin;
    ytVid = w.vid;
    const ev = { onReady: () => { syncWatch(true); }, onStateChange: onYtState, onError: (e) => { $("watchTitle").textContent = e.data === 150 || e.data === 101 ? "The owner doesn't allow this video outside YouTube" : "This video can't play here"; } };
    yt = ytViaProxy() ? new YtProxy(w.vid, wPos(w), ev) : new YT.Player("ytHost", { videoId: w.vid, width: "100%", height: "100%", playerVars: vars, events: ev });
  } else syncWatch(true);
  clearInterval(watchTick); watchTick = setInterval(() => syncWatch(false), 2000);
  paintWatch();
}
function hideWatch() {
  watchHidden = true; clearInterval(watchTick);
  try { yt?.pauseVideo?.(); } catch {}
  applying = Date.now();
  $("watchPanel").classList.add("hidden"); document.documentElement.classList.remove("watching");
  paintWatch();
}
function closeWatchPlayer() {
  clearInterval(watchTick); watchTick = null;
  try { yt?.destroy?.(); } catch {}
  yt = null; ytVid = null;
  if (!$("ytHost")) { const d = document.createElement("div"); d.id = "ytHost"; $("watchPanel").querySelector(".watch-frame").prepend(d); }
  $("watchPanel").classList.add("hidden"); document.documentElement.classList.remove("watching"); $("watchTap").classList.add("hidden");
}
// bring this player in line with the shared state
function syncWatch(hard) {
  const w = W(); if (!w || !yt?.getPlayerState || watchHidden) return;
  if (ytVid !== w.vid) { ytVid = w.vid; applying = Date.now(); yt.loadVideoById({ videoId: w.vid, startSeconds: wPos(w) }); if (!w.playing) setTimeout(() => yt.pauseVideo(), 800); paintWatch(); return; }
  const st = yt.getPlayerState(), cur = yt.getCurrentTime() || 0, want = wPos(w);
  if (Math.abs(cur - want) > (!w.playing ? 0.3 : hard ? 0.8 : 1.5) && st !== 3) { applying = Date.now(); yt.seekTo(want, true); }
  if (w.playing && st !== 1 && st !== 3) { applying = Date.now(); yt.playVideo(); setTimeout(checkBlocked, 1500); }
  if (!w.playing && (st === 1 || st === 3)) { applying = Date.now(); yt.pauseVideo(); }
  if (!w.title && w.host === me) { const t = yt.getVideoData?.().title; if (t) writeWatch({ title: t.slice(0, 120) }); }
  paintWatch();
}
// browsers may refuse to start sound without a tap: offer one
function checkBlocked() { const w = W(); if (w?.playing && yt?.getPlayerState && yt.getPlayerState() !== 1 && yt.getPlayerState() !== 3 && !watchHidden) $("watchTap").classList.remove("hidden"); }
$("watchTap").addEventListener("click", () => { $("watchTap").classList.add("hidden"); applying = Date.now(); yt?.playVideo?.(); syncWatch(true); });
// you pressed play / pause / skipped: tell the other phone
function onYtState(e) {
  if (e.data === 1) $("watchTap").classList.add("hidden");
  const w = W(); if (!w || Date.now() - applying < 1200) return;
  const cur = yt.getCurrentTime() || 0, want = wPos(w);
  if (e.data === 1 && (!w.playing || Math.abs(cur - want) > 3)) writeWatch({ playing: true, t: cur });
  else if (e.data === 2 && (w.playing || Math.abs(cur - (Number(w.t) || 0)) > 1.5)) writeWatch({ playing: false, t: cur });
  else if (e.data === 0 && w.playing) {
    // the end of a song: play the next one (the one who started gets to do it, the other steps in after a moment)
    if (w.q.length) { const v = w.vid; if (w.host === me) queueNext(v); else setTimeout(() => queueNext(v), 4000); }
    else writeWatch({ playing: false, t: cur });
  }
  paintWatch();
}
function paintWatch() {
  const w = W(), bar = $("watchBar");
  const showBar = !!w && ($("watchPanel").classList.contains("hidden"));
  bar.classList.toggle("hidden", !showBar);
  if (!w) { paintYtMini(); if (yv?.k === "now") ytBack(); return; }
  $("watchBarText").textContent = `${w.title || (w.music ? "A song" : "A video")} · tap to ${watchHidden ? "open" : "join"}`;
  $("watchBar").querySelector("use").setAttribute("href", w.music ? "#i-music" : "#i-tv");
  $("watchTitle").textContent = w.title || "YouTube";
  $("watchLive").textContent = w.playing ? (w.music ? "PLAYING" : "LIVE") : "Paused";
  $("watchLive").classList.toggle("paused", !w.playing);
  $("watchPanel").classList.toggle("music", w.music);
  $("watchChange").title = $("watchChange").ariaLabel = w.music ? "Add a song" : "Add or change the video";
  $("watchNext").classList.toggle("hidden", !w.q.length);
  const qs = w.q.map((x, i) => `${x.vid}:${x.title}:${i}`).join("|");
  if ($("watchQueue").dataset.q !== qs) {
    $("watchQueue").dataset.q = qs;
    $("watchQueue").innerHTML = w.q.length ? `<b>Up next</b>` + w.q.map((x, i) => `<div class="wq-item"><img alt="" loading="lazy" src="https://i.ytimg.com/vi/${esc(x.vid)}/default.jpg" /><span>${esc(x.title || (w.music ? `Song ${i + 2}` : `Video ${i + 2}`))}</span><button type="button" class="icon-btn" data-wqdel="${i}" aria-label="Remove from the queue">${ic("x")}</button></div>`).join("") : "";
  }
  $("watchQueue").classList.toggle("hidden", !w.q.length);
  paintYtNow(); paintYtMini();
}
// called on every meta/state change
async function onWatchState() {
  const raw = state.watch;
  if (raw?.e && raw.e !== wPlain.e && e2eKey) {
    try { const ep = epoch, p = await unseal(e2eKey, raw.e, "watch"); if (ep !== epoch) return; wPlain = { e: raw.e, vid: ytId(p.vid), title: String(p.title || "").slice(0, 120), q: cleanQ(p.q), music: !!p.m }; } catch { /* can't read it on this device */ }
  }
  const w = W(), key = w ? `${w.id}:${w.vid}` : null;
  if (!w) { if (yt || !$("watchPanel").classList.contains("hidden")) closeWatchPlayer(); watchSeen = null; paintWatch(); return; }
  if (watchSeen && watchSeen !== key) watchHidden = false; // a new video: show the bar again
  watchSeen = key;
  if (yt && !watchHidden) syncWatch(true); else paintWatch();
  if (yv?.k === "now" && yv.vid !== w.vid) ytRenderNow();
}
$("watchBar").addEventListener("click", () => openWatch());
$("watchHide").addEventListener("click", hideWatch);
// resizable player: drag the grip under it. Small enough and it turns into a strip
// beside the controls, so there's room to chat. Only this screen changes; it keeps playing.
const W_MIN = 64, W_MINI = 100, W_STRIP = 72;
let watchH = Number(localStorage.getItem("menuli.watchH")) || 0; // 0 = full size
let watchBig = watchH > W_MINI ? watchH : 0, watchAuto = false;
const watchMax = () => Math.min($("watchPanel").clientWidth * 9 / 16, innerHeight * (innerWidth >= 760 ? 0.46 : 0.4));
function sizeWatch(h, save = true) {
  const p = $("watchPanel"), max = watchMax();
  if (!max) return; // hidden: sized when it opens
  h = h ? Math.round(Math.max(W_MIN, Math.min(h, max))) : 0;
  if (h >= max - 4) h = 0;
  const mini = !!h && h <= W_MINI;
  p.classList.toggle("sized", !!h); p.classList.toggle("mini", mini);
  p.style.setProperty("--wh", `${h}px`);
  $("watchGrip").setAttribute("aria-valuenow", String(h || Math.round(max)));
  $("watchSmall").querySelector("use").setAttribute("href", mini ? "#i-maximize" : "#i-minimize");
  $("watchSmall").title = $("watchSmall").ariaLabel = mini ? "Make the video bigger" : "Make the video smaller";
  if (save) { watchAuto = false; watchH = h; if (!mini) watchBig = h; try { localStorage.setItem("menuli.watchH", String(h)); } catch {} }
}
const watchIsMini = () => $("watchPanel").classList.contains("mini");
// the player grows or shrinks to its new size, and what is under it follows
function sizeWatchSoftly(h) {
  const f = $("watchPanel").querySelector(".watch-frame"), a = f.getBoundingClientRect(); sizeWatch(h); const b = f.getBoundingClientRect(); if (!a.width || !b.width) return;
  move(f, { x: 0, y: 0, scale: 1 }, { from: { x: a.left + a.width / 2 - b.left - b.width / 2, y: a.top + a.height / 2 - b.top - b.height / 2, scale: a.height / b.height } });
  for (const n of $("watchPanel").querySelectorAll(".watch-row, .watch-queue, .watch-grip")) move(n, { y: 0 }, { from: { y: a.height - b.height } });
}
const watchToggleSmall = () => sizeWatchSoftly(watchIsMini() ? watchBig : W_STRIP);
$("watchSmall").addEventListener("click", watchToggleSmall);
$("watchGrow").addEventListener("click", () => sizeWatchSoftly(watchBig));
{
  const g = $("watchGrip"); let y0 = 0, h0 = 0, from = 0;
  g.addEventListener("pointerdown", (e) => {
    e.preventDefault(); g.setPointerCapture?.(e.pointerId);
    y0 = e.clientY; h0 = $("watchPanel").querySelector(".watch-frame").getBoundingClientRect().height; from = watchIsMini() ? watchBig : watchH;
    $("watchPanel").classList.add("dragging");
  });
  g.addEventListener("pointermove", (e) => { if ($("watchPanel").classList.contains("dragging")) sizeWatch(h0 + e.clientY - y0); });
  // dragged down to the strip: tapping it brings back the size it had before, not one passed on the way
  const end = () => { if (!$("watchPanel").classList.contains("dragging")) return; $("watchPanel").classList.remove("dragging"); if (watchIsMini()) watchBig = from; };
  g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
  g.addEventListener("keydown", (e) => { const d = { ArrowUp: -16, ArrowDown: 16 }[e.key]; if (d) { e.preventDefault(); sizeWatch((watchH || watchMax()) + d); } });
}
// typing: shrink to the strip while the keyboard is open, then go back to your size
const wTa = $("textInput"); // (the composer's own "ta" is declared further down)
wTa.addEventListener("focus", () => { if (!$("watchPanel").classList.contains("hidden") && !watchIsMini()) { sizeWatch(W_STRIP, false); watchAuto = true; } });
wTa.addEventListener("blur", () => setTimeout(() => { if (watchAuto && document.activeElement !== wTa) { watchAuto = false; sizeWatch(watchH, false); } }, 250));
addEventListener("resize", () => { if (!$("watchPanel").classList.contains("hidden")) sizeWatch(watchAuto ? W_STRIP : watchH, false); });
$("watchChange").addEventListener("click", () => openYt(!!W()?.music));
$("watchFull").addEventListener("click", () => openYt(!!W()?.music, { k: "now" }));
$("watchNext").addEventListener("click", () => { const w = W(); if (w) queueNext(w.vid); });
$("watchQueue").addEventListener("click", (e) => {
  const b = e.target.closest("[data-wqdel]"); const w = W(); if (!b || !w) return;
  const q = w.q.slice(), gone = b.closest(".wq-item").getBoundingClientRect().height; q.splice(+b.dataset.wqdel, 1); haptic("tick"); writeWatch({}, { q }).then(() => { paintWatch(); [...$("watchQueue").querySelectorAll(".wq-item")].slice(+b.dataset.wqdel).forEach((n) => move(n, { y: 0 }, { from: { y: gone } })); });
});
$("watchEnd").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  if (!b.classList.contains("confirm")) { b.classList.add("confirm"); b.title = "Tap again to stop for both"; toast("Tap stop again to end the video for both of you"); setTimeout(() => b.classList.remove("confirm"), 3000); return; }
  b.classList.remove("confirm");
  closeWatchPlayer(); state.watch = null;
  await setDoc(stateRef, { watch: deleteField() }, { merge: true }).catch(() => {});
  paintWatch();
});
$("messages").addEventListener("click", (e) => {
  const l = e.target.closest("[data-yt]"); if (l) return startWatch(l.dataset.yt, +l.dataset.t || 0);
  const cd = e.target.closest("[data-calday]"); if (cd) return openCal(cd.dataset.calday || undefined);
  if (e.target.closest("[data-playping]")) { if (state.play && !state.play.over) { loadGames().then(openPlayScreen); } else openGames(); return; }
  if (e.target.closest("[data-watchjoin]")) { if (W()) openWatch(); else toast("That watch party has ended"); }
});

// ───────── background checks (Android) ─────────
// A small script (runners/check.js) runs about every 15 minutes while the app is
// closed and notifies you of new messages. The app gives it the sign-in token
// it needs and tells it which messages you've already seen.
// the plugin registers itself natively as "CapacitorBackgroundRunner"
const BR = window.Capacitor?.isNativePlatform?.() ? (window.Capacitor.Plugins?.CapacitorBackgroundRunner ?? window.Capacitor.Plugins?.BackgroundRunner) : null;
const brSend = (details) => BR?.dispatchEvent({ label: "com.menuli.chat.check", event: "config", details }).catch((e) => console.warn("runner", e));
function syncRunner() {
  if (!acct || !auth.currentUser) return;
  CR?.save({ rt: auth.currentUser.refreshToken, key: firebaseConfig.apiKey, project: firebaseConfig.projectId }).catch(() => {}); // so Decline works with the app closed
  if (!BR) return;
  if (pushOn()) return brSend({ clear: true }); // instant push does this job
  const chats = acct.owner ? home.watching() : [{ id: cid || "", name: nickOf(other), since: messages.length ? msOf(messages[messages.length - 1]) : Date.now(), mute: state.mute?.[me] || 0 }];
  brSend({ cfg: { rt: auth.currentUser.refreshToken, key: firebaseConfig.apiKey, project: firebaseConfig.projectId, other: acct.owner ? "b" : "a", chats: chats.map(({ id, name, mute }) => ({ id, name, mute })) }, seen: Object.fromEntries(chats.map((c) => [c.id || "main", c.since])) });
}

// ───────── app updates (Android) ─────────
// Each APK knows its build number (build.json, written by the build). The newest
// build's number is published next to the APK (latest.json). When it's newer, a
// bar offers the update: the app downloads the APK and hands it to Android's
// installer, which installs it over this one (same signing key, data kept).
const REL = "https://github.com/KisharaRansara/menuli/releases/download/android-latest";
let myBuild = null, newBuild = null, updating = false;
async function checkUpdate(manual) {
  const H = window.Capacitor?.Plugins?.CapacitorHttp;
  if (!native || !H) return;
  try {
    myBuild ??= await fetch("build.json").then((r) => r.json()).catch(() => ({}));
    $("appVersion").classList.remove("hidden");
    $("appVersionText").textContent = myBuild.build ? `Version ${myBuild.build}` : "Version unknown";
    const res = await H.get({ url: `${REL}/latest.json?t=${Date.now()}`, responseType: "json" });
    const latest = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
    if (latest?.build > (myBuild.build || 0) && latest.signed) {
      newBuild = latest;
      $("updateText").textContent = `Version ${latest.build} is ready. Tap to update`;
      $("updateBar").classList.remove("hidden");
      $("appVersionText").textContent = `Version ${myBuild.build || "?"} · version ${latest.build} is available`;
    } else if (manual) toast("You have the newest version");
  } catch (err) { console.warn("update check failed", err); if (manual) toast("Couldn't check for updates"); }
}
async function installUpdate() {
  const FS = window.Capacitor?.Plugins?.Filesystem, FO = window.Capacitor?.Plugins?.FileOpener;
  if (!newBuild || updating) return;
  if (!FS?.downloadFile || !FO) return toast("This version can't update itself. Download the new APK once from the link.");
  updating = true;
  const bar = $("updateText");
  let sub;
  try {
    bar.textContent = "Downloading… 0%";
    sub = await FS.addListener("progress", (p) => { if (p.contentLength) bar.textContent = `Downloading… ${Math.round(p.bytes / p.contentLength * 100)}%`; });
    const { path } = await FS.downloadFile({ url: `${REL}/Menuli.apk?b=${newBuild.build}`, path: "update.apk", directory: "CACHE", progress: true });
    bar.textContent = "Opening the installer…";
    await FO.openFile({ path: decodeURI(String(path).replace(/^file:\/\//, "")), mimeType: "application/vnd.android.package-archive" });
    bar.textContent = "Tap Update in the installer";
  } catch (err) {
    console.warn(err);
    bar.textContent = "Update failed. Tap to try again";
    toast(`If Android asks, allow ${brand.name} to install apps, then tap the bar again`);
  } finally { updating = false; sub?.remove?.(); }
}
$("updateBar").addEventListener("click", installUpdate);
$("updateCheck").addEventListener("click", () => {
  if (!window.desktop?.checkUpdate) return checkUpdate(true);
  if (winUp?.s !== "ready") return window.desktop.checkUpdate();
  if (call) return toast("Hang up first");
  if (jobs > 0) return toast("Still sending. One moment…");
  window.desktop.restart();
});
// Windows: main.js does the checking and downloading and tells the page how far it is
let winUp = null;
function paintWinUpdate(u) {
  winUp = u; const b = $("updateCheck"), pct = Math.round(u.p || 0);
  $("appVersion").classList.remove("hidden");
  $("appVersionText").textContent = `Version ${u.v}` + ({ none: " · You have the newest version", ready: ` · version ${u.next} is ready`, loading: ` · getting version ${u.next}`, error: " · Couldn't check. Are you online?", off: " · This copy can't update itself. Download the newest one from the link" }[u.s] || "");
  b.textContent = { checking: "Checking…", loading: `Downloading… ${pct}%`, ready: "Restart to update" }[u.s] || "Check for updates";
  b.disabled = ["checking", "loading", "off"].includes(u.s); b.classList.toggle("primary", u.s === "ready");
  $("upBar").classList.toggle("hidden", u.s !== "loading"); $("upBar").firstElementChild.style.width = `${pct}%`;
}
if (window.desktop?.checkUpdate) { window.desktop.onUpdate(paintWinUpdate); window.desktop.updateState().then(paintWinUpdate).catch(() => {}); }
window.Capacitor?.Plugins?.App?.addListener?.("resume", () => checkUpdate(false));

// ───────── voice messages ─────────
// Tap 🎤 to record, ➤ to send, 🗑️ to throw away. The recording is encrypted with
// the shared phrase key on this device before it's uploaded, so Cloudinary only
// stores scrambled bytes. The little waveform is drawn from the mic levels.
let rec = null;
const pickMime = () => ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
async function sealBytes(key, bytes, aad) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc8(aad) }, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
async function openBytes(key, bytes, aad) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12), additionalData: enc8(aad) }, key, bytes.subarray(12)));
}
function waveBars(levels, n = 40) {
  if (!levels.length) return Array(n).fill(4);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * levels.length / n), b = Math.max(a + 1, Math.floor((i + 1) * levels.length / n));
    out.push(Math.round(Math.max(...levels.slice(a, b)) * 31));
  }
  return out;
}
function drawRecWave() {
  const lv = rec.levels.slice(-34);
  $("recWave").innerHTML = lv.map((v) => `<i style="height:${4 + Math.round(v * 22)}px"></i>`).join("");
}
async function startRec() {
  if (rec) return;
  if (!e2eKey) return showE2e();
  if (call) return toast("You're on a call");
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast("Voice messages aren't supported here");
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { return toast("Allow the microphone to record"); }
  const mime = pickMime();
  const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : {});
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Uint8Array(an.fftSize);
  rec = { mr, stream, ctx, chunks: [], levels: [], start: Date.now() };
  const r = rec;
  mr.ondataavailable = (e) => { if (e.data.size) r.chunks.push(e.data); };
  mr.start(250);
  r.tick = setInterval(() => {
    an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) sum += (v - 128) ** 2;
    r.levels.push(Math.min(1, Math.sqrt(Math.sqrt(sum / buf.length) / 40)));
    $("recTime").textContent = fmtDur((Date.now() - r.start) / 1000); drawRecWave();
    if (Date.now() - r.start > 5 * 60_000) stopRec(true); // 5 minutes max
  }, 100);
  $("recTime").textContent = "0:00"; $("recWave").innerHTML = "";
  $("composer").classList.add("recording"); $("recBar").classList.remove("hidden");
  haptic("firm");
}
function stopRec(send) {
  const r = rec; if (!r) return; rec = null;
  clearInterval(r.tick);
  $("composer").classList.remove("recording"); $("recBar").classList.add("hidden");
  const stopped = new Promise((res) => { r.mr.onstop = res; });
  try { r.mr.stop(); } catch {}
  r.stream.getTracks().forEach((t) => t.stop()); r.ctx.close().catch(() => {});
  if (!send) return;
  const dur = (Date.now() - r.start) / 1000;
  if (dur < 1) return toast("Too short to send");
  const ep = epoch;
  stopped.then(() => ep === epoch && sendVoice(new Blob(r.chunks, { type: (r.mr.mimeType || "audio/webm").split(";")[0] }), dur, r.levels));
}
// a short reason for a failed send, so it can be fixed
function sendWhy(err) {
  const m = String(err?.why || err?.message || err || "");
  if (err?.why) return m;
  if (m === "network") return "no connection to the upload server";
  if (/^\s*\{/.test(m)) { try { return `the upload server said "${String(JSON.parse(m).error?.message || "no").slice(0, 90)}"`; } catch {} }
  if (/permission|PERMISSION/.test(m)) return "Firebase refused to save it";
  if (/offline|unavailable/i.test(m)) return "you seem to be offline";
  return m.slice(0, 90) || "unknown error";
}
async function sendVoice(blob, dur, levels) {
  if (!blob.size) return toast("The recording came out empty. Check the microphone and try again");
  if (!e2eKey && e2eLoading) await e2eLoading.catch(() => {});
  if (!e2eKey) { toast("Enter your secret phrase, then send the voice message again"); showE2e(); return; }
  const bar = $("uploadBar"); bar.classList.remove("hidden");
  const setP = (p) => { $("uploadFill").style.setProperty("--p", p.toFixed(3)); $("uploadText").textContent = `Sending voice message… ${Math.round(p * 100)}%`; };
  setP(0);
  try {
    const sealed = await sealBytes(e2eKey, new Uint8Array(await blob.arrayBuffer()), me);
    const res = await uploadToCloudinary(new File([sealed], "voice.enc", { type: "application/octet-stream" }), setP);
    const replyTo = takeReply();
    await sendMessage({ type: "media", media: { kind: "audio", url: res.secure_url, dur: Math.round(dur), wave: waveBars(levels), mime: blob.type, sealed: 1 }, text: "", ...(replyTo && { replyTo }) });
  } catch (err) { console.error(err); if (err.message !== "locked") toast(`Couldn't send the voice message: ${sendWhy(err)}`); }
  finally { bar.classList.add("hidden"); }
}
// tap: record until you press send. Hold: let go to send, slide left to cancel
{
  const mic = $("micBtn"), HOLD = 280, SLIDE = 90; let hold = null, skip = false;
  mic.addEventListener("click", () => { if (skip) { skip = false; return; } startRec(); });
  mic.addEventListener("contextmenu", (e) => e.preventDefault());
  mic.addEventListener("pointerdown", (e) => {
    if (e.button || rec || hold) return; skip = false;
    const h = hold = { id: e.pointerId, x: e.clientX, on: false, up: "" };
    h.t = setTimeout(async () => {
      h.on = skip = true; $("composer").classList.add("holding"); move(mic, { scale: 1.25 }, { preset: "joy", hold: true });
      await startRec(); if (h.up && rec) stopRec(false); // let go while the phone still asked for the microphone
      if (!rec) end(h);
    }, HOLD);
  });
  const end = (h) => { clearTimeout(h.t); if (hold === h) hold = null; if (h.on) { move(mic, { scale: 1 }, { preset: "pop" }); const dx = parseFloat($("recBar").style.getPropertyValue("--slide")) || 0; if (dx) move($("recBar"), { x: h.up === "x" ? -innerWidth * .6 : 0 }, { from: { x: dx }, v: { x: h.up === "x" ? -900 : 0 }, hold: h.up === "x" }).then(() => stop($("recBar"))); } $("composer").classList.remove("holding"); $("recBar").style.removeProperty("--slide"); setTimeout(() => { skip = false; }, 60); };
  addEventListener("pointermove", (e) => {
    const h = hold; if (!h || e.pointerId !== h.id || !h.on) return;
    const dx = e.clientX - h.x; $("recBar").style.setProperty("--slide", `${dx > 0 ? rubber(dx, 60) : Math.max(dx, -SLIDE)}px`);
    if (dx < -SLIDE) { h.up = "x"; end(h); if (rec) { stopRec(false); haptic("no"); toast("Recording deleted"); } }
  });
  const up = (e) => { const h = hold; if (!h || e.pointerId !== h.id) return; h.up = e.type; end(h); if (h.on && rec) stopRec(e.type === "pointerup"); };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
}
$("recCancel").addEventListener("click", () => stopRec(false));
$("recSend").addEventListener("click", () => stopRec(true));

// player: one at a time, with seek and 1× / 1.5× / 2×
const player = new Audio(); player.preload = "auto";
let playing = null; // { id, el }
const voiceUrls = new Map();
const safeMedia = (u) => typeof u === "string" && /^https:\/\/res\.cloudinary\.com\//.test(u);
async function voiceSrc(m) {
  if (voiceUrls.has(m.id)) return voiceUrls.get(m.id);
  if (!safeMedia(m.media.url)) throw new Error("bad url");
  let bytes = new Uint8Array(await (await fetch(m.media.url)).arrayBuffer());
  if (m.media.sealed) { if (!e2eKey) { showE2e(); throw new Error("locked"); } bytes = await openBytes(e2eKey, bytes, m.from); }
  const url = URL.createObjectURL(new Blob([bytes], { type: m.media.mime || "audio/webm" }));
  voiceUrls.set(m.id, url); return url;
}
function voiceUi() {
  document.querySelectorAll(".bubble.voice.playing").forEach((b) => { if (!playing || b.closest(".msg")?.dataset.id !== playing.id) { b.classList.remove("playing"); morph(b.querySelector(".vplay"), ic("play")); b.querySelector(".vspeed").classList.add("hidden"); b.style.removeProperty("--p"); b.querySelectorAll(".vwave i.on").forEach((i) => i.classList.remove("on")); } });
  if (!playing) return;
  const b = nodeCache.get(playing.id)?.querySelector(".bubble.voice"); if (!b) return;
  const dur_ = isFinite(player.duration) && player.duration > 0 ? player.duration : playing.dur || 1, sig = [playing.id, player.paused, player.playbackRate, Math.floor(player.currentTime), Math.floor(player.currentTime / dur_ * 40), b.classList.contains("playing")].join(); if (sig === voiceUi.sig && voiceUi.b === b) return; voiceUi.sig = sig; voiceUi.b = b;
  b.classList.add("playing"); morph(b.querySelector(".vplay"), ic(player.paused ? "play" : "pause"));
  b.querySelector(".vspeed").classList.remove("hidden"); roll(b.querySelector(".vspeed"), `${player.playbackRate}×`);
  const dur = isFinite(player.duration) && player.duration > 0 ? player.duration : playing.dur || 1;
  const p = Math.min(1, player.currentTime / dur), bars = b.querySelectorAll(".vwave i");
  bars.forEach((i, k) => i.classList.toggle("on", k < p * bars.length));
  b.querySelector(".vdur").textContent = fmtDur(player.paused && !player.currentTime ? playing.dur : player.currentTime);
}
let voiceRaf = 0;
const voiceLoop = () => { voiceUi(); if (!player.paused) voiceRaf = requestAnimationFrame(voiceLoop); };
player.addEventListener("play", () => { cancelAnimationFrame(voiceRaf); voiceLoop(); });
player.addEventListener("pause", voiceUi);
player.addEventListener("ended", () => { player.currentTime = 0; const id = playing?.id; playing = null; voiceUi(); playNextVoice(id); });
// like WhatsApp: when a voice message from them ends, the next one in a row plays
function playNextVoice(id) {
  const i = messages.findIndex((x) => x.id === id), n = messages[i + 1];
  if (i >= 0 && n?.media?.kind === "audio" && n.from === messages[i].from) playVoice(n);
}
async function playVoice(m, at) {
  if (playing?.id === m.id) {
    if (at != null) { const d = isFinite(player.duration) ? player.duration : m.media.dur; player.currentTime = at * d; if (player.paused) player.play(); return; }
    if (player.paused) player.play().catch(() => {}); else player.pause();
    return;
  }
  player.pause(); playing = { id: m.id, dur: m.media.dur || 0 }; voiceUi();
  const b = nodeCache.get(m.id)?.querySelector(".vplay"); if (b) morph(b, '<span class="spin"></span>');
  try {
    const src = await voiceSrc(m);
    if (playing?.id !== m.id) return;
    const rate = player.playbackRate; player.src = src; player.playbackRate = rate;
    await new Promise((res) => { if (player.readyState >= 1) res(); else player.addEventListener("loadedmetadata", res, { once: true }); setTimeout(res, 1500); });
    if (at != null && isFinite(player.duration)) player.currentTime = at * player.duration;
    await player.play();
  } catch (err) { console.warn(err); if (playing?.id === m.id) playing = null; voiceUi(); if (err.message !== "locked") toast("Couldn't play that voice message"); }
}
$("messages").addEventListener("click", (e) => {
  const v = e.target.closest(".bubble.voice"); if (!v) return;
  const m = messages.find((x) => x.id === v.closest(".msg")?.dataset.id); if (!m) return;
  if (e.target.closest(".vspeed")) { const r = { 1: 1.5, 1.5: 2, 2: 1 }[player.playbackRate] || 1; player.playbackRate = r; voiceUi(); return; }
  const w = e.target.closest(".vwave");
  if (w) { const r = w.getBoundingClientRect(); return playVoice(m, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); }
  if (e.target.closest(".vplay")) playVoice(m);
});

// ───────── replies ─────────
// Swipe a message to the right (phone), tap ↩ next to it (computer), or pick ↩️
// in the reaction menu. The quote is stored on the new message as replyTo.
let replying = null;
function startReply(m) {
  if (!m || m.type === "ping") return;
  if (editing) { editing = null; ta.value = ""; restoreDraft(); autosize(); syncSend(); }
  $("replyVerb").textContent = "Replying to";
  replying = { id: m.id, from: m.from, kind: m.media?.kind || "text", text: String(m.text || "").slice(0, 140) };
  $("replyWho").textContent = m.from === me ? "yourself" : nickOf(m.from);
  $("replyText").textContent = (m.media ? KIND_LABEL[m.media.kind] + (m.text ? " · " : "") : "") + (m.text || "");
  const bar = $("replyBar"); bar.className = `reply-bar q-${m.from}`; bar.classList.remove("hidden");
  haptic("tick");
  ta.focus();
}
function takeReply() { const r = replying; cancelReply(); return r; }
function cancelReply() { const wasEditing = editing; replying = null; editing = null; $("replyBar").classList.add("hidden"); if (wasEditing) { ta.value = ""; restoreDraft(); autosize(); syncSend(); } }
// ───────── disappearing messages ─────────
// meta/state.disappear = seconds (0 = off). New messages get an expiresAt time;
// once it passes, both apps hide the message and either one deletes it.
const expMs = (m) => m.expiresAt?.toDate?.().getTime?.() || (m.expiresAt?.seconds ? m.expiresAt.seconds * 1000 : 0);
const visible = (list) => { const now = nowSrv(); return list.filter((m) => !expMs(m) || expMs(m) > now); };
const TTL_LABEL = { 86400: "24 hours", 604800: "7 days", 7776000: "90 days" };
function sweepExpired() {
  if (!me) return;
  const now = nowSrv(), gone = rawMessages.filter((m) => expMs(m) && expMs(m) <= now);
  if (!gone.length) return;
  messages = visible(rawMessages).map(withPlain); renderMessages();
  const pins = gone.filter((m) => state.pins?.[m.id]); if (pins.length) setDoc(stateRef, { pins: Object.fromEntries(pins.map((m) => [m.id, deleteField()])) }, { merge: true }).catch(() => {});
  gone.slice(0, 20).forEach((m) => deleteDoc(at("messages", m.id)).catch(() => {}));
}
setInterval(sweepExpired, 60_000);
// The list above only holds the newest 400 messages, so older expired ones are found with a query.
let sweepingOld = false;
async function sweepOldExpired() {
  if (!me || sweepingOld || document.visibilityState !== "visible") return;
  sweepingOld = true;
  try {
    const cut = Timestamp.fromMillis(nowSrv() - 60_000); // a minute of slack, so the server agrees they're due
    const snap = await getDocs(query(col("messages"), where("expiresAt", "<", cut), limit(50)));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
  } catch (e) { console.warn("sweep", e); }
  finally { sweepingOld = false; }
}
setInterval(sweepOldExpired, 10 * 60_000);
function renderDisappear() {
  const v = String(Number(state.disappear) || 0);
  document.querySelectorAll("#disappearSeg button").forEach((b) => b.classList.toggle("on", b.dataset.s === v));
  $("otherName").classList.toggle("ttl", v !== "0");
}
$("disappearSeg").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-s]"); if (!b) return; haptic("tick");
  const secs = Number(b.dataset.s); if (secs === (Number(state.disappear) || 0)) return;
  await setDoc(stateRef, { disappear: secs }, { merge: true }).catch(() => toast("Couldn't change it"));
  addDoc(col("messages"), { from: me, type: "ping", createdAt: serverTimestamp(), ttl: { secs } }).catch(() => {});
});

// ───────── editing your own messages (within 15 minutes, like WhatsApp) ─────────
let editing = null;
const EDIT_MS = 15 * 60_000;
const canEdit = (m) => m.from === me && !m.locked && m.type === "text" && !m.pending && nowSrv() - msOf(m) < EDIT_MS;
function startEdit(m) {
  if (!canEdit(m)) return toast("You can only edit text messages for 15 minutes after sending");
  if (!editing) flushDraft(); // what you were typing comes back afterwards
  replying = null; editing = m;
  $("replyVerb").textContent = "Editing"; $("replyWho").textContent = "message";
  $("replyText").textContent = m.text;
  const bar = $("replyBar"); bar.className = `reply-bar q-${me} editing`; bar.classList.remove("hidden");
  ta.value = m.text; autosize(); syncSend(); ta.focus();
}
async function saveEdit(m, text) {
  if (text === m.text) return;
  if (!e2eKey) { showE2e(); throw new Error("locked"); }
  const enc = await seal(e2eKey, { t: text, r: m.replyTo || null, ...(plain.get(m.id)?.x && { x: plain.get(m.id).x }) }, me);
  const prev = plain.get(m.id);
  plain.set(m.id, { e: enc, t: text, r: m.replyTo || null, x: prev?.x || null });
  try { await setDoc(at("messages", m.id), { text: "", enc, edited: true }, { merge: true }); }
  catch (err) { if (prev) plain.set(m.id, prev); else plain.delete(m.id); throw Object.assign(new Error("rules"), { cause: err }); }
}
$("replyCancel").addEventListener("click", cancelReply);
$("messages").addEventListener("click", (e) => {
  const rb = e.target.closest(".reply-btn");
  if (rb) { startReply(messages.find((x) => x.id === rb.closest(".msg")?.dataset.id)); return; }
  const qb = e.target.closest(".quote"); if (!qb) return;
  const id = qb.dataset.jump, i = messages.findIndex((x) => x.id === id);
  if (i < 0) return toast("That message was unsent");
  if (messages.length - i > shown) { shown = messages.length - i + 10; renderMessages(false, true); }
  const target = nodeCache.get(id); if (!target) return;
  target.scrollIntoView({ block: "center", behavior: "smooth" });
  target.classList.remove("flash"); void target.offsetWidth; target.classList.add("flash");
});
// swipe right to reply
{
  let sx = 0, sy = 0, el = null, dx = 0, locked = null, armed = false, trail = [];
  const box = $("messages"), FAR = 56;
  box.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    el = e.target.closest(".msg:not(.ping-row)"); sx = e.clientX; sy = e.clientY; dx = 0; locked = null; armed = false; trail = [];
  }, { passive: true });
  box.addEventListener("pointermove", (e) => {
    if (!el) return;
    const mx = e.clientX - sx, my = e.clientY - sy;
    if (locked === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) { locked = Math.abs(mx) > Math.abs(my) * 1.3 && mx > 0 ? "x" : "y"; if (locked === "x") sx = e.clientX; }
    if (locked !== "x") return;
    const d = Math.max(0, e.clientX - sx), T = performance.now(); dx = d <= FAR ? d : FAR + rubber(d - FAR, 90); put(el, { x: dx }); // past the point where it counts, it resists
    trail.push([T, dx]); while (trail.length > 2 && T - trail[0][0] > 80) trail.shift();
    if ((dx >= FAR) !== armed) { armed = !armed; haptic(armed ? "tap" : "tick"); el.classList.toggle("swipe-ready", armed); }
  }, { passive: true });
  const end = (e) => {
    if (!el) return;
    const node = el, a = trail[0], b = trail.at(-1), v = a && b && b[0] - a[0] > 4 ? (b[1] - a[1]) / (b[0] - a[0]) * 1000 : 0; el = null; if (locked !== "x") return;
    if (armed && e.type === "pointerup") startReply(messages.find((x) => x.id === node.dataset.id));
    free(node); node.classList.remove("swipe-ready"); move(node, { x: 0 }, { preset: "pop", from: { x: dx }, v: { x: v } });
  };
  box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
}

// composer
const ta = $("textInput");
const autosize = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; };
const syncSend = () => { const has = ta.value.trim().length > 0; $("sendBtn").classList.toggle("ready", has); $("composer").classList.toggle("has-text", has); };
// what you were typing stays put if you close the app (on this device only)
const draftKey = () => lk(`menuli.draft.${me}`);
let draftT;
const saveDraft = () => { clearTimeout(draftT); draftT = setTimeout(() => { if (!me || editing) return; const v = ta.value; v.trim() ? localStorage.setItem(draftKey(), v.slice(0, 4000)) : localStorage.removeItem(draftKey()); }, 300); };
const flushDraft = () => { clearTimeout(draftT); if (!me || editing) return; const v = ta.value; v.trim() ? localStorage.setItem(draftKey(), v.slice(0, 4000)) : localStorage.removeItem(draftKey()); };
function restoreDraft() { const v = localStorage.getItem(draftKey()); if (v && !ta.value) { ta.value = v; autosize(); syncSend(); } }
const emo = emojiCodes(ta, $("composer"));
ta.addEventListener("input", () => { autosize(); syncSend(); sendTyping(); saveDraft(); });
// After sending, restart the phone keyboard so it's back on letters with a capital,
// like starting a fresh message (otherwise it stays on numbers/symbols).
const coarse = matchMedia("(pointer: coarse)");
function resetKeyboard() {
  if (!coarse.matches) return ta.focus();
  ta.blur(); ta.focus();
}
ta.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== ta) stopTyping(); }, 200));
ta.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) { e.preventDefault(); $("composer").requestSubmit(); }
  if (e.key === "ArrowUp" && !ta.value && !editing && !e.shiftKey && !e.ctrlKey && !e.altKey) { // edit the last thing you said
    const m = messages.findLast((x) => x.from === me && x.type !== "ping"); if (m && canEdit(m)) { e.preventDefault(); startEdit(m); }
  }
});
$("composer").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = ta.value.trim();
  if (!text) return;
  ta.value = ""; autosize(); resetKeyboard(); syncSend(); stopTyping(); clearTimeout(draftT); if (!editing) localStorage.removeItem(draftKey());
  haptic("tap");
  const btn = $("sendBtn"); btn.classList.remove("fly"); void btn.offsetWidth; btn.classList.add("fly");
  if (editing) {
    const m = editing; cancelReply();
    try { await saveEdit(m, text); } catch (err) { if (err.message === "rules") toast("Editing needs the new Firebase rules (see the chat with Claude)"); else if (err.message !== "locked") toast("Couldn't save the edit"); }
    return;
  }
  dropLine();
  const replyTo = takeReply(), ep = epoch;
  try { await sendMessage({ type: "text", text, ...(replyTo && { replyTo }) }); } catch (err) { if (err.message !== "locked") toast("Couldn't send — check your connection"); if (ep !== epoch) return; ta.value = text; autosize(); syncSend(); }
});

// ───────── media (Cloudinary) ─────────
$("fileInput").addEventListener("change", async (e) => {
  const files = [...e.target.files]; e.target.value = "";
  shots.open(files);
});
// paste images straight into the box
const isShot = (f) => /^(image|video)\//.test(f.type);
const sendAny = async (files) => { shots.open(files.filter(isShot)); for (const f of files.filter((f) => !isShot(f))) await sendFile(f); };
// a look at photos and videos before they go: a caption for each, or leave one out
const shots = (() => {
  let list = [], at = 0; // { file, url, text }
  const hide = () => { list.forEach((x) => URL.revokeObjectURL(x.url)); list = []; at = 0; $("shotsScreen").classList.add("hidden"); $("shotsMain").replaceChildren(); $("shotsStrip").replaceChildren(); $("shotsCaption").value = ""; };
  const node = (x, big) => { const v = x.file.type.startsWith("video/"), el = document.createElement(v ? "video" : "img"); el.src = x.url; if (v) { el.muted = !big; el.controls = big; el.playsInline = true; el.preload = "metadata"; } else el.alt = ""; return el; };
  function pick(i) {
    at = Math.max(0, Math.min(i, list.length - 1)); $("shotsMain").replaceChildren(node(list[at], true)); $("shotsCaption").value = list[at].text;
    [...$("shotsStrip").children].forEach((b, k) => { if (b.classList.contains("on") !== (k === at) && k === at) pop(b, .85); b.classList.toggle("on", k === at); });
  }
  function paint() {
    if (!list.length) return hide();
    const vid = list.filter((x) => x.file.type.startsWith("video/")).length, n = list.length, what = !vid ? "photo" : vid === n ? "video" : "item";
    $("shotsTitle").textContent = n === 1 ? `Send this ${what}?` : `${n} ${what}s`;
    $("shotsStrip").classList.toggle("hidden", n < 2);
    $("shotsStrip").replaceChildren(...list.map((x, i) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", `${i + 1} of ${n}`); b.append(node(x, false)); b.onclick = () => pick(i); return b; }));
    pick(at);
  }
  $("shotsCaption").addEventListener("input", () => { if (list[at]) list[at].text = $("shotsCaption").value; });
  $("shotsDrop").addEventListener("click", () => { haptic("tick"); const gone = at, [x] = list.splice(at, 1); if (x) URL.revokeObjectURL(x.url); const was = [...$("shotsStrip").children].map((n) => n.getBoundingClientRect().left); was.splice(gone, 1); paint(); [...$("shotsStrip").children].forEach((n, i) => { const dx = was[i] - n.getBoundingClientRect().left; if (dx) move(n, { x: 0 }, { from: { x: dx } }); }); });
  $("shotsClose").addEventListener("click", hide);
  $("shotsForm").addEventListener("submit", (e) => { e.preventDefault(); const go = list.map((x) => [x.file, x.text.trim()]), own = shots.took; hide(); if (own && ta.value.trim() === own) { ta.value = ""; autosize(); syncSend(); saveDraft(); } sendShots(go); });
  return {
    took: "",
    open(files) {
      files = files.filter(isShot); if (!files.length || !me) return;
      if (!e2eKey) return showE2e();
      const add = files.map((file) => ({ file, url: URL.createObjectURL(file), text: "" }));
      if (!list.length) { shots.took = editing ? "" : ta.value.trim(); add[0].text = shots.took; } // what was already typed becomes the caption
      list.push(...add); $("shotsScreen").classList.remove("hidden"); paint();
      if (!matchMedia("(pointer: coarse)").matches) $("shotsCaption").focus();
    },
    close() { const was = list.length > 0; hide(); return was; },
  };
})();
let sendShots = async (go) => { const ep = epoch; for (const [file, text] of go) if (ep === epoch) await uploadAndSend(file, text); };
ta.addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); sendAny(files); }
});
// computer: drop photos, videos or files anywhere on the chat
{
  let depth = 0; const chat = $("chat"), hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
  chat.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; chat.classList.add("dropping"); });
  chat.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
  chat.addEventListener("dragleave", () => { if (--depth <= 0) { depth = 0; chat.classList.remove("dropping"); } });
  chat.addEventListener("drop", (e) => {
    if (!hasFiles(e)) return; e.preventDefault(); depth = 0; chat.classList.remove("dropping");
    if (!e2eKey) return showE2e();
    sendAny([...e.dataTransfer.files]);
  });
}

async function shrinkImage(file, over = 8_000_000) {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < over) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", 0.88));
}

// encrypted photos are decrypted on this device as they scroll into view
const imgUrls = new Map(), imgLoading = new Map();
async function photoBlob(m) {
  if (!safeMedia(m.media?.url)) throw new Error("bad url");
  if (!e2eKey) throw new Error("locked");
  return new Blob([await openBytes(e2eKey, new Uint8Array(await (await fetch(m.media.url)).arrayBuffer()), m.from)], { type: m.media.mime || "image/jpeg" });
}
// a photo in the chat is shown a few hundred pixels wide: keep it at that size. Decoded, a full one takes 20 MB
const CHAT_PX = Math.min(1100, Math.round(360 * Math.min(3, devicePixelRatio || 1)));
let shrinker = null, shrinkN = 0, shrinkT = 0; const shrinking = new Map();
function forChat(blob, px = CHAT_PX) {
  if (blob.type === "image/gif" || blob.size < 120_000 || !window.OffscreenCanvas || !window.Worker) return blob; // moving, or small anyway
  if (!shrinker) {
    try { shrinker = new Worker("photo-worker.js"); } catch { return blob; }
    shrinker.onmessage = ({ data }) => { shrinking.get(data.id)?.(data.blob); shrinking.delete(data.id); clearTimeout(shrinkT); if (!shrinking.size) shrinkT = setTimeout(() => { shrinker?.terminate(); shrinker = null; }, 20_000); }; // nothing to do for a while: free its memory
    shrinker.onerror = () => { for (const r of shrinking.values()) r(null); shrinking.clear(); shrinker?.terminate(); shrinker = null; };
  }
  return new Promise((res) => { const id = ++shrinkN; clearTimeout(shrinkT); shrinking.set(id, (small) => res(small || blob)); shrinker.postMessage({ id, blob, px }); });
}
// the one for the viewer; the last three are kept. Phones can't zoom in it, so there it's as sharp as the screen and no bigger
function viewPx(m) { // longest side on this screen, in real pixels (0: the full photo)
  if (desk) return 0; const w = Number(m.media.w) || 0, h = Number(m.media.h) || 0; if (!w || !h) return 0;
  const k = Math.min((innerWidth - 24) / w, innerHeight * .88 / h); return Math.ceil(Math.max(w, h) * k * (devicePixelRatio || 1));
}
const bigUrls = new Map();
async function bigUrl(m) {
  let p = bigUrls.get(m.id); if (p) bigUrls.delete(m.id); else p = photoBlob(m).then((b) => (viewPx(m) ? forChat(b, viewPx(m)) : b)).then((b) => URL.createObjectURL(b)); bigUrls.set(m.id, p); p.catch(() => bigUrls.delete(m.id));
  while (bigUrls.size > 3) { const [k, old] = bigUrls.entries().next().value; bigUrls.delete(k); old.then((u) => URL.revokeObjectURL(u), () => {}); }
  return p;
}
const dropPhotos = () => { for (const u of imgUrls.values()) URL.revokeObjectURL(u); imgUrls.clear(); dropBig(); };
const dropBig = () => { for (const p of bigUrls.values()) p.then((u) => URL.revokeObjectURL(u), () => {}); bigUrls.clear(); };
function sealedImgUrl(m) {
  if (imgUrls.has(m.id)) return Promise.resolve(imgUrls.get(m.id));
  if (imgLoading.has(m.id)) return imgLoading.get(m.id);
  const p = (async () => {
    const url = URL.createObjectURL(await forChat(await photoBlob(m)));
    imgUrls.set(m.id, url); return url;
  })().finally(() => imgLoading.delete(m.id));
  imgLoading.set(m.id, p); return p;
}
const nearObs = new IntersectionObserver((en) => { for (const e of en) e.target.classList.toggle("near", e.isIntersecting && !e.target.matches(".ready, .failed")); }, { root: $("messages") }); // the shimmer only runs where it can be seen
const sealObs = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    const img = en.target; sealObs.unobserve(img);
    const m = messages.find((x) => x.id === img.closest(".msg")?.dataset.id); if (!m) continue;
    sealedImgUrl(m).then((url) => { img.src = url; img.classList.remove("pending"); img.classList.add("ready"); img.removeAttribute("data-seal"); })
      .catch((err) => { console.warn(err); img.classList.add("failed"); delete img.dataset.watch; });
  }
}, { root: $("messages"), rootMargin: "600px 0px" });
// a tiny, blurry stand-in (about 1 KB) that travels inside the encrypted message
async function tinyPreview(bmp) {
  const c = document.createElement("canvas"), k = 24 / Math.max(bmp.width, bmp.height);
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.6);
}

// encrypted uploads are named .enc: Cloudinary refuses files ending in .bin
function uploadToCloudinary(file, onProgress) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("upload_preset", cloudinary.uploadPreset);
    fd.append("folder", "menuli");
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/auto/upload`);
    xhr.upload.onprogress = (ev) => ev.lengthComputable && onProgress(ev.loaded / ev.total);
    xhr.onload = () => (xhr.status < 300 ? resolve(JSON.parse(xhr.responseText)) : reject(new Error(xhr.responseText)));
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(fd);
  });
}

async function uploadAndSend(file, caption = "") {
  if (!e2eKey) return showE2e();
  const isVideo = file.type.startsWith("video/");
  if (isVideo && file.size > 100_000_000) return toast("Videos must be under 100 MB");
  const bar = $("uploadBar"); bar.classList.remove("hidden");
  const setP = (p) => { $("uploadFill").style.setProperty("--p", p.toFixed(3)); $("uploadText").textContent = `Uploading ${isVideo ? "video" : "photo"}… ${Math.round(p * 100)}%`; };
  setP(0);
  try {
    if (!isVideo) {
      // photos are encrypted on this device, like voice messages and files
      const img = file.type === "image/gif" ? file : await shrinkImage(file, 1_500_000);
      if (img.size > 9_500_000) return toast("That photo is too big (10 MB max)");
      const bmp = await createImageBitmap(img).catch(() => null);
      const secret = { mime: img.type || "image/jpeg", ...(bmp && { w: bmp.width, h: bmp.height, prev: await tinyPreview(bmp).catch(() => "") }) };
      bmp?.close?.();
      const sealed = await sealBytes(e2eKey, new Uint8Array(await img.arrayBuffer()), me);
      const res = await uploadToCloudinary(new File([sealed], "photo.enc", { type: "application/octet-stream" }), setP);
      const replyTo = takeReply();
      await sendMessage({ type: "media", media: { kind: "image", url: res.secure_url, sealed: 1, secret }, text: caption || "", ...(replyTo && { replyTo }) });
      return;
    }
    const res = await uploadToCloudinary(file, setP);
    const base = `https://res.cloudinary.com/${cloudinary.cloudName}`;
    const media = res.resource_type === "video"
      ? { kind: "video", url: res.secure_url, thumb: `${base}/video/upload/so_0,w_640,c_limit,q_auto,f_jpg/${res.public_id}.jpg`, w: res.width || null, h: res.height || null }
      : { kind: "image", url: res.secure_url, thumb: res.secure_url.replace("/upload/", "/upload/w_640,c_limit,q_auto,f_auto/"), w: res.width || null, h: res.height || null };
    const replyTo = takeReply();
    await sendMessage({ type: "media", media, text: caption || "", ...(replyTo && { replyTo }) });
  } catch (err) {
    console.error(err);
    toast(`Couldn't send that: ${sendWhy(err)}`);
  } finally { bar.classList.add("hidden"); }
}

// lightbox
let lbM = null; // the message whose photo is showing (null: a profile picture or a view-once photo)
$("messages").addEventListener("click", (e) => {
  const t = e.target.closest("[data-full]"); if (!t) return;
  const m = messages.find((x) => x.id === t.closest(".msg")?.dataset.id); if (m) viewPhoto(m, t);
});
function openLb(url, kind, from, m = null, side = 0) {
  const lb = $("lightbox"); lbM = m; clearTimeout(closeLb.t);
  $("lbBody").innerHTML = kind === "video" ? `<video src="${esc(url)}" controls autoplay playsinline></video>` : `<img src="${esc(url)}" alt="">`;
  const mw = Number(m?.media.w) || 0, mh = Number(m?.media.h) || 0; if (mw && mh && m.media.sealed) Object.assign(lbPic().style, { width: `min(100%, ${mw}px, calc(88dvh * ${(mw / mh).toFixed(4)}))`, aspectRatio: `${mw} / ${mh}`, height: "auto" }); // the same size from small to full
  lb.classList.toggle("nav", !!m);
  if (m) {
    const list = info.photos(), i = list.findIndex((x) => x.id === m.id);
    $("lbWho").firstChild.textContent = m.from === me ? "You" : nickOf(m.from); $("lbWho").lastChild.textContent = fullTime(m.createdAt?.toDate?.() || new Date());
    $("lbPrev").classList.toggle("hidden", i <= 0); $("lbNext").classList.toggle("hidden", i < 0 || i >= list.length - 1);
    $("lbGo").classList.toggle("hidden", !messages.some((x) => x.id === m.id));
  }
  lb.style.removeProperty("--dim"); lb.classList.remove("hidden", "closing"); lbFrom(from, side);
}
// where the photo on screen belongs: its thumbnail in the chat or in the card, if that can be seen
let lbHome = null;
const lbPic = () => $("lbBody").querySelector("img, video");
const lbShow = (el) => { lbHome?.classList.remove("away"); lbHome = el || null; };
function lbSpot(el) { // thumbnail → how the big picture has to sit to cover exactly that
  const r = el?.checkVisibility?.() && el.getBoundingClientRect(), b = lbPic(); if (!r || !r.width || !b || r.bottom < 0 || r.top > innerHeight) return null;
  const c = $("lightbox"), w = b.offsetWidth, h = b.offsetHeight; if (!w || !h) return null;
  return { x: r.left + r.width / 2 - c.clientWidth / 2, y: r.top + r.height / 2 - c.clientHeight / 2, scale: Math.max(r.width / w, r.height / h) };
}
function lbFrom(el, side) {
  const b = lbPic(); if (!b) return; if (side) return void move(b, { x: 0, y: 0, scale: 1, opacity: 1 }, { from: { x: side * innerWidth, y: 0, scale: 1, opacity: 1 } });
  const go = () => { if (b !== lbPic()) return; const q = lbSpot(el); if (q) { lbShow(el); el.classList.add("away"); move(b, { x: 0, y: 0, scale: 1 }, { from: q }); } else move(b, { scale: 1, opacity: 1 }, { from: { scale: .7, opacity: 0 } }); };
  if (b.tagName === "IMG" && !b.complete) { b.style.opacity = 0; const on = () => { b.style.opacity = ""; go(); }; b.decode().then(on, on); } else go();
}
async function viewPhoto(m, from, side) {
  if (!safeMedia(m.media?.url)) return;
  const ep = epoch; let url = m.media.url; viewPhoto.want = m.id;
  if (m.media.sealed && m.media.kind === "image") {
    if (!e2eKey) return showE2e();
    try { url = await sealedImgUrl(m); } catch (err) { console.warn(err); return toast("Couldn't open the photo"); }
    if (ep !== epoch || viewPhoto.want !== m.id) return;
  }
  openLb(url, m.media.kind, from, m, side);
  if (m.media.sealed && m.media.kind === "image" && !(viewPx(m) && viewPx(m) < CHAT_PX * 1.15)) { // the one from the chat is there at once; the full one takes its place when it's ready
    const b = lbPic(); bigUrl(m).then(async (u) => { const i = new Image(); i.src = u; await i.decode(); if (b.isConnected && lbM === m) b.src = u; }).catch((err) => console.warn("full photo", err.message));
  }
}
function stepPhoto(d) {
  if (!lbM) return; const list = info.photos(), to = list[list.findIndex((x) => x.id === lbM.id) + d];
  if (!to) return false; lbShow(null); viewPhoto(to, null, d); return true;
}
$("lbPrev").addEventListener("click", () => stepPhoto(-1)); $("lbNext").addEventListener("click", () => stepPhoto(1));
$("lbGo").addEventListener("click", () => { const id = lbM?.id; closeLb(); info.leave(); if (id) jumpTo(id); });
$("lbSave").addEventListener("click", async () => {
  const m = lbM; if (!m) return; const video = m.media.kind === "video", b = $("lbSave"), d = m.createdAt?.toDate?.() || new Date();
  b.disabled = true;
  try {
    const mime = m.media.mime || (video ? "video/mp4" : "image/jpeg"), ext = { "image/png": "png", "image/gif": "gif", "image/webp": "webp", "video/webm": "webm", "video/quicktime": "mov" }[mime] || (video ? "mp4" : "jpg");
    const name = `${brand.name} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}.${ext}`;
    if (native && CR?.saveMedia) {
      if (m.media.sealed) {
        const bytes = new Uint8Array(await (await photoBlob(m)).arrayBuffer()); let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        await CR.saveMedia({ name, mime, album: brand.name, data: btoa(bin) });
      } else { toast("Saving…"); await CR.saveMedia({ name, mime, album: brand.name, url: m.media.url }); }
      return toast(`Saved to your ${video ? "videos" : "photos"}`);
    }
    const blob = m.media.sealed ? await photoBlob(m) : await (await fetch(m.media.url)).blob();
    const url = URL.createObjectURL(blob), a = Object.assign(document.createElement("a"), { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) { console.warn(err); toast("Couldn't save it"); } finally { b.disabled = false; }
});
document.addEventListener("keydown", (e) => { if ($("lightbox").classList.contains("hidden") || !lbM) return; if (e.key === "ArrowLeft") stepPhoto(-1); if (e.key === "ArrowRight") stepPhoto(1); });
{ // one finger: sideways to the next photo, up or down to put it back. It follows, and leaves with your speed
  const lb = $("lightbox"), skip = (e) => (e.target.closest("button, .lb-acts") || !lbPic() || lb.classList.contains("closing") ? false : undefined);
  let dx = 0;
  drag(lb, { axis: "x", start: skip,
    move(d) { const b = lbPic(), list = info.photos(), i = lbM ? list.findIndex((x) => x.id === lbM.id) : -1, end = i < 0 || (d > 0 ? i === 0 : i >= list.length - 1); dx = end ? rubber(d, 260) : d; put(b, { x: dx }); },
    end(d, v) {
      const b = lbPic(), go = lbM && (Math.abs(d) > innerWidth * .3 || Math.abs(v) > 450) && v * d >= 0; free(b);
      const list = info.photos(), i = lbM ? list.findIndex((x) => x.id === lbM.id) : -1, next = go && list[i - Math.sign(d)];
      if (!next) return void move(b, { x: 0 }, { from: { x: dx }, v: { x: v } });
      haptic("tick"); const old = b.cloneNode(); old.className = "lb-old"; lb.append(old); move(old, { x: Math.sign(d) * innerWidth }, { from: { x: dx }, v: { x: v }, hold: true }).then(() => old.remove()); stepPhoto(-Math.sign(d));
    } });
  let at = { x: 0, y: 0, scale: 1 };
  drag(lb, { axis: "y", start: skip,
    move(d, side) { const k = Math.min(1, Math.abs(d) / 420); at = { x: side * .6, y: d, scale: 1 - k * .28 }; put(lbPic(), at); lb.style.setProperty("--dim", (1 - k * .75).toFixed(3)); },
    end(d, v) {
      const b = lbPic(); free(b);
      if (Math.abs(d) > 110 || Math.abs(v) > 600) { move(b, { x: at.x, y: at.y, scale: at.scale }, { from: at, hold: true }); lbV = { y: v }; haptic("tick"); closeLb(); }
      else { lb.style.removeProperty("--dim"); move(b, { x: 0, y: 0, scale: 1 }, { from: at, v: { y: v } }); }
    } });
}
let lbV = {}; // the speed a finger gave it
const closeLb = () => {
  const lb = $("lightbox"); if (lb.classList.contains("hidden")) return;
  const was = lbM; viewPhoto.want = lbM = null;
  if (onceOpen) { URL.revokeObjectURL(onceOpen.url); onceOpen = null; }
  const b = lbPic(), home_ = lbHome || (was && document.querySelector(`#mediaScreen:not(.hidden) [data-photo="${CSS.escape(was.id)}"], .msg[data-id="${CSS.escape(was.id)}"] [data-full]`)), m = lbSpot(home_); if (m) { lbShow(home_); home_.classList.add("away"); }
  lb.classList.add("closing"); if (b) { b.style.transform = ""; m ? move(b, m, { v: lbV, hold: true }) : move(b, { scale: .8, opacity: 0 }, { preset: "press", hold: true }); } lbV = {};
  closeLb.t = setTimeout(() => { lb.classList.add("hidden"); lb.classList.remove("closing"); $("lbBody").innerHTML = ""; lbShow(null); clearTimeout(dropBig.t); dropBig.t = setTimeout(() => { if (!lbM) dropBig(); }, 45_000); }, m ? 330 : 200); // the last few stay a moment, for a second look
};
$("lbClose").addEventListener("click", closeLb);
$("lightbox").addEventListener("click", (e) => { if (e.target.id === "lightbox") closeLb(); });

// ───────── reactions (long-press / right-click / double-click) ─────────
const EMOJIS = ["❤️", "😂", "🥺", "😍", "😮", "👍"];
let reactTarget = null, pressTimer = null;
function openReact(msgEl, x, y, only) { // only: "react" or "more" (the Windows buttons), otherwise both
  const m = messages.find((mm) => mm.id === msgEl.dataset.id);
  if (!m || m.type === "ping") return;
  reactTarget = m;
  const pop = $("reactPop");
  pop.innerHTML = EMOJIS.map((e) => `<button data-e="${e}">${e}</button>`).join("");
  pop.classList.remove("hidden");
  const w = pop.offsetWidth;
  pop.style.left = `${Math.max(8, Math.min(x - w / 2, innerWidth - w - 8))}px`;
  pop.style.top = `${Math.max(8, y - 64)}px`;
  // actions under the emojis (above them if there's no room below)
  const menu = $("msgMenu"), starred = !!state.stars?.[me]?.[m.id], pinned = !!state.pins?.[m.id];
  const canCopy = !m.locked && !!m.text;
  menu.innerHTML = [
    `<button data-act="reply"><span>${ic("reply")}</span>Reply</button>`,
    canCopy ? `<button data-act="copy"><span>${ic("copy")}</span>Copy</button>` : "",
    canEdit(m) ? `<button data-act="edit"><span>${ic("pencil")}</span>Edit</button>` : "",
    `<button data-act="star"><span>${ic("star", starred ? "fill" : "")}</span>${starred ? "Unstar" : "Star"}</button>`,
    `<button data-act="pin"><span>${ic("pin")}</span>${pinned ? "Unpin" : "Pin"}</button>`,
    m.from === me ? `<button data-act="info"><span>${ic("info")}</span>Info</button>` : "",
    m.from === me ? `<button data-act="del" class="danger"><span>${ic("trash")}</span>Unsend</button>` : "",
  ].join("");
  menu.classList.remove("hidden");
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  const below = y + 14 + mh < innerHeight - 8;
  menu.style.left = `${Math.max(8, Math.min(x - mw / 2, innerWidth - mw - 8))}px`;
  menu.style.top = `${below ? y + 14 : Math.max(8, y - (only === "more" ? 22 : 74) - mh)}px`;
  if (!below) pop.style.top = `${Math.max(8, y - 64)}px`;
  if (only === "react") menu.classList.add("hidden"); if (only === "more") pop.classList.add("hidden");
  haptic("firm");
}
const closeReact = () => { $("reactPop").classList.add("hidden"); $("msgMenu").classList.add("hidden"); reactTarget = null; };
// tapping an emoji makes it burst before the popover closes
$("reactPop").addEventListener("pointerdown", (e) => { const b = e.target.closest("button[data-e]"); if (b) b.classList.add("picked"); });
const box = $("messages");
box.addEventListener("contextmenu", (e) => { const el = e.target.closest(".msg"); if (el && !e.target.closest("a")) { e.preventDefault(); openReact(el, e.clientX, e.clientY); } });
box.addEventListener("dblclick", (e) => { const el = e.target.closest(".msg"); if (el && !e.target.closest("[data-full]")) openReact(el, e.clientX, e.clientY); });
box.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  const el = e.target.closest(".msg"); if (!el) return;
  pressTimer = setTimeout(() => { openReact(el, e.clientX, e.clientY); const b = el.querySelector(".bubble"); if (b) move(b, { scale: 1 }, { preset: "joy" }); }, 450);
});
["pointerup", "pointercancel", "pointermove", "scroll"].forEach((ev) => box.addEventListener(ev, () => clearTimeout(pressTimer), { passive: true }));
$("reactPop").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b || !reactTarget) return;
  const m = reactTarget, face = b.getBoundingClientRect(); closeReact();
  const ref = at("messages", m.id), off = m.reactions?.[me] === b.dataset.e; haptic("tap");
  const done = updateDoc(ref, new FieldPath("reactions", me), off ? deleteField() : b.dataset.e).catch(() => toast("Couldn't react"));
  if (!off) for (let k = 0; k < 12; k++) { // as soon as it shows on the message: that one is the one you picked
    await new Promise((r) => requestAnimationFrame(r)); const to = [...(nodeCache.get(m.id)?.querySelectorAll(".reacts span") || [])].find((n) => n.textContent === b.dataset.e && !n.dataset.old); if (!to || messages.find((x) => x.id === m.id)?.reactions?.[me] !== b.dataset.e) continue;
    to.style.animation = "none"; travel("react", face, to, { preset: "joy" }); break;
  }
  return done;
});
document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#reactPop, #msgMenu")) closeReact(); });
$("msgMenu").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-act]"); if (!b || !reactTarget) return;
  const m = reactTarget, act = b.dataset.act;
  if (act === "del" && !b.classList.contains("confirm")) { b.classList.add("confirm"); b.lastChild.textContent = "Tap again to unsend"; return; }
  closeReact();
  if (act === "reply") return startReply(m);
  if (act === "edit") return startEdit(m);
  if (act === "copy") { try { await navigator.clipboard.writeText(m.text); toast("Copied"); } catch { toast("Couldn't copy"); } return; }
  if (act === "star") {
    const on = !!state.stars?.[me]?.[m.id];
    await setDoc(stateRef, { stars: { [me]: { [m.id]: on ? deleteField() : Date.now() } } }, { merge: true }).catch(() => {});
    return toast(on ? "Unstarred" : "Starred");
  }
  if (act === "pin") {
    const on = !!state.pins?.[m.id];
    if (!on && Object.keys(state.pins || {}).length >= 3) return toast("You can pin up to 3 messages. Unpin one first.");
    await setDoc(stateRef, { pins: { [m.id]: on ? deleteField() : { by: me, at: Date.now() } } }, { merge: true }).catch(() => {});
    return toast(on ? "Unpinned" : "Pinned");
  }
  if (act === "info") return showInfo(m);
  if (act === "del") {
    const el = nodeCache.get(m.id);
    el?.classList.add("unsending");
    setTimeout(() => deleteDoc(at("messages", m.id)).catch(() => { el?.classList.remove("unsending"); toast("Couldn't unsend"); }), 260);
    if (state.pins?.[m.id]) setDoc(stateRef, { pins: { [m.id]: deleteField() } }, { merge: true }).catch(() => {});
  }
});

// ───────── message info, starred, pinned, search ─────────
const fullTime = (d) => fmt(d, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const preview = (m) => m.locked ? "🔒 Encrypted message" : m.media ? (KIND_LABEL[m.media.kind] || "📷 Photo") + (m.text ? ` · ${m.text}` : m.media.kind === "file" && m.media.name ? ` · ${m.media.name}` : "") : m.text || "";
function openSheet(title, html) { $("sheetTitle").textContent = title; $("sheetBody").innerHTML = html; $("sheetWrap").classList.remove("hidden"); }
function closeSheet() { $("sheetWrap").classList.add("hidden"); }
$("sheetClose").addEventListener("click", closeSheet);
$("sheetWrap").addEventListener("click", (e) => { if (e.target === $("sheetWrap")) closeSheet(); });
function seenAt(m) {
  const t = msOf(m), log = Array.isArray(state.readLog?.[other]) ? state.readLog[other] : [];
  const hit = log.filter((x) => x.t >= t).sort((a, b) => a.at - b.at)[0];
  return hit ? new Date(hit.at) : (state.read?.[other] || 0) >= t ? true : null;
}
function showInfo(m) {
  const sent = m.createdAt?.toDate?.() || new Date(), seen = seenAt(m);
  openSheet("Message info", `<div class="info-preview">${esc(String(preview(m)).slice(0, 300))}</div>
    <div class="info-row"><span>${ic("check")} Sent</span><b>${fullTime(sent)}</b></div>
    <div class="info-row ${seen ? "seen" : ""}"><span>${ic("eye")} Seen</span><b>${seen instanceof Date ? fullTime(seen) : seen ? "Yes" : "Not yet"}</b></div>
    <div class="info-row"><span>${ic("lock")} Encryption</span><b>${m.enc ? "End-to-end" : "Before encryption was on"}</b></div>`);
}
function jumpTo(id) {
  const i = messages.findIndex((x) => x.id === id);
  if (i < 0) return toast("That message isn't loaded anymore");
  if (messages.length - i > shown) { shown = messages.length - i + 10; renderMessages(false, true); }
  const target = nodeCache.get(id); if (!target) return;
  target.scrollIntoView({ block: "center", behavior: "smooth" });
  target.classList.remove("flash"); void target.offsetWidth; target.classList.add("flash");
}
$("starredBtn").addEventListener("click", () => {
  openSide(false);
  const ids = Object.entries(state.stars?.[me] || {}).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const rows = ids.map((id) => messages.find((x) => x.id === id)).filter(Boolean);
  openSheet("Starred messages", rows.length ? rows.map((m) => `<button type="button" class="star-row" data-go="${esc(m.id)}"><b>${m.from === me ? "You" : esc(nickOf(m.from))}</b><span>${esc(String(preview(m)).slice(0, 160))}</span><small>${fullTime(m.createdAt?.toDate?.() || new Date())}</small></button>`).join("")
    : `<p class="muted sheet-empty">Nothing starred yet. Long-press (or right-click) a message and pick Star.</p>`);
});
$("sheetBody").addEventListener("click", (e) => { const g = e.target.closest("[data-go]"); if (g) { closeSheet(); info.leave(); jumpTo(g.dataset.go); } });

// pinned bar: newest pin first, tap to jump, tap again for the next pin
let pinIdx = 0;
function renderPins() {
  const pins = Object.entries(state.pins || {}).sort((a, b) => b[1].at - a[1].at);
  const bar = $("pinBar");
  if (!pins.length) { bar.classList.add("hidden"); return; }
  pinIdx %= pins.length;
  const [id] = pins[pinIdx], m = messages.find((x) => x.id === id);
  bar.dataset.id = id;
  $("pinLabel").textContent = pins.length > 1 ? `Pinned message ${pinIdx + 1} of ${pins.length}` : "Pinned message";
  $("pinText").textContent = m ? preview(m) : "Tap to see";
  bar.classList.remove("hidden");
}
$("pinBar").addEventListener("click", () => { jumpTo($("pinBar").dataset.id); pinIdx++; renderPins(); if (Object.keys(state.pins || {}).length > 1) move($("pinBar").querySelector(".pin-body"), { y: 0, opacity: 1 }, { preset: "pop", from: { y: 12, opacity: 0 } }); });

// search the loaded (decrypted) messages
let hits = [], hitIdx = -1;
$("searchBtn").addEventListener("click", () => { $("searchBar").classList.remove("hidden"); $("searchInput").focus(); });
function closeSearch() { $("searchBar").classList.add("hidden"); $("searchInput").value = ""; hits = []; clearHits(); $("searchCount").textContent = ""; }
const clearHits = () => document.querySelectorAll(".msg.hit, .msg.hit-cur").forEach((n) => n.classList.remove("hit", "hit-cur"));
$("searchClose").addEventListener("click", closeSearch);
function runSearch() {
  const q = $("searchInput").value.trim().toLowerCase();
  clearHits();
  hits = q.length < 2 ? [] : messages.filter((m) => !m.locked && (m.text || "").toLowerCase().includes(q) || (m.media?.name || "").toLowerCase().includes(q)).map((m) => m.id);
  hitIdx = hits.length - 1;
  showHit();
}
function showHit() {
  const count = !$("searchInput").value.trim() ? "" : hits.length ? `${hitIdx + 1} of ${hits.length}` : "No results"; roll($("searchCount"), count);
  document.querySelectorAll(".msg.hit-cur").forEach((n) => n.classList.remove("hit-cur"));
  if (!hits.length) return;
  const id = hits[hitIdx];
  const i = messages.findIndex((x) => x.id === id);
  if (messages.length - i > shown) { shown = messages.length - i + 10; renderMessages(false, true); }
  hits.forEach((h) => nodeCache.get(h)?.classList.add("hit"));
  const n = nodeCache.get(id); n?.classList.add("hit-cur"); n?.scrollIntoView({ block: "center", behavior: "smooth" });
}
let searchT; $("searchInput").addEventListener("input", () => { clearTimeout(searchT); searchT = setTimeout(runSearch, 180); });
$("searchInput").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $(e.shiftKey ? "searchDown" : "searchUp").click(); } if (e.key === "Escape") { e.stopPropagation(); closeSearch(); } });
$("searchUp").addEventListener("click", () => { if (hits.length) { hitIdx = (hitIdx - 1 + hits.length) % hits.length; showHit(); } });
$("searchDown").addEventListener("click", () => { if (hits.length) { hitIdx = (hitIdx + 1) % hits.length; showHit(); } });

// ───────── sidebar ─────────
const openSide = (open) => { $("sidebar").classList.toggle("open", open); $("scrim").classList.toggle("show", open); $("sidebar").setAttribute("aria-hidden", !open); };
$("menuBtn").addEventListener("click", () => openSide(true));
$("closeSide").addEventListener("click", () => openSide(false));
$("scrim").addEventListener("click", () => openSide(false));
// Escape (computer) and the back button (Android) close whatever is on top,
// one thing at a time, before leaving the app.
const shown_ = (id) => !$(id).classList.contains("hidden");
function goBack(stay) {
  if (shown_("promo")) { $("promo").classList.add("hidden"); return true; }
  if (shown_("lightbox")) { closeLb(); return true; }
  if (shown_("camScreen")) { closeCamera(); return true; }
  if (shown_("reactPop") || shown_("msgMenu")) { closeReact(); return true; }
  if (emo.close() || shots.close()) return true;
  if (shown_("attachMenu")) { $("attachMenu").classList.add("hidden"); return true; }
  if (shown_("sheetWrap")) { closeSheet(); return true; }
  if (call && shown_("callScreen") && $("callScreen").dataset.mode !== "incoming") { minimizeCall(); return true; }
  if (shown_("gameScreen")) { $("gameClose").click(); return true; }
  if (shown_("calScreen")) { $("calClose").click(); return true; }
  if (shown_("playScreen")) { $("playClose").click(); return true; }
  if (shown_("hubScreen")) { $("hubClose").click(); return true; }
  if (shown_("ytScreen")) { ytBack(); return true; }
  if (info.back()) return true;
  if (shown_("watchPanel") && !document.fullscreenElement) { hideWatch(); return true; }
  if ($("sidebar").classList.contains("open")) { openSide(false); return true; }
  if (rec) { stopRec(false); return true; }
  if (me && shown_("searchBar")) { closeSearch(); return true; }
  if (replying || editing) { cancelReply(); return true; }
  if (!stay && acct?.owner && me) { if (canLeave()) showHome(); return true; }
  return false;
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && goBack(true)) e.preventDefault();
  // Ctrl+F (or ⌘F) searches the chat
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && me && !$("chat").classList.contains("hidden")) { e.preventDefault(); $("searchBtn").click(); }
});
window.Capacitor?.Plugins?.App?.addListener?.("backButton", () => { if (!goBack()) window.Capacitor.Plugins.App.minimizeApp?.().catch?.(() => {}); });

// Windows: everything the mouse can do (desktop-mouse.js)
const mouse = desk && win.desktopMouse({
  $, ic, esc, find: (id) => messages.find((m) => m.id === id && m.type !== "ping"), reply: (id) => startReply(messages.find((m) => m.id === id)), react: openReact,
  menuOpen: () => shown_("reactPop") || shown_("msgMenu"),
  typing: () => me && shown_("chat") && !["lightbox", "camScreen", "shotsScreen", "sheetWrap", "callScreen", "gameScreen", "calScreen", "playScreen", "hubScreen", "ytScreen", "e2eScreen", "promo"].some(shown_) && !document.querySelector(".ny"),
  chat: (id) => (acct?.owner ? home.rowInfo(id) : { unread: 0, muted: muted() }),
  row: async (k, id) => {
    try {
      if (k === "info") { if (acct.owner && (cid || "main") !== id) { if (!canLeave()) return; openChat(id === "main" ? null : id); } if (!info.isOpen()) info.open(); return; }
      const ref = acct.owner ? home.stateOf(id) : stateRef, who = acct.owner ? "a" : "b";
      if (k === "read") return await setDoc(ref, { read: { a: home.rowInfo(id).last } }, { merge: true });
      await setDoc(ref, { mute: { [who]: k === "unmute" ? deleteField() : k === "mute8" ? Date.now() + 8 * 3600e3 : MUTE_FOREVER } }, { merge: true }); toast(k === "unmute" ? "Notifications are back on" : "Muted");
    } catch { toast("Couldn't save that. Check your connection"); }
  },
  nav: (d) => {
    if (d < 0 && goBack(true)) return;
    if (!acct?.owner) return; const v = visits; let i = v.at + d; if (!me && d < 0) i = v.at;
    while (v.list[i] && v.list[i] !== "main" && !home.info(v.list[i])) i += d; // removed since
    if (!v.list[i] || !canLeave()) return; v.at = i; openChat(v.list[i] === "main" ? null : v.list[i]);
  },
});

// nickname (debounced save)
let nickT;
async function saveNick() {
    clearTimeout(nickT); if (!me) return;
    const v = $("nickOther").value.trim().slice(0, 30);
    if (v === (state.nicknames?.[other] || "")) return;
    const who = people[other].name;
    try { await setDoc(stateRef, { nicknames: { [other]: v || deleteField() } }, { merge: true }); toast(v ? `Saved: you call ${who} “${v}”` : "Nickname cleared"); }
    catch { toast("Couldn't save the nickname"); }
}
$("nickOther").addEventListener("input", () => { clearTimeout(nickT); nickT = setTimeout(saveNick, 700); });
$("nickOther").addEventListener("change", saveNick); // leaving the box saves right away

// profile picture upload
// the owner has one photo for every chat; with no chat open, this device's copy is updated here
async function setMyPhoto(url) {
  const who = acct.owner ? "a" : "b", refs = acct.owner ? home.states() : [stateRef], home_ = !me;
  await Promise.all(refs.map((ref) => setDoc(ref, { avatars: { [who]: url || deleteField() } }, { merge: true })));
  if (home_ && !me) { const a = { ...avatars }; if (url) a[who] = url; else delete a[who]; saveAvatars(a); paintAvatars(); }
}
$("pfpInput").addEventListener("change", async (e) => {
  const file = e.target.files?.[0]; e.target.value = "";
  if (!file || !acct) return;
  if (!file.type.startsWith("image/")) return toast("Pick a photo");
  $("meAvatar").classList.add("uploading");
  jobs++;
  try {
    const res = await uploadToCloudinary(await shrinkImage(file), () => {});
    const url = res.secure_url.replace("/upload/", "/upload/c_fill,g_face,w_256,h_256,q_auto,f_auto/");
    await setMyPhoto(url);
    toast("Profile picture updated");
  } catch (err) { console.error(err); toast("Couldn't upload that photo"); }
  finally { jobs--; $("meAvatar").classList.remove("uploading"); }
});
$("pfpRemove").addEventListener("click", async () => {
  await setMyPhoto(null).catch(() => toast("Couldn't remove it"));
});

// nudge
let lastPing = 0;
$("pingBtn").addEventListener("click", async () => {
  if (Date.now() - lastPing < 10_000) return toast("Nudged! Give it a moment");
  lastPing = Date.now();
  nudge();
  const ep = epoch;
  try { await sendMessage({ type: "ping" }); } catch { lastPing = 0; return toast("Couldn't send"); }
  if (ep !== epoch) return;
  toast(`Nudged ${nickOf(other)}`);
  $("pingInfo").textContent = `Last sent ${timeStr(new Date())}`;
});

// notifications
const isDesktop = !!window.desktop;
const native = !!window.Capacitor?.isNativePlatform?.();
const LN = native ? window.Capacitor.Plugins?.LocalNotifications : null;
// Android's web view doesn't reliably say when the app goes to the background,
// so listen to the app itself (and the older pause/resume events as a backup).
let appActive = true;
window.Capacitor?.Plugins?.App?.addListener?.("appStateChange", ({ isActive }) => { appActive = isActive; callAway(!isActive); if (isActive) { setTimeout(markRead, 300); setTimeout(() => { ringHere(); chatSeen(); }, 100); paintFullScreen(); } else syncRunner(); });
document.addEventListener("pause", () => { appActive = false; });
document.addEventListener("resume", () => { appActive = true; });
let lnReady = false;
async function nativeNotifPerm() {
  if (!LN) return "unsupported";
  try { return (await LN.checkPermissions()).display; } catch { return "unsupported"; }
}
async function updateNotifBtn() {
  const b = $("notifBtn");
  const set = (t, off) => { b.textContent = t; b.disabled = !!off; };
  if (isDesktop) return set("Desktop notifications are on", true);
  if (native) {
    if (!LN) return set("Install the new app version to get notifications", true);
    const p = await nativeNotifPerm();
    if (p === "granted") return set("Notifications are on", true);
    if (p === "denied") return set("Notifications are off in phone settings", true);
    return set("Turn on notifications");
  }
  if (!("Notification" in window)) return set("Notifications not supported here", true);
  if (Notification.permission === "granted") set("Notifications are on", true);
  else if (Notification.permission === "denied") set("Notifications blocked in browser settings", true);
}
async function enableNativeNotifs() {
  if (!LN) return;
  try {
    if ((await nativeNotifPerm()) !== "granted") await LN.requestPermissions();
    if (!lnReady) { await LN.createChannel({ id: "messages", name: "Messages", description: "New messages", importance: 5, visibility: 0, vibration: true }).catch(() => {}); lnReady = true; }
  } catch (e) { console.warn("notifications", e); }
  updateNotifBtn();
}
updateNotifBtn();
// Android 14+ asks separately before a call may fill the lock screen
async function paintFullScreen() { const o = await CR?.fullScreen().catch(() => null); $("ringPermBtn").classList.toggle("hidden", !o || o.ok); }
$("ringPermBtn").addEventListener("click", () => CR.askFullScreen().catch(() => toast("Look for full-screen notifications in your phone's settings")));
paintFullScreen();
$("notifBtn").addEventListener("click", async () => {
  if (native) { await enableNativeNotifs(); initPush(); return; }
  await Notification.requestPermission(); updateNotifBtn();
});
let lnId = Date.now() % 100000;
// one line about a message, for a notification; null when it isn't worth one
function noteText(m) {
  if (m.ttl || (m.call && m.call.status !== "missed")) return null;
  return m.cal ? "📅 Added a date to your calendar" : m.watch ? (m.watch.music ? "🎵 Wants to listen to music together" : "📺 Wants to watch YouTube together") : m.viewOnce ? "① Photo" : m.locked ? "🔒 New message" : m.play ? "🎮 " + playLine(m): m.game ? "♟️ " + gameLine(m) : m.call ? "📞 Missed call" : m.type === "ping" ? "👋 nudged you" : m.type === "media" ? (KIND_LABEL[m.media?.kind] || "📷 Photo") + (m.text ? ` · ${m.text}` : "") : m.text;
}
// muted chats: meta/state.mute[me] = until when. Unread still counts and calls still ring
const muted = (who = me) => (state.mute?.[who] || 0) > Date.now();
const MUTE_FOREVER = 9e15;
$("muteBtn").addEventListener("click", () => {
  openSheet("Mute notifications", `<div class="opt-list">${[[8 * 3600e3, "8 hours"], [7 * 86400e3, "1 week"], [0, "Always"]].map(([ms, t]) => `<button type="button" class="btn full" data-mute="${ms}">${t}</button>`).join("")}${muted() ? `<button type="button" class="btn full primary" data-mute="off">Turn notifications back on</button>` : ""}</div>
    <p class="muted small">Calls still ring, and unread messages still show in the app. ${esc(nickOf(other))} isn't told.</p>`);
});
$("sheetBody").addEventListener("click", async (e) => {
  const v = e.target.closest("[data-mute]")?.dataset.mute; if (v === undefined || !me) return;
  closeSheet();
  try { await setDoc(stateRef, { mute: { [me]: v === "off" ? deleteField() : +v ? Date.now() + +v : MUTE_FOREVER } }, { merge: true }); toast(v === "off" ? "Notifications are back on" : "Muted"); syncRunner(); }
  catch { toast("Couldn't save that. Check your connection"); }
});
function paintMute() { const t = state.mute?.[me] || 0; $("muteState").textContent = !muted() ? "Off" : t >= MUTE_FOREVER ? "Always" : `Until ${fullTime(new Date(t))}`; $("whoBtn").classList.toggle("is-muted", muted()); }
function notifyIncoming(m) { if (muted() && !m.call) return; const body = noteText(m); if (body !== null) osNotify(nickOf(m.from), body); }
// the open chat's notification goes away by itself
function chatSeen() {
  if (me && document.hasFocus()) window.desktop?.seen?.(cid || "main"); // Windows: this chat's own notifications only
  if (CR && me && onScreen()) CR.seen({ chat: cid || other }).catch(() => {});
}
addEventListener("focus", chatSeen);
window.desktop?.onOpenChat?.((chat) => { const id = chat === "main" ? null : chat; if (acct?.owner && !(me && cid === id) && (id === null || home?.info(id)) && canLeave()) openChat(id); });
function osNotify(title, body, chat = cid || "main") {
  if (isDesktop) { window.desktop.notify(title, body, chat); return; }
  if (native) {
    // In the Android app: when real push is set up the phone gets it from Firebase;
    // otherwise show it from here while the app is running in the background.
    if (pushOn()) return;
    if (appActive && document.visibilityState === "visible") return;
    LN?.schedule({ notifications: [{ id: ++lnId, title, body, channelId: "messages", smallIcon: "ic_stat_menuli", iconColor: "#4F7CFF", group: "menuli" }] }).catch(() => {});
    setTimeout(syncRunner, 500); // so the background check doesn't announce it again
    return;
  }
  if (document.visibilityState === "visible" && document.hasFocus()) return;
  if ("Notification" in window && Notification.permission === "granted") {
    try { new Notification(title, { body, icon: brand.icon, tag: "menuli" }); } catch {}
  }
}

$("logoutBtn").addEventListener("click", async () => {
  if (acct?.cid && !confirm(`Sign out of ${brand.name} on this device? You'll need a new sign-in link to get back in.`)) return;
  openSide(false);
  // a locked phone shouldn't keep getting this person's notifications
  if (call) hangUp(call.connectedAt ? "ended" : call.role === "callee" ? "declined" : "cancelled");
  if (rec) stopRec(false);
  // offline these writes never finish: don't let that keep the app from locking
  const off = !PN ? [] : acct?.owner ? home.states().map((ref) => [ref, "a"]) : me ? [[stateRef, me]] : [];
  if (off.length) await Promise.race([Promise.allSettled(off.map(([ref, k]) => setDoc(ref, { tokens: { [k]: deleteField() } }, { merge: true }))), new Promise((r) => setTimeout(r, 2500))]);
  fcm = null;
  brSend({ clear: true }); CR?.forget().catch(() => {});
  if (acct?.cid && e2eSalt) await idb("readwrite", (st) => st.delete("k:" + e2eSalt)).catch(() => {});
  await signOut(auth);
});

// ───────── shared calendar ─────────
// meta/state.cal[id] = { e, by, at }; e is the encrypted { title, date, time, yearly, note }
const calPlain = new Map(); // id → { e, ev }
let calView = null, calSel = null;
const pad2 = (n) => String(n).padStart(2, "0");
const dkey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const today0 = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
async function calSync() {
  const raw = state.cal || {}, ep = epoch;
  for (const id of calPlain.keys()) if (!raw[id]) calPlain.delete(id);
  if (e2eKey) await Promise.all(Object.entries(raw).map(async ([id, v]) => {
    if (typeof v?.e !== "string" || calPlain.get(id)?.e === v.e) return;
    try {
      const p = await unseal(e2eKey, v.e, "cal:" + id);
      if (ep !== epoch || !/^\d{4}-\d\d-\d\d$/.test(p.date)) return;
      calPlain.set(id, { e: v.e, ev: { id, title: String(p.title || "").slice(0, 80) || "Untitled", date: p.date, time: /^\d\d:\d\d$/.test(p.time || "") ? p.time : "", yearly: !!p.yearly, note: String(p.note || "").slice(0, 300), by: v.by } });
    } catch { /* not readable here */ }
  }));
  if (ep !== epoch) return;
  paintCal(); calReminders();
}
const calEvents = () => [...calPlain.values()].map((x) => x.ev);
// the next day it happens: yearly dates come back every year
function nextOn(ev) {
  const t = today0(), d = fromKey(ev.date);
  if (!ev.yearly) return d;
  const on = (y) => new Date(y, d.getMonth(), Math.min(d.getDate(), new Date(y, d.getMonth() + 1, 0).getDate())); // 29 February: the 28th in other years
  let n = on(t.getFullYear());
  if (n < t) n = on(t.getFullYear() + 1);
  return n;
}
const daysUntil = (d) => Math.round((d - today0()) / 864e5);
const inText = (n) => n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : n > 0 ? `in ${n} days` : `${-n} days ago`;
const yearsOf = (ev, on) => { const y = on.getFullYear() - fromKey(ev.date).getFullYear(); return ev.yearly && y > 0 ? `${y} year${y > 1 ? "s" : ""}` : ""; };
const onDay = (ev, k) => ev.yearly ? k >= ev.date && (ev.date.slice(5) === k.slice(5) || (ev.date.endsWith("-02-29") && k.endsWith("-02-28") && fromKey(k.slice(0, 4) + "-02-29").getMonth() === 2)) : ev.date === k;
const fmtDay = (d, y) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", ...(y && { year: "numeric" }) });
function openCal(day) {
  if (!me) return;
  if (!e2eKey) return showE2e();
  const t = today0(); calView ||= { y: t.getFullYear(), m: t.getMonth() };
  calSel = day || null;
  if (day) { const d = fromKey(day); calView = { y: d.getFullYear(), m: d.getMonth() }; }
  paintCal.at = paintCal.key = undefined; $("calScreen").classList.remove("hidden"); openSide(false); paintCal();
}
function calCard(ev, on) {
  const n = daysUntil(on), yrs = yearsOf(ev, on);
  return `<button type="button" class="cal-ev${n === 0 ? " today" : n < 0 ? " past" : ""}" data-ev="${esc(ev.id)}">
    <span class="cal-count"><b>${n === 0 ? ic("star", "fill") : Math.abs(n)}</b><small>${n === 0 ? "today" : n > 0 ? (n === 1 ? "day" : "days") : "ago"}</small></span>
    <span class="cal-body"><b>${esc(ev.title)}</b><small>${esc(fmtDay(on, on.getFullYear() !== today0().getFullYear()))}${ev.time ? " · " + esc(ev.time) : ""}${ev.yearly ? " · every year" : ""}${yrs ? " · " + yrs : ""}</small>${ev.note ? `<span class="cal-note">${esc(ev.note)}</span>` : ""}</span>
  </button>`;
}
function paintCal() {
  paintCalBar();
  if ($("calScreen").classList.contains("hidden") || !calView) return;
  const { y, m } = calView, first = new Date(y, m, 1), t = dkey(today0()), evs = calEvents();
  $("calMonth").textContent = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const lead = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  let g = ["M", "T", "W", "T", "F", "S", "S"].map((d) => `<span class="cal-dow">${d}</span>`).join("");
  for (let i = 0; i < lead; i++) g += "<span></span>";
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad2(m + 1)}-${pad2(d)}`, has = evs.filter((ev) => onDay(ev, k)).length;
    g += `<button type="button" class="cal-day${k === t ? " now" : ""}${k === calSel ? " sel" : ""}${has ? " has" : ""}" data-day="${k}">${d}${has ? `<i>${has > 1 ? has : ""}</i>` : ""}</button>`;
  }
  const grid = $("calGrid"), at = y * 12 + m, was = paintCal.at; paintCal.at = at; const ghost = was !== undefined && was !== at && !reduced() && grid.cloneNode(true);
  grid.innerHTML = g;
  if (ghost) { const d = at > was ? 1 : -1, w = grid.offsetWidth; ghost.removeAttribute("id"); ghost.className += " ghost"; Object.assign(ghost.style, { left: `${grid.offsetLeft}px`, top: `${grid.offsetTop}px`, width: `${w}px` }); grid.after(ghost); move(ghost, { x: -d * w * .5, opacity: 0 }, { from: { x: 0, opacity: 1 }, hold: true }).then(() => ghost.remove()); move(grid, { x: 0, opacity: 1 }, { from: { x: d * w * .6, opacity: 0 } }); roll($("calMonth"), $("calMonth").textContent); }
  let html = "";
  if (calSel) {
    const list = evs.filter((ev) => onDay(ev, calSel));
    html += `<div class="cal-sec"><b>${esc(fmtDay(fromKey(calSel), true))}</b><button type="button" class="link-btn" data-addon="${calSel}">${ic("plus")} Add on this day</button></div>`;
    html += list.length ? list.map((ev) => calCard(ev, fromKey(calSel))).join("") : `<p class="muted cal-empty">Nothing on this day yet.</p>`;
  } else {
    const up = evs.map((ev) => ({ ev, on: nextOn(ev) })).filter((x) => daysUntil(x.on) >= 0).sort((a, b) => a.on - b.on || (a.ev.time || "").localeCompare(b.ev.time || ""));
    const past = evs.filter((ev) => !ev.yearly && daysUntil(fromKey(ev.date)) < 0).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    html += `<div class="cal-sec"><b>Coming up</b></div>`;
    html += up.length ? up.map((x) => calCard(x.ev, x.on)).join("") : `<p class="muted cal-empty">No dates yet. Add birthdays, trips, your anniversary, or the next time you'll see each other, and you'll both get a countdown.</p>`;
    if (past.length) html += `<div class="cal-sec"><b>Before</b></div>` + past.map((ev) => calCard(ev, fromKey(ev.date))).join("");
  }
  const key = `${calSel}|${evs.map((e) => e.id).join()}`; $("calList").classList.toggle("still", paintCal.key === key); paintCal.key = key; $("calList").innerHTML = html;
  if (paintCal.added) { const n = $("calList").querySelector(`[data-ev="${CSS.escape(paintCal.added)}"]`); paintCal.added = ""; if (n) { pop(n, .8, "joy"); cheer(n.querySelector(".cal-count")); haptic("yes"); } }
}
// a small bar over the chat for dates in the next week
function paintCalBar() {
  const bar = $("calBar");
  const soon = calEvents().map((ev) => ({ ev, on: nextOn(ev) })).map((x) => ({ ...x, n: daysUntil(x.on) }))
    .filter((x) => x.n >= 0 && x.n <= 7 && !localStorage.getItem(`menuli.calx.${x.ev.id}@${dkey(x.on)}`)).sort((a, b) => a.n - b.n)[0];
  if (!soon || !me) { bar.classList.add("hidden"); return; }
  bar.dataset.ev = soon.ev.id; bar.dataset.on = dkey(soon.on);
  $("calBarTitle").textContent = soon.ev.title;
  $("calBarText").textContent = `${inText(soon.n)}${soon.n > 1 ? " · " + fmtDay(soon.on) : ""}${soon.ev.time ? " · " + soon.ev.time : ""}`;
  bar.classList.toggle("today", soon.n === 0);
  bar.classList.remove("hidden");
}
$("calBar").addEventListener("click", (e) => {
  const bar = $("calBar");
  if (e.target.closest("#calBarX")) { localStorage.setItem(`menuli.calx.${bar.dataset.ev}@${bar.dataset.on}`, "1"); paintCalBar(); return; }
  openCal(bar.dataset.on);
});
$("calBtn").addEventListener("click", () => openCal());
$("calClose").addEventListener("click", () => { $("calScreen").classList.add("hidden"); calSel = null; });
$("calPrev").addEventListener("click", () => { calView.m--; if (calView.m < 0) { calView.m = 11; calView.y--; } calSel = null; paintCal(); });
$("calNext").addEventListener("click", () => { calView.m++; if (calView.m > 11) { calView.m = 0; calView.y++; } calSel = null; paintCal(); });
$("calAdd").addEventListener("click", () => calForm(null, calSel || dkey(today0())));
$("calGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (!b) return; calSel = calSel === b.dataset.day ? null : b.dataset.day; paintCal(); });
$("calList").addEventListener("click", (e) => {
  const a = e.target.closest("[data-addon]"); if (a) return calForm(null, a.dataset.addon);
  const b = e.target.closest("[data-ev]"); if (b) calForm(calPlain.get(b.dataset.ev)?.ev);
});
function calForm(ev, day) {
  openSheet(ev ? "Edit date" : "New date", `<form class="cal-form" id="calForm" data-id="${ev ? esc(ev.id) : ""}">
    <input id="calTitle" maxlength="80" placeholder="What's happening? (Trip to Ella, Your birthday…)" value="${esc(ev?.title || "")}" required />
    <div class="cal-row"><label>Day<input type="date" id="calDate" value="${esc(ev?.date || day)}" required /></label><label>Time<input type="time" id="calTime" value="${esc(ev?.time || "")}" /></label></div>
    <label class="cal-check"><input type="checkbox" id="calYearly" ${ev?.yearly ? "checked" : ""} /> Every year (birthdays, anniversaries)</label>
    <textarea id="calNote" maxlength="300" rows="2" placeholder="Note (optional)">${esc(ev?.note || "")}</textarea>
    <button class="btn primary full">${ev ? "Save" : "Add to our calendar"}</button>
    ${ev ? `<button type="button" class="btn ghost full danger" id="calDel">Delete</button>` : ""}
  </form>`);
  if (!ev) setTimeout(() => $("calTitle")?.focus(), 60);
}
$("sheetBody").addEventListener("submit", async (e) => {
  if (e.target.id !== "calForm") return;
  e.preventDefault();
  if (!e2eKey) return showE2e();
  const id = e.target.dataset.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), isNew = !e.target.dataset.id;
  const ev = { title: $("calTitle").value.trim().slice(0, 80), date: $("calDate").value, time: $("calTime").value || "", yearly: $("calYearly").checked, note: $("calNote").value.trim().slice(0, 300) };
  if (!ev.title || !/^\d{4}-\d\d-\d\d$/.test(ev.date)) return toast("Add a name and a day");
  const enc = await seal(e2eKey, ev, "cal:" + id), v = { e: enc, by: me, at: Date.now() };
  calPlain.set(id, { e: enc, ev: { id, ...ev, by: me } }); state.cal = { ...(state.cal || {}), [id]: v };
  closeSheet(); if (isNew) paintCal.added = id;
  if (isNew) { calSel = ev.date; const d = fromKey(ev.date); calView = { y: d.getFullYear(), m: d.getMonth() }; }
  paintCal();
  await setDoc(stateRef, { cal: { [id]: v } }, { merge: true }).catch(() => toast("Couldn't save it"));
  if (isNew) addPing({ cal: { event: "add", day: ev.date } }).then(here(markToday)).catch(() => {});
  toast(isNew ? "Added. You'll both see the countdown" : "Saved");
});
$("sheetBody").addEventListener("click", async (e) => {
  const b = e.target.closest("#calDel"); if (!b) return;
  if (!b.classList.contains("confirm")) { b.classList.add("confirm"); b.textContent = "Tap again to delete for both of you"; return; }
  const id = $("calForm").dataset.id; closeSheet();
  calPlain.delete(id); if (state.cal) delete state.cal[id]; paintCal();
  await setDoc(stateRef, { cal: { [id]: deleteField() } }, { merge: true }).catch(() => toast("Couldn't delete it"));
});
// Android: a reminder on the morning of each date in the next six weeks
async function calReminders() {
  if (!LN || !e2eKey) return;
  const old = JSON.parse(localStorage.getItem(lk("menuli.calN")) || "[]");
  if (old.length) await LN.cancel({ notifications: old.map((id) => ({ id })) }).catch(() => {});
  const list = [], now = Date.now();
  for (const ev of calEvents()) {
    const on = nextOn(ev), n = daysUntil(on); if (n < 0 || n > 42) continue;
    const at = new Date(on); at.setHours(9, 0, 0, 0);
    if (ev.time) { const [h, mi] = ev.time.split(":").map(Number); const t2 = new Date(on); t2.setHours(h, mi, 0, 0); t2.setHours(t2.getHours() - 1); if (t2 < at) at.setTime(t2); }
    if (at.getTime() <= now) continue;
    let h = 0; for (const c of ev.id + dkey(on)) h = (h * 31 + c.charCodeAt(0)) | 0;
    list.push({ id: 800000 + (Math.abs(h) % 99999), title: `Today: ${ev.title}`, body: ev.time ? `At ${ev.time}${ev.note ? " · " + ev.note : ""}` : ev.note || "From your calendar", schedule: { at }, channelId: "messages", smallIcon: "ic_stat_menuli", iconColor: "#4F7CFF" });
  }
  localStorage.setItem(lk("menuli.calN"), JSON.stringify(list.map((x) => x.id)));
  if (list.length) LN.schedule({ notifications: list }).catch(() => {});
}

// ───────── daily question ─────────
const QUESTIONS = [
  "What made you smile today?", "What's a song you've had on repeat lately?", "If you could teleport anywhere right now, where?",
  "What's one thing you're looking forward to this week?", "What's your comfort food lately?", "Describe your perfect lazy day.",
  "What's a funny memory of ours you still think about?", "What's something small that made your day better?",
  "If today were a colour, what colour would it be?", "What's a skill you want to learn this year?",
  "What's the last thing that made you laugh out loud?", "Which movie should we watch next?",
  "What's one thing you'd tell your younger self?", "What would your dream room look like?",
  "What's your current favourite word or phrase?", "What's the best thing you ate this week?",
  "If you could have any superpower for a day?", "What's something you're proud of this month?",
  "Sunrise or sunset, and why?", "What's a place we should go to someday?", "What's your hidden talent?",
  "What's the best gift you've ever received?", "Pick a snack for our next hangout.", "What's a dream you had recently?",
  "What's an unpopular opinion you have?", "Rate your day out of 10, and why?",
  "What's a habit you want to start?", "Which emoji describes your mood right now?", "What app do you use way too much?",
  "If our friendship had a theme song, what would it be?", "What's the weirdest thing you believed as a kid?",
  "Who would play us in a movie?", "What's something you're grateful for today?", "What season feels most like you?",
  "What's one thing on your bucket list?", "What should we cook together?", "What's a book or show you'd recommend to me?",
  "Mountains or beach?", "What's the best thing that happened this week?", "What's a trend you just don't get?",
];
const qIndex = () => { const d = new Date(); return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 - 1) % QUESTIONS.length; }; // by the date itself, so two time zones get the same one
let qUnsub;
function loadQuestion() {
  const k = dayKey();
  $("qText").textContent = QUESTIONS[qIndex()];
  if ($("questionCard").classList.contains("hidden")) $("questionCard").classList.add("mini");
  qUnsub?.();
  let qSeq = 0; const ep = epoch;
  qUnsub = onSnapshot(at("questions", k), async (snap) => {
    const ans = snap.data() || {}, seq = ++qSeq;
    // answers are encrypted like messages ({ enc }); older ones are plain text
    const read = async (who) => {
      const v = ans[who]; if (!v) return "";
      if (typeof v === "string") return v;
      if (!e2eKey || typeof v.enc !== "string") return "(unlock to read)";
      try { return String(await unseal(e2eKey, v.enc, `q:${k}:${who}`)); } catch { return "(can't read this)"; }
    };
    const [mine, theirs] = await Promise.all([read(me), read(other)]);
    if (seq !== qSeq || ep !== epoch) return;
    $("qAnswers").innerHTML =
      (mine ? `<div><b>You:</b> ${esc(mine)}</div>` : "") +
      (theirs ? (mine ? `<div><b>${esc(nickOf(other))}:</b> ${esc(theirs)}</div>` : `<div class="locked">${esc(nickOf(other))} answered — answer to see theirs</div>`)
              : `<div class="locked">Waiting for ${esc(nickOf(other))}…</div>`);
    $("qForm").classList.toggle("hidden", !!mine);
    const dismissed = localStorage.getItem(lk("menuli.qhide")) === k;
    $("qLabel").textContent = theirs && !mine ? `${nickOf(other)} answered today's question` : "Daily question";
    if (!mine && !dismissed) $("questionCard").classList.remove("hidden");
  });
}
$("qForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = $("qInput").value.trim(); if (!v) return;
  if (!e2eKey) return showE2e();
  const k = dayKey();
  await setDoc(at("questions", k), { [me]: { enc: await seal(e2eKey, v, `q:${k}:${me}`) }, q: QUESTIONS[qIndex()] }, { merge: true }).catch(() => toast("Couldn't save your answer"));
  $("qInput").value = "";
  const c = $("questionCard"); c.classList.remove("answered"); void c.offsetWidth; c.classList.add("answered");
});
$("qClose").addEventListener("click", () => {
  const c = $("questionCard"); c.classList.add("hidden"); localStorage.setItem(lk("menuli.qhide"), dayKey());
});
$("showQuestion").addEventListener("click", () => { $("questionCard").classList.remove("hidden", "mini"); });
// one quiet line until you tap it
$("questionCard").addEventListener("click", (e) => { const c = $("questionCard"); if (e.target.closest("#qClose, #qForm")) return; if (c.classList.toggle("mini")) return; if (!matchMedia("(pointer: coarse)").matches) $("qInput").focus(); });

// day rolled over while open
let curDay = dayKey();
setInterval(() => { if (me && dayKey() !== curDay) { curDay = dayKey(); renderStreak(); loadQuestion(); paintCal(); calReminders(); } }, 60_000);

// Work that has to finish in the chat it started in; switching chats waits for it.
const job = (fn, max) => async (...a) => {
  jobs++; let open = true; const done = () => { if (open) { open = false; jobs--; } };
  const t = max && setTimeout(done, max); // offline, a small write can hang for ages: don't trap anyone in the chat
  try { return await fn(...a); } finally { clearTimeout(t); done(); }
};
sendFile = job(sendFile); uploadAndSend = job(uploadAndSend); sendShots = job(sendShots); sendViewOnce = job(sendViewOnce); sendVoice = job(sendVoice);
startWatch = job(startWatch, 6000); queueAdd = job(queueAdd, 6000); writeWatch = job(writeWatch, 6000); writePlay = job(writePlay, 6000); startPlay = job(startPlay, 6000); pgMove = job(pgMove, 6000); saveEdit = job(saveEdit, 6000);

// ───────── motion: what follows a finger, and where things grow from (motion.js, motion.css) ─────────
growers(["attachMenu", "msgMenu", "reactPop", "promo", "gameScreen", "hubScreen", "playScreen", "calScreen", "ytScreen", "camScreen", "shotsScreen", "callScreen"]);
for (const id of ["disappearSeg", "mediaTabs", "hubTabs", "ytChips"]) glide($(id));
if (!desk) {
  const inField = (e) => (e.target.closest("input, textarea, .seg, .info-strip, .mtabs") ? false : undefined);
  pushAway($("sidebar"), { axis: "x", dir: -1, close: () => openSide(false), start: inField, dim: (k) => { $("scrim").style.opacity = k ?? ""; } });
  pushAway($("infoScreen"), { axis: "x", close: () => info.close(), start: (e) => (e.target.closest("#mediaScreen") ? false : inField(e)) });
  pushAway($("mediaScreen"), { axis: "x", close: () => info.back(), start: inField });
  pushAway($("sheet"), { axis: "y", close: closeSheet, dim: (k) => { $("sheetWrap").style.background = k === null ? "" : `rgba(0, 0, 0, ${(.45 * k).toFixed(3)})`; },
    start: (e) => (e.target.closest("input, textarea") || (e.target.closest(".sheet-body") && $("sheetBody").scrollTop > 0) ? false : undefined) });
  // the keyboard: the page jumps to its new size at once, so the message box and the chat glide there instead
  let tall = innerHeight; addEventListener("resize", () => {
    const d = tall - innerHeight; tall = innerHeight; if (!coarse.matches || Math.abs(d) < 120 || Math.abs(d) > innerHeight * 1.5 || !me || document.documentElement.classList.contains("ytnow")) return;
    for (const el of [$("composer"), $("replyBar"), $("messages")]) if (el.offsetHeight) move(el, { y: 0 }, { preset: "screen", from: { y: d } });
  });
}
