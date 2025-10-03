import { app, BrowserWindow, ipcMain } from "electron";
import path from "path";
import { fileURLToPath } from "url";
import { installAll } from "./services/installer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let win;

function createWindow() {
  // ✅ preload 경로
  const preloadPath = path.join(__dirname, "preload.cjs");
  console.log("📂 Using preload path:", preloadPath);

  win = new BrowserWindow({
    width: 1100,
    height: 700,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    // 개발 환경 (npm run dev)
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
    win.webContents.openDevTools();
  } else {
    // 배포 환경 (exe 실행 시) → 반드시 renderer/index.html 로드
    win.loadFile(path.join(__dirname, "../dist/renderer/index.html"));
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// 📌 IPC 핸들러
ipcMain.handle("install:start", async (_event, payload) => {
  const send = (channel, data) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, data);
    }
  };

  console.log("⚡ install:start received", payload);

  try {
    await installAll({
      mcVersion: "1.21.4",
      profileName: "mod launcher by salmoon",
      selectedShaders: payload?.selectedShaders ?? [],
      onProgress: (msg) => {
        console.log("📢 Progress:", msg);
        send("install:progress", msg);
      },
    });
    send("install:finished", { ok: true });
  } catch (e) {
    console.error("❌ install error:", e);
    send("install:error", { ok: false, message: e?.message || String(e) });
  }
});
