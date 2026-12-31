// What the app calls itself. Everyone sees "Nook"; the two people it was made for see "Menuli",
// and so does the sign-in screen of a device one of them has used. The Windows app is always Menuli.
// A plain script in the page (not a module), so the right name is there from the first moment.
(() => {
  const KEY = "menuli.brand", NOW = "menuli.brandNow";
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };
  // devices from before there were two names: only the first chat stores these without a chat id behind them
  if (!get(KEY) && ["menuli.qhide", "menuli.ytRecent", "menuli.calN", "menuli.avatars"].some(get)) put(KEY, "menuli");
  const known = () => !!window.desktop || get(KEY) === "menuli";
  const brand = window.brand = {
    paint(menuli) {
      brand.name = menuli ? "Menuli" : "Nook"; brand.icon = menuli ? "assets/menuli.png" : "assets/icon.png";
      document.title = brand.name;
      for (const l of document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')) l.href = brand.icon;
      for (const e of document.querySelectorAll("[data-brand]")) { if (e.tagName === "IMG") { if (e.getAttribute("src") !== brand.icon) e.src = brand.icon; } else e.textContent = brand.name; }
    },
    // who: "us", "guest", or null when signed out
    who(who) {
      if (who === "us") put(KEY, "menuli");
      put(NOW, who);
      brand.paint(window.desktop ? true : who ? who === "us" : known());
    },
  };
  const now = get(NOW); brand.paint(window.desktop ? true : now ? now === "us" : known());
})();
