// The profile card (tap the name at the top of a chat) and "Photos, files and links".
// Everything that belongs to one chat lives here; the side menu only has your own settings.
export const LINK = /https?:\/\/[^\s<>"]+/g;
// a link without the punctuation that follows it in the sentence; a bracket stays if it was opened inside the link
export function clean(u) {
  for (;;) { const n = /[,.!?;:'\]…]$/.test(u) || (u.endsWith(")") && u.split(")").length > u.split("(").length) ? u.slice(0, -1) : u; if (n === u) return u; u = n; }
}
const month = (d) => d.toLocaleDateString([], { month: "long", year: "numeric" });

import { flip, move, roll, travel } from "./motion.js";
export function infoUi(x) {
  const { $, ic, esc } = x;
  const card = $("infoScreen"), media = $("mediaScreen"), body = $("mediaBody");
  let tab = "photos", old = new Map(), cursor = null, more = true, loading = false, drawn = "", seq = 0;
  const thumbs = new Map(), waiting = []; let busy = 0;
  const time = (m) => m.createdAt?.toMillis?.() || Date.now();
  const isOpen = () => !card.classList.contains("hidden"), mediaOpen = () => !media.classList.contains("hidden");

  // everything known: what the chat has loaded, plus older pages fetched from here
  function all() {
    const now = x.messages(), ids = new Set(now.map((m) => m.id)), first = now.length ? time(now[0]) : Infinity;
    return [...x.visible([...old.values()]).filter((m) => !ids.has(m.id) && time(m) <= first), ...now].sort((a, b) => time(a) - time(b));
  }
  const isPhoto = (m) => !m.viewOnce && !m.locked && (m.media?.kind === "image" || m.media?.kind === "video") && x.safeMedia(m.media.url);
  const photos = () => all().filter(isPhoto);
  const files = () => all().filter((m) => m.media?.kind === "file" && m.media.name);
  const links = () => all().flatMap((m) => (m.locked ? [] : [...new Set((String(m.text || "").match(LINK) || []).map(clean))].map((url) => ({ m, url }))));
  const mayHaveMore = () => more && x.full();

  // ── small pictures: decrypted here, shrunk, three at a time (kind to slow phones) ──
  function thumb(m) {
    if (thumbs.has(m.id)) return thumbs.get(m.id);
    const run = seq;
    let started = false;
    const p = new Promise((res, rej) => waiting.push({ res, rej })).then(async () => {
      started = true;
      if (run !== seq) throw new Error("closed");
      const had = x.photoUrl(m), url = had || URL.createObjectURL(await x.photoBlob(m));
      try {
        const img = new Image(); img.src = url; await img.decode();
        const s = 260, k = Math.min(img.naturalWidth, img.naturalHeight), c = Object.assign(document.createElement("canvas"), { width: s, height: s });
        c.getContext("2d").drawImage(img, (img.naturalWidth - k) / 2, (img.naturalHeight - k) / 2, k, k, 0, 0, s, s);
        const small = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
        if (run !== seq) throw new Error("closed");
        return URL.createObjectURL(small);
      } finally { if (!had) URL.revokeObjectURL(url); }
    });
    p.catch(() => { if (thumbs.get(m.id) === p) thumbs.delete(m.id); }).finally(() => { if (started) busy--; next(); });
    thumbs.set(m.id, p); next(); return p;
  }
  function next() { while (busy < 3 && waiting.length) { busy++; waiting.shift().res(); } }
  const eye = new IntersectionObserver((en) => en.forEach((e) => {
    if (!e.isIntersecting) return; eye.unobserve(e.target);
    const m = all().find((k) => k.id === e.target.dataset.photo); if (!m) return;
    thumb(m).then((u) => { e.target.style.backgroundImage = `url("${u}")`; e.target.classList.add("ready"); }).catch(() => e.target.classList.add("bad"));
  }), { rootMargin: "200px" });
  const tile = (m) => {
    const flat = !m.media.sealed && m.media.thumb && x.safeMedia(m.media.thumb) ? m.media.thumb : !m.media.sealed && m.media.kind === "image" ? m.media.url : "";
    const prev = typeof m.media.prev === "string" && /^data:image\/[\w+.-]+;base64,[\w+/=]+$/.test(m.media.prev) ? m.media.prev : "";
    const bg = flat || prev;
    return `<button type="button" class="tile" data-photo="${esc(m.id)}"${flat ? "" : " data-lazy"} aria-label="${m.media.kind === "video" ? "Video" : "Photo"} from ${esc(x.who(m))}"${bg ? ` style="background-image:url(&quot;${esc(bg)}&quot;)"` : ""}>${m.media.kind === "video" ? ic("play") : ""}</button>`;
  };
  const watch = (el) => el.querySelectorAll("[data-lazy]").forEach((t) => { if (!t.classList.contains("ready")) eye.observe(t); });

  // ── the card ──
  function paint() {
    if (!isOpen() || !x.me()) return;
    const h = x.head();
    const a = $("infoAvatar"); if (a.dataset.av !== h.who) { a.className = `avatar p-${h.who}`; a.dataset.av = h.who; delete a.dataset.src; x.paintAvatars(); }
    $("infoName").textContent = h.name; $("infoReal").textContent = h.name !== h.real ? h.real : ""; $("infoSub").textContent = h.sub;
    $("accessBtn").classList.toggle("hidden", !h.manage);
    const ph = photos().reverse(), n = ph.length + files().length + links().length, strip = ph.slice(0, 6).map((m) => m.id).join();
    $("infoCount").textContent = n ? n + (mayHaveMore() ? "+" : "") : "None yet";
    const s = $("infoStrip"); s.classList.toggle("hidden", !ph.length);
    if (s.dataset.h !== strip) { s.dataset.h = strip; s.innerHTML = ph.slice(0, 6).map(tile).join(""); watch(s); }
    if (mediaOpen()) draw();
  }
  function open() {
    if (!x.me()) return;
    if (isOpen()) return close();
    const face = $("otherAvatar").getBoundingClientRect();
    x.openSide(false); card.classList.remove("hidden"); document.documentElement.classList.add("info-open"); card.querySelector(".info-body").scrollTop = 0;
    x.opened(); paint(); travel("face", face, $("infoAvatar"));
  }
  function close() { if (!isOpen()) return; const a = $("infoAvatar").getBoundingClientRect(); if (a.bottom > 40 && !mediaOpen()) travel("face", a, $("otherAvatar")); closeMedia(); card.classList.add("hidden"); document.documentElement.classList.remove("info-open"); }
  // next to the chat (wide Windows window) it can stay; on top of the chat it has to make room
  const leave = () => { if (!x.beside()) close(); };

  // ── photos, files and links ──
  function openMedia(t = "photos") { tab = t; drawn = ""; media.classList.remove("hidden"); body.classList.remove("still"); draw(); body.scrollTop = 0; }
  let emptyT = 0; // its content stays until it has left the screen
  function closeMedia(now) { const was = mediaOpen(); media.classList.add("hidden"); drawn = ""; clearTimeout(emptyT); const clear = () => { if (!mediaOpen()) body.replaceChildren(); }; now === true || !was ? clear() : (emptyT = setTimeout(clear, 560)); }
  let drawnTab = "";
  function draw() {
    for (const b of $("mediaTabs").children) { b.classList.toggle("on", b.dataset.tab === tab); b.setAttribute("aria-selected", b.dataset.tab === tab); }
    const list = (tab === "photos" ? photos() : tab === "files" ? files() : links()).reverse();
    const sig = [tab, more, loading, x.full(), ...list.map((i) => i.id || i.m.id + i.url)].join();
    if (sig === drawn) return; drawn = sig;
    let html = "", cur = "";
    for (const i of list) {
      const m = i.m || i, mo = month(new Date(time(m)));
      if (mo !== cur) { html += `${cur ? "</div>" : ""}<h3>${esc(mo)}</h3><div class="${tab === "photos" ? "tiles" : "rows"}">`; cur = mo; }
      const by = `${esc(x.who(m))} · ${new Date(time(m)).toLocaleDateString([], { month: "short", day: "numeric" })}`;
      if (tab === "photos") html += tile(m);
      else if (tab === "files") html += `<button type="button" class="mrow" data-doc="${esc(m.id)}"><span class="mico">${esc((String(m.media.name).match(/\.([a-z0-9]{1,4})$/i)?.[1] || "file").toUpperCase())}</span><span><b>${esc(m.media.name)}</b><small>${x.size(m.media.size)} · ${by}</small></span>${ic("download")}</button>`;
      else { let host = i.url; try { host = new URL(i.url).hostname.replace(/^www\./, ""); } catch {} html += `<a class="mrow" href="${esc(i.url)}" target="_blank" rel="noopener"><span class="mico">${ic("link")}</span><span><b>${esc(host)}</b><small class="murl">${esc(i.url.replace(/^https?:\/\/(www\.)?/, ""))}</small><small>${by}</small></span></a>`; }
    }
    if (cur) html += "</div>";
    if (!list.length) html = `<div class="mnone">${ic(tab === "photos" ? "image" : tab === "files" ? "file" : "link")}<p>${mayHaveMore() ? `No ${tab} in the newest messages` : `No ${tab} yet`}</p></div>`;
    if (mayHaveMore()) html += `<button type="button" class="btn full" id="mediaMore"${loading ? " disabled" : ""}>${loading ? "Looking…" : "Look further back"}</button>`;
    const from = drawnTab; drawnTab = tab; body.classList.toggle("still", from === tab && !!body.children.length); // only a new tab arrives with a flourish
    eye.disconnect(); body.innerHTML = html; watch(body); watch($("infoStrip"));
    if (tab === "photos") for (const t of body.querySelectorAll("[data-lazy]")) { const p = thumbs.get(t.dataset.photo); p?.then((u) => { t.style.backgroundImage = `url("${u}")`; t.classList.add("ready"); }).catch(() => {}); }
  }
  async function older() {
    if (loading) return; loading = true; draw(); const run = seq;
    try {
      const page = await x.older(cursor);
      if (run !== seq) return;
      cursor = page.cursor; more = page.more; for (const m of page.list) old.set(m.id, m);
    } catch (e) { console.warn(e); if (run === seq) x.toast("Couldn't load older messages"); }
    finally { if (run === seq) { loading = false; if (mediaOpen()) draw(); paint(); } }
  }

  $("whoBtn").addEventListener("click", open);
  $("whoBtn").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
  $("infoClose").addEventListener("click", close); $("mediaBack").addEventListener("click", closeMedia);
  $("infoMedia").addEventListener("click", () => openMedia());
  $("infoCall").addEventListener("click", () => { leave(); $("callBtn").click(); }); $("infoVideo").addEventListener("click", () => { leave(); $("videoBtn").click(); });
  $("infoAvatar").addEventListener("click", () => x.bigAvatar($("infoAvatar")));
  // these open something on the chat itself (this listener runs before the button's own)
  for (const id of ["searchBtn", "showQuestion"]) $(id).addEventListener("click", leave, true);
  $("mediaTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; draw(); body.scrollTop = 0; } });
  card.addEventListener("click", (e) => {
    const t = e.target.closest("[data-photo]"), d = e.target.closest("[data-doc]");
    if (t) { const m = photos().find((k) => k.id === t.dataset.photo); if (m) x.view(m, t); }
    if (d) { const m = files().find((k) => k.id === d.dataset.doc); if (m) x.openFile(m); }
    if (e.target.closest("#mediaMore")) older();
  });
  return {
    paint, open, close, leave, photos, isOpen,
    back() { if (mediaOpen()) { closeMedia(); return true; } if (isOpen()) { close(); return true; } return false; },
    // locking or switching chats: nothing decrypted stays behind
    forget(lock) { // just leaving the chat: the small pictures stay, so the card is there at once next time
      seq++; close(); closeMedia(true); eye.disconnect(); waiting.splice(0).forEach((w) => w.rej(new Error("closed")));
      if (lock !== false || thumbs.size > 80) { for (const p of thumbs.values()) p.then((u) => URL.revokeObjectURL(u)).catch(() => {}); thumbs.clear(); };
      old = new Map(); cursor = null; more = true; loading = false; const s = $("infoStrip"); s.replaceChildren(); delete s.dataset.h; for (const id of ["infoName", "infoReal", "infoSub", "infoCount", "infoStreak"]) $(id).textContent = "";
    },
  };
}
