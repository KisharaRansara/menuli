// Everything a mouse can do in the Windows app: message buttons on hover, right-click on chats,
// back and forward buttons, zooming photos, a list you can resize, typing without clicking the box first.
import { growers, rubber } from "./motion.js";
export function desktopMouse(x) {
  const { $, ic, esc } = x, box = $("messages"), root = document.documentElement;

  // ── react, reply and more next to the message under the mouse ──
  const tools = document.createElement("div"); tools.className = "msg-tools";
  tools.innerHTML = [["react", "smile", "React"], ["reply", "reply", "Reply"], ["more", "dots", "More"]].map(([k, i, t]) => `<button type="button" data-tool="${k}" data-tip="${t}" aria-label="${t}">${i === "dots" ? "<i></i><i></i><i></i>" : ic(i)}</button>`).join("") + "<time></time>";
  const clock = tools.querySelector("time");
  box.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return; const el = e.target.closest(".msg");
    if (!el || el === tools.parentNode || x.menuOpen()) return;
    if (el.matches(".typing-row, .ping-row") || !x.find(el.dataset.id)) return tools.remove();
    clock.textContent = el.matches(".t, .keep") && el.querySelector(".tm") ? "" : el.dataset.time || ""; el.append(tools);
  });
  box.addEventListener("pointerleave", () => { if (!x.menuOpen()) tools.remove(); });
  tools.addEventListener("dblclick", (e) => e.stopPropagation());
  tools.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tool]"), el = tools.closest(".msg"); if (!b || !el) return; e.stopPropagation();
    if (b.dataset.tool === "reply") return x.reply(el.dataset.id);
    const r = b.getBoundingClientRect(); x.react(el, r.left + r.width / 2, r.top + r.height / 2, b.dataset.tool);
  });
  // text you selected inside a message gets the normal Copy menu
  box.addEventListener("contextmenu", (e) => { const s = getSelection(), el = e.target.closest(".msg"); if (!s.isCollapsed && el?.contains(s.anchorNode)) e.stopPropagation(); }, true);

  // ── right-click on a chat ──
  const menu = document.createElement("div"); menu.className = "msg-menu glass hidden"; menu.id = "rowMenu"; menu.setAttribute("role", "menu"); document.body.append(menu); growers(["rowMenu"]);
  const closeMenu = () => { const was = !menu.classList.contains("hidden"); menu.classList.add("hidden"); return was; };
  let rowId = "";
  $("homeList").addEventListener("contextmenu", (e) => {
    const b = e.target.closest(".chat-open"); if (!b) return; e.preventDefault();
    rowId = b.dataset.chat || "main"; const c = x.chat(rowId), item = (k, i, t) => `<button type="button" role="menuitem" data-row="${k}"><span>${ic(i)}</span>${t}</button>`;
    menu.innerHTML = (c.unread ? item("read", "check", "Mark as read") : "") + item("info", "info", "Contact info") + (c.muted ? item("unmute", "bell-off", "Turn notifications on") : item("mute8", "bell-off", "Mute for 8 hours") + item("mute", "bell-off", "Mute always"));
    menu.classList.remove("hidden"); menu.style.left = `${Math.min(e.clientX, innerWidth - menu.offsetWidth - 8)}px`; menu.style.top = `${Math.min(e.clientY, innerHeight - menu.offsetHeight - 8)}px`;
  });
  menu.addEventListener("click", (e) => { const k = e.target.closest("[data-row]")?.dataset.row; if (!k) return; closeMenu(); x.row(k, rowId); });
  document.addEventListener("pointerdown", (e) => { if (!menu.contains(e.target)) closeMenu(); }, true);
  addEventListener("blur", closeMenu); $("homeList").addEventListener("scroll", closeMenu, { passive: true });

  // ── the mouse's back and forward buttons: close what's on top, then the chat you were in before ──
  let last = 0; const nav = (d) => { if (Date.now() - last < 250) return; last = Date.now(); if (d < 0 && closeMenu()) return; x.nav(d); }; // Windows can report one press twice
  window.desktop.onNav?.(nav);
  addEventListener("mouseup", (e) => { if (e.button === 3 || e.button === 4) { e.preventDefault(); nav(e.button === 3 ? -1 : 1); } });

  // ── photos: the wheel zooms where the mouse is, drag to look around, double-click in and out ──
  const lb = $("lightbox"); let z = { el: null, s: 1, x: 0, y: 0 }, drag = null;
  const pic = () => { const el = $("lbBody").querySelector("img"); if (el !== z.el) z = { el, s: 1, x: 0, y: 0 }; return el; };
  function zoom(to, cx, cy, smooth = true) {
    const el = pic(); if (!el) return; to = Math.max(1, Math.min(8, to));
    const mx = el.offsetLeft + el.offsetWidth / 2 + z.x, my = el.offsetTop + el.offsetHeight / 2 + z.y, k = to / z.s; // from the layout, not from where a running animation has it
    z.x += (cx - mx) * (1 - k); z.y += (cy - my) * (1 - k); z.s = to; place(smooth);
  }
  function place(smooth, soft) { // soft: past the edge it still follows, a little
    const w = z.el.offsetWidth * z.s, h = z.el.offsetHeight * z.s, lx = Math.max(0, (w - innerWidth) / 2 + 40), ly = Math.max(0, (h - innerHeight) / 2 + 40);
    if (z.s === 1) z.x = z.y = 0; else { const hold = (v, m) => (Math.abs(v) <= m ? v : Math.sign(v) * m + (soft ? rubber(v - Math.sign(v) * m, 220) : 0)); const X = hold(z.x, lx), Y = hold(z.y, ly); if (soft) { z.el.style.transition = "none"; z.el.style.transform = `translate(${X}px, ${Y}px) scale(${z.s})`; lb.classList.add("zoomed"); return; } z.x = X; z.y = Y; }
    z.el.style.transition = smooth ? "transform var(--m-press-t) var(--m-press)" : "none"; z.el.style.transform = z.s === 1 ? "" : `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
    lb.classList.toggle("zoomed", z.s > 1);
  }
  lb.addEventListener("wheel", (e) => { if (!pic()) return; e.preventDefault(); zoom(z.s * Math.exp(-Math.max(-240, Math.min(240, e.deltaY)) * .0022), e.clientX, e.clientY); }, { passive: false });
  lb.addEventListener("dblclick", (e) => { if (e.target === pic()) zoom(z.s > 1 ? 1 : 2.5, e.clientX, e.clientY); });
  lb.addEventListener("pointerdown", (e) => { if (e.button || e.target !== pic() || z.s === 1) return; e.preventDefault(); drag = { x: e.clientX - z.x, y: e.clientY - z.y, sx: e.clientX, sy: e.clientY, on: false }; });
  lb.addEventListener("pointermove", (e) => { if (!drag) return; if (!drag.on) { if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return; drag.on = true; lb.setPointerCapture(e.pointerId); lb.classList.add("dragging"); } z.x = e.clientX - drag.x; z.y = e.clientY - drag.y; place(false, true); });
  let moved = 0; const drop = () => { if (drag) { if (drag.on) place(true);  if (drag.on) moved = Date.now(); drag = null; lb.classList.remove("dragging"); } }; lb.addEventListener("pointerup", drop); lb.addEventListener("pointercancel", drop);
  lb.addEventListener("click", (e) => { if (Date.now() - moved < 60) e.stopImmediatePropagation(); }, true); // letting go outside the photo isn't a click to close
  new MutationObserver(() => { lb.classList.remove("zoomed"); pic(); }).observe($("lbBody"), { childList: true });

  // ── drag the edge of the chat list ──
  const grip = document.createElement("div"); grip.className = "list-grip"; grip.title = "Drag to resize, double-click to reset"; document.body.append(grip);
  const width = (w) => { if (w) root.style.setProperty("--list-w", `${w}px`); else root.style.removeProperty("--list-w"); };
  try { width(+localStorage.getItem("menuli.list") || 0); } catch {}
  let from = null;
  grip.addEventListener("pointerdown", (e) => { if (e.button) return; from = e.clientX - $("home").offsetWidth; grip.setPointerCapture(e.pointerId); root.classList.add("resizing"); });
  grip.addEventListener("pointermove", (e) => { if (from !== null) width(Math.round(Math.max(240, Math.min(innerWidth * .45, e.clientX - from)))); });
  const done = () => { if (from === null) return; from = null; root.classList.remove("resizing"); try { localStorage.setItem("menuli.list", parseInt(root.style.getPropertyValue("--list-w")) || 0); } catch {} };
  grip.addEventListener("pointerup", done); grip.addEventListener("pointercancel", done);
  grip.addEventListener("dblclick", () => { width(0); try { localStorage.removeItem("menuli.list"); } catch {} });

  // ── the wheel moves the row of photos in the preview sideways ──
  $("shotsStrip").addEventListener("wheel", (e) => { if (!e.deltaX) { e.preventDefault(); $("shotsStrip").scrollLeft += e.deltaY; } }, { passive: false });
  // ── start typing anywhere: it goes into the message box ──
  document.addEventListener("keydown", (e) => {
    if (e.key.length !== 1 || e.key === " " || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || !x.typing()) return;
    $("textInput").focus();
  });
  return { closeMenu };
}
