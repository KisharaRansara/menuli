// :sob: becomes 😭 while you type, with a short list of matches above the message box.
// Only a ":" at the start of a word counts, so 10:30, a:b and links are left alone.
const TOP = " joy sob heart fire +1 pray eyes skull smile smiley grin sweat_smile wink blush heart_eyes kissing_heart thinking cry rage scream sunglasses tada ok_hand wave clap raised_hands muscle 100 sparkles broken_heart rofl pleading_face smiling_face_with_three_hearts partying_face see_no_evil roll_eyes angry sleeping star moon sunflower rose cake pizza coffee ";
let all = null, byName = null, loading = null;
const load = () => (loading ||= import("./emoji-data.js").then(({ default: text }) => {
  byName = new Map();
  all = text.split("\n").map((r) => { const [a, t = ""] = r.split("|"), [e, ...names] = a.split(" "); for (const n of names) if (!byName.has(n)) byName.set(n, e); return { e, names, tags: t ? t.split(" ") : [] }; });
}).catch((e) => { loading = null; throw e; }));

// the ":word" (or ":word:") that ends at the cursor, or null
export function codeAt(text) {
  const word = text.slice(Math.max(text.lastIndexOf(" "), text.lastIndexOf("\n"), text.lastIndexOf("\t")) + 1);
  if (/:\/\/|^\W*www\./i.test(word)) return null; // inside a link
  const m = word.match(/(?:^|[^\p{L}\p{N}_:/.@-]):([a-z0-9_+-]+)(:?)$/iu);
  return m && { name: m[1].toLowerCase(), done: !!m[2], length: m[1].length + 1 + m[2].length };
}
export function matches(q, max = 6) {
  if (!all) return [];
  const out = [];
  for (const [i, x] of all.entries()) {
    let best = 9, name = x.names[0];
    for (const n of x.names) { const s = n === q ? 0 : n.startsWith(q) ? 1 : n.includes("_" + q) ? 3 : 9; if (s < best) { best = s; name = n; } }
    if (best > 2 && x.tags.some((t) => t.startsWith(q))) best = 2;
    if (best < 9) out.push({ e: x.e, name, s: best * 10 - (TOP.includes(` ${name} `) ? (best ? 12 : 0) : 0), i });
  }
  return out.sort((a, b) => a.s - b.s || a.name.length - b.name.length || a.i - b.i).slice(0, max);
}

export function emojiCodes(ta, host) {
  const box = document.createElement("div"); box.className = "emo hidden"; box.id = "emojiList"; box.setAttribute("role", "listbox"); box.setAttribute("aria-label", "Emoji"); host.append(box);
  let list = [], at = 0, own = false;
  const open = () => !box.classList.contains("hidden");
  const close = () => { const was = open(); box.classList.add("hidden"); list = []; ta.removeAttribute("aria-activedescendant"); return was; };
  const here = () => (ta.selectionStart === ta.selectionEnd ? codeAt(ta.value.slice(0, ta.selectionStart)) : null);
  function put(length, text) {
    const end = ta.selectionStart; own = true; // the page's own typing handlers still run
    ta.setSelectionRange(end - length, end);
    if (!document.execCommand("insertText", false, text)) { ta.setRangeText(text, end - length, end, "end"); ta.dispatchEvent(new Event("input", { bubbles: true })); } // execCommand keeps Ctrl+Z working
    own = false;
  }
  function mark() { [...box.children].forEach((b, i) => { b.classList.toggle("on", i === at); b.setAttribute("aria-selected", i === at); }); ta.setAttribute("aria-activedescendant", `emo${at}`); }
  function look() {
    const c = here(); if (!c) return close();
    if (!all) { const v = ta.value; load().then(() => ta.value === v && document.activeElement === ta && look()).catch(() => {}); return; }
    if (c.done) { close(); const e = byName.get(c.name); if (e) put(c.length, e); return; }
    if (!/^(\+|[a-z].)/.test(c.name)) return close(); // two letters before the list shows
    list = matches(c.name); if (!list.length) return close();
    at = 0; box.replaceChildren(...list.map((x, i) => { const b = document.createElement("button"); b.type = "button"; b.id = `emo${i}`; b.setAttribute("role", "option"); b.tabIndex = -1; const s = document.createElement("span"); s.textContent = x.e; b.append(s, `:${x.name}:`); return b; }));
    box.classList.remove("hidden"); mark();
  }
  const pick = (i) => { const c = here(), x = list[i]; close(); if (c && !c.done && x) put(c.length, x.e + " "); };

  ta.addEventListener("focus", () => load().catch(() => {}), { once: true });
  ta.addEventListener("input", (e) => { if (own) return; if (/^insertFrom(Paste|Drop)/.test(e.inputType || "") || !ta.value) return close(); look(); });
  // before the page's own keys: Enter would send, Escape would go back
  host.addEventListener("keydown", (e) => {
    if (!open() || e.target !== ta || e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { at = (at + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length; mark(); }
    else if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") pick(at);
    else if (e.key === "Escape") close();
    else { if (/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) close(); return; }
    e.preventDefault(); e.stopPropagation();
  }, true);
  box.addEventListener("pointerdown", (e) => e.preventDefault()); // keep the keyboard up
  box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pick([...box.children].indexOf(b)); });
  ta.addEventListener("blur", close); host.addEventListener("submit", close, true);
  return { close };
}
