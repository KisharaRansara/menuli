const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  notify: (title, body) => ipcRenderer.send("notify", { title, body }),
});
