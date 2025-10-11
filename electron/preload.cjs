const { contextBridge, ipcRenderer } = require("electron");

console.log("✅ preload loaded");

contextBridge.exposeInMainWorld("salmoon", {
  startInstall: (payload) => ipcRenderer.invoke("install:start", payload),
  onProgress: (fn) => {
    const handler = (_e, msg) => fn?.(msg);
    ipcRenderer.on("install:progress", handler);
    return () => ipcRenderer.off("install:progress", handler);
  },
  onFinished: (fn) => {
    const handler = (_e, msg) => fn?.(msg);
    ipcRenderer.on("install:finished", handler);
    return () => ipcRenderer.off("install:finished", handler);
  },
  onError: (fn) => {
    const handler = (_e, msg) => fn?.(msg);
    ipcRenderer.on("install:error", handler);
    return () => ipcRenderer.off("install:error", handler);
  },
  confirm: (message) => ipcRenderer.invoke("ui:confirm", message)
});
