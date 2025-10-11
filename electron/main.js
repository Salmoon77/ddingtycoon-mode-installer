import { app, BrowserWindow, ipcMain, dialog } from "electron";
import path from "path";
import { fileURLToPath } from "url";
import { installAll } from "./services/installer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let win;

function createWindow() {
  const preloadPath = path.join(__dirname, "preload.cjs");
  console.log("📂 Using preload path:", preloadPath);

  win = new BrowserWindow({
    width: 1100,
    height: 700,
    minWidth: 950,
    minHeight: 600,
    backgroundColor: "#0b0d10",
    title: "Salmoon Mod Launcher",
    icon: path.join(__dirname, "../build/icon.ico"),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  console.log("🔍 VITE_DEV_SERVER_URL:", devUrl);

  if (devUrl) {
    // 개발 모드: Vite 서버 접속 보장
    waitForVite(devUrl)
      .then(() => {
        console.log("✅ Vite ready — loading:", devUrl);
        win.loadURL(devUrl);
        win.webContents.openDevTools({ mode: "detach" });
      })
      .catch((err) => {
        console.error("❌ Failed to connect Vite:", err);
        // fallback: 빌드 리소스 로드
        const indexPath = path.join(__dirname, "../dist/renderer/index.html");
        console.log("📦 Fallback load:", indexPath);
        win.loadFile(indexPath);
      });
  } else {
    // 빌드 모드
    const indexPath = path.join(__dirname, "../dist/renderer/index.html");
    console.log("📦 Loading built:", indexPath);
    win.loadFile(indexPath);
  }

  win.on("closed", () => { win = null; });
}

async function waitForVite(url, retries = 40, delay = 800) {
  const axios = (await import("axios")).default;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await axios.get(url);
      console.log(`🔁 waitForVite: attempt ${i}, status ${res.status}`);
      if (res.status === 200) return true;
    } catch (err) {
      console.warn(`⏳ waitForVite: attempt ${i} failed: ${err.message}`);
      // 계속 시도
    }
    await new Promise(r => setTimeout(r, delay));
  }
  throw new Error("Vite dev server not reachable");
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

// 사용자 확인용 (UI에서 confirm 호출)
ipcMain.handle("ui:confirm", async (_e, message) => {
  const { response } = await dialog.showMessageBox(win, {
    type: "warning",
    buttons: ["예", "아니오"],
    cancelId: 1,
    defaultId: 0,
    message
  });
  return response === 0;
});

// 설치 시작
ipcMain.handle("install:start", async (_event, payload) => {
  const send = (ch, data) => win?.webContents?.send(ch, data);
  console.log("⚡ install:start received:", payload);

  try {
    await installAll({
      mcVersion: "1.21.4",
      profileName: "mod launcher by salmoon",
      selectedShaders: payload?.selectedShaders ?? [],
      ramGB: Math.min(Math.max(parseInt(payload?.ramGB || 8), 2), 32),
      confirmDelete: !!payload?.confirmDelete,
      onProgress: (msg) => send("install:progress", msg),
    });

    send("install:finished", { ok: true });
  } catch (e) {
    console.error("❌ install error:", e);
    send("install:error", { ok: false, message: e?.message || String(e) });
  }
});
