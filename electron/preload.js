const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  theme: (dark) => ipcRenderer.send("theme", !!dark),
  controls: (light) => ipcRenderer.send("controls", !!light),
  emoji: () => ipcRenderer.send("emoji"),
  updateState: () => ipcRenderer.invoke("update-state"),
  checkUpdate: () => ipcRenderer.send("update-check"),
  restart: () => ipcRenderer.send("update-restart"),
  onUpdate: (fn) => ipcRenderer.on("update", (_e, u) => fn(u)),
  notify: (title, body, chat) => ipcRenderer.send("notify", { title, body, chat }),
  onNav: (fn) => ipcRenderer.on("nav", (_e, d) => fn(d)),
  onOpenChat: (fn) => ipcRenderer.on("open-chat", (_e, chat) => fn(chat)),
  seen: (chat) => ipcRenderer.send("seen", chat),
  // screen sharing: main asks which screen/window, the page shows a picker and answers
  onPickScreen: (fn) => ipcRenderer.on("pick-screen", async (_e, req, list) => {
    let id = null; try { id = await fn(list); } catch {}
    ipcRenderer.send("picked-screen", req, typeof id === "string" ? id : null);
  }),
});
