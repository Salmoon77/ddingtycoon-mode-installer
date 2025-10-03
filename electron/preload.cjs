const { contextBridge, ipcRenderer } = require("electron");

console.log("✅ preload loaded and exposing salmoon API");

contextBridge.exposeInMainWorld("salmoon", {
  startInstall: (selectedShaders) => {
    console.log("📨 preload → ipcRenderer.invoke('install:start')", selectedShaders);
    return ipcRenderer.invoke("install:start", { selectedShaders });
  },

  onProgress: (cb) => {
    const listener = (_ev, msg) => cb(msg);
    ipcRenderer.on("install:progress", listener);
    return () => ipcRenderer.removeListener("install:progress", listener);
  },

  onFinished: (cb) => {
    const listener = (_ev, data) => cb(data);
    ipcRenderer.on("install:finished", listener);
    return () => ipcRenderer.removeListener("install:finished", listener);
  },

  onError: (cb) => {
    const listener = (_ev, data) => cb(data);
    ipcRenderer.on("install:error", listener);
    return () => ipcRenderer.removeListener("install:error", listener);
  },
});
