// The Windows app's own layout: an icon bar, the chat list and the chat side by side
// (styles in desktop.css). On phones and the website window.desktop is missing and
// none of this runs.
export const isWin = !!window.desktop;
if (isWin) {
  document.documentElement.classList.add("win");
  for (const href of ["desktop.css", "desktop-motion.css", "desktop-polish.css"]) document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href }));
}

const TICK = '<svg class="tick" viewBox="0 0 18 12" aria-hidden="true"><path class="t1" d="M1 6.6 4.6 10 11.6 2"/><path class="t2" d="M7.2 8.9 8.4 10l7-8"/></svg>';

export function desktopUi(x) {
  if (!isWin) return null;
  const { $, ic, esc } = x;
  const tap = (sel) => document.querySelector(sel).click();

  const rail = document.createElement("nav");
  rail.className = "rail hidden"; rail.setAttribute("aria-label", "Menuli");
  const btn = (id, icon, name) => `<button type="button" data-r="${id}" data-tip="${name}" aria-label="${name}">${ic(icon)}</button>`;
  rail.innerHTML = `<img class="rail-logo" src="assets/menuli.png" alt="" width="30" height="30">` + btn("chats", "message", "Chats") + btn("watch", "tv", "Watch together") + btn("games", "gamepad", "Games") + btn("cal", "calendar", "Our calendar")
    + `<span class="rail-gap"></span>` + btn("side", "settings", "Settings");
  document.body.append(rail);
  // games, calendar and YouTube open next to the icon bar; which one is showing
  const SECT = { games: ["hubScreen", "playScreen", "gameScreen"], cal: ["calScreen"], watch: ["ytScreen"] };
  const section = () => Object.keys(SECT).find((k) => SECT[k].some((id) => !$(id).classList.contains("hidden"))) || "";
  const act = {
    chats: () => x.openSide(false), side: () => { const on = $("sidebar").classList.contains("open") && !section(); x.openSide(!on); },
    watch: () => tap('#attachMenu [data-act="watch"]'), games: () => tap('#attachMenu [data-act="games"]'),
    cal: () => $("calBtn").click(),
  };
  rail.addEventListener("click", (e) => {
    const b = e.target.closest("[data-r]"); if (!b) return;
    const to = b.dataset.r, now = section();
    if (!["chats", "side"].includes(to) && !x.me()) return x.toast("Open a chat first");
    if (to === now) return; // already there
    const order = [...rail.querySelectorAll("[data-r]")].map((n) => n.dataset.r);
    document.documentElement.style.setProperty("--dir", order.indexOf(to) >= order.indexOf(now || "chats") ? 1 : -1); // slides in from the side its icon is on
    if (now) x.closeSections();
    act[to]();
  });

  // shown while no chat is open (only the owner sees this)
  const none = document.createElement("section");
  none.className = "no-chat"; none.innerHTML = `<img src="assets/menuli.png" alt="" width="84" height="84"><h2>Menuli for Windows</h2><p>Pick a chat on the left to start.</p><small>${ic("lock")} Messages are end-to-end encrypted</small>`;
  document.body.append(none);

  // the box above the list: finds a chat (owner) or a message (a friend has one chat)
  const find = document.createElement("label");
  find.className = "find"; find.innerHTML = `${ic("search")}<input type="search" id="findInput" autocomplete="off" spellcheck="false">`;
  $("homeBars").before(find);
  const input = find.querySelector("input");
  const filter = () => {
    const q = input.value.trim().toLowerCase();
    if (x.owner()) for (const r of $("homeList").children) r.classList.toggle("hidden", !!q && !r.textContent.toLowerCase().includes(q));
  };
  input.addEventListener("input", filter);
  input.addEventListener("focus", () => { if (!x.owner()) { input.blur(); if (x.me()) $("searchBtn").click(); } });
  $("addFriend").title = "Add a friend";

  // Windows' own emoji panel, next to the paperclip
  if (window.desktop.emoji) {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "icon-btn emoji-btn", title: "Emoji", innerHTML: ic("smile") });
    b.setAttribute("aria-label", "Emoji");
    b.addEventListener("click", () => { $("textInput").focus(); window.desktop.emoji(); });
    $("attachBtn").after(b);
  }

  // the messages run underneath the header, the bars and the message box: measure how much they cover
  const box = $("messages"), chat = $("chat"), parts = [...chat.children].flatMap((n) => (n.id === "chatBars" ? [...n.children] : [n])).filter((n) => n !== box && n.id !== "toBottom");
  const measure = () => {
    let top = 0, bot = 0;
    for (const n of parts) {
      if (!n.offsetHeight) continue; const c = getComputedStyle(n); if (c.position === "fixed" || c.position === "absolute") continue;
      const h = n.offsetHeight + parseFloat(c.marginTop) + parseFloat(c.marginBottom);
      if (n.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING) top += h; else bot += h;
    }
    chat.style.setProperty("--top", `${top}px`); chat.style.setProperty("--bot", `${bot}px`);
  };
  // the header has no edge: what slides under it gets blurrier step by step (desktop-polish.css)
  const soft = document.createElement("div"); soft.className = "soft-top"; soft.setAttribute("aria-hidden", "true"); soft.innerHTML = "<i></i>".repeat(5); chat.prepend(soft);
  const ro = new ResizeObserver(measure); parts.forEach((n) => ro.observe(n, { box: "border-box" }));
  // where the marker in the icon bar belongs
  const mark = () => {
    const at = section() || ($("sidebar").classList.contains("open") ? "side" : "chats"), b = rail.querySelector(`[data-r="${at}"]`);
    if (rail.dataset.at !== at) { rail.dataset.at = at; for (const n of rail.querySelectorAll("[data-r]")) n.toggleAttribute("aria-current", n === b); }
    if (b.offsetHeight) rail.style.setProperty("--mark", `${b.offsetTop}px`);
  };
  const seen = new MutationObserver(mark); for (const id of ["sidebar", ...Object.values(SECT).flat()]) seen.observe($(id), { attributeFilter: ["class"] });
  new ResizeObserver(mark).observe(rail);

  // no title bar: this strip at the top moves the window (buttons on it stay buttons, see desktop-polish.css)
  const strip = document.createElement("div"); strip.className = "win-drag"; document.body.prepend(strip);
  // Windows' own buttons sit on whatever is up there: light signs on dark screens
  const DARK = ["lightbox", "callScreen", "camScreen", "shotsScreen"], root = document.documentElement; let was = null;
  const signs = () => { const light = root.classList.contains("dark") || root.classList.contains("ytnow") || !!document.querySelector(".ny") || DARK.some((id) => !$(id).classList.contains("hidden")); if (light !== was) { was = light; window.desktop.controls?.(light); } };
  const look = new MutationObserver(signs); look.observe(root, { attributeFilter: ["class"] }); look.observe(document.body, { childList: true }); for (const id of DARK) look.observe($(id), { attributeFilter: ["class"] });
  signs();
  // the glow rests while you're doing something else
  const rest = () => root.classList.toggle("resting", document.visibilityState !== "visible" || !document.hasFocus());
  addEventListener("blur", rest); addEventListener("focus", rest); document.addEventListener("visibilitychange", rest); rest();
  // a call takes on the colours of their photo
  const pic = $("callAvatar"), tint = () => { const u = pic.style.backgroundImage; $("callScreen").classList.toggle("has-pic", !!u); $("callScreen").style.setProperty("--pic", u || "none"); };
  new MutationObserver(tint).observe(pic, { attributeFilter: ["style", "data-src"] });

  let card = null;
  $("textInput").addEventListener("focus", () => x.openSide(false)); // on a small window settings cover the chat
  return {
    filter,
    // which screen is showing: the list stays next to an open chat
    show(id) {
      rail.classList.toggle("hidden", id === "entry");
      $("home").classList.toggle("hidden", id === "entry");
      if (id !== "chat") x.openSide(false);
      if (id === "home") { const a = rail.querySelector(".avatar"); if (!a.dataset.av) { a.className = "avatar p-a"; a.dataset.av = "a"; x.paintAvatars(); } }
      input.placeholder = x.owner() ? "Search chats" : "Search messages";
      if (id === "entry") { input.value = ""; if (!x.owner()) { $("homeList").replaceChildren(); delete $("homeList").dataset.h; } }
    },
    // a friend has no chat list from the database: one row, made from the open chat
    row({ who, name, line, when, online, typing }) {
      const list = $("homeList"), html = `<span class="chat-mid"><b>${esc(name)}</b><span class="${typing ? "is-typing" : ""}">${typing ? "typing…" : esc(line)}</span></span><span class="chat-end"><small>${esc(when)}</small></span>`;
      if (!list.querySelector(".only")) { list.innerHTML = `<div class="chat-row on"><button type="button" class="chat-open only"><span class="avatar"></span><span class="only-text"></span></button></div>`; list.querySelector(".only").addEventListener("click", () => $("textInput").focus()); }
      const a = list.querySelector(".avatar"), t = list.querySelector(".only-text");
      if (a.dataset.av !== who) { a.className = `avatar p-${who}`; a.dataset.av = who; delete a.dataset.src; x.paintAvatars(); }
      a.classList.toggle("online", online);
      if (t.dataset.h !== html) { t.dataset.h = html; t.innerHTML = html; }
    },
    // time and ticks under the last message of a group, with the sender's photo next to it;
    // the others show their time when the mouse rests on them
    stamp(el, m, mine, last, inner, time) {
      el.dataset.time = time; // shown next to the buttons when you point at the message
      if (!last) return;
      if (!mine) el.insertAdjacentHTML("beforeend", `<span class="avatar msg-av p-${m.from}" data-av="${m.from}"></span>`);
      if (/<svg|Edited/.test(inner) || m.pending) el.classList.add("keep"); // starred, edited, still sending: always visible
      el.insertAdjacentHTML("beforeend", `<div class="tm">${inner}${!mine ? "" : m.pending ? ic("timer") : TICK}</div>`);
    },
    // the card above the first message
    top(who, name) {
      if (!card) { card = document.createElement("div"); card.className = "chat-top"; card.innerHTML = `<span class="avatar"></span><b></b><small>${ic("lock")} End-to-end encrypted</small>`; }
      const a = card.firstChild; if (a.dataset.av !== who) { a.className = `avatar p-${who}`; a.dataset.av = who; delete a.dataset.src; }
      const n = card.querySelector("b"); if (n.textContent !== name) n.textContent = name;
      return card;
    },
    // the colour of the friend whose chat is open
    who(c) { for (const [k, v] of [["--pb", c?.grad], ["--cb", c?.tint]]) if (v) root.style.setProperty(k, v); else root.style.removeProperty(k); },
    ticks(nodes, seen) {
      const real = nodes.filter(([m, el]) => el && m.type !== "ping"), ms = (m) => m.createdAt?.toMillis?.() || Date.now();
      real.forEach(([m, el], i) => { const n = real[i + 1]?.[0]; el.classList.toggle("t", !n || ms(n) - ms(m) > 15 * 60e3); }); // a time only where the talk pauses
      for (const [m, el] of nodes) el.classList.toggle("read", seen(m)); queueMicrotask(x.paintAvatars);
    },
  };
}
