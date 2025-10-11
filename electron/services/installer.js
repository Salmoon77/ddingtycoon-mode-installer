import os from "os";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import axios from "axios";

const MODS = {
  fabricApi: "fabric-api",
  sodium: "sodium",
  iris: "iris",
  appleskin: "appleskin",
  caramelchat: "caramel-chat",
  xaerosMinimap: "xaeros-minimap",
  zoomify: "zoomify",
  modmenu: "modmenu",
  fabricLanguageKotlin: "fabric-language-kotlin",
  yetAnotherConfigLib: "yacl",
  inventoryhud: "inventory-hud+-by-soulspeed",     
  borderlessfullscreen: "borderless-fullscreen",      
  quietfishing: "quiet-fishing",                  
  extremesoundmuffler: "extreme_sound_muffler",     
  textplaceholderapi: "placeholder-api",      
  konkrete: "konkrete"                              
};


// ✅ 셰이더 목록 (Modrinth 슬러그명 그대로)
const SHADERS = {
  "complementary-unbound": "complementary-unbound",
  "bsl-shaders": "bsl-shaders"
};


// ✅ Minecraft 경로 찾기
function getMinecraftDir() {
  const home = os.homedir();
  if (process.platform === "win32")
    return path.join(process.env.APPDATA || path.join(home, "AppData", "Roaming"), ".minecraft");
  if (process.platform === "darwin")
    return path.join(home, "Library", "Application Support", "minecraft");
  return path.join(home, ".minecraft");
}

// ✅ Java 설치 확인
async function hasJava() {
  return await new Promise((resolve) => {
    const bin = process.platform === "win32" ? "java.exe" : "java";
    const child = spawn(bin, ["-version"]);
    child.on("error", () => resolve(false));
    child.on("exit", (code) => resolve(code === 0));
  });
}

// ✅ 파일 다운로드
async function download(url, dest) {
  const res = await axios.get(url, { responseType: "arraybuffer", maxRedirects: 5 });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, res.data);
  return dest;
}

// ✅ Modrinth에서 버전 파일 가져오기 (모드 + 셰이더 공용)
async function fetchModrinthFile(projectSlug, gameVersion, allowedLoaders = []) {
  const url = `https://api.modrinth.com/v2/project/${projectSlug}/version`;
  const { data } = await axios.get(url, { timeout: 20000 });

  // ✅ allowedLoaders가 비어 있으면 모든 버전 허용
  const match = data.find((ver) => {
    const hasVersion = ver.game_versions?.includes(gameVersion);
    if (!hasVersion) return false;
    if (!allowedLoaders?.length) return true;
    // 일부 셰이더는 loaders 필드가 없으므로 안전하게 처리
    return ver.loaders?.some((l) => allowedLoaders.includes(l));
  });

  if (!match) return null;
  const primary = match.files?.[0];
  if (!primary) return null;
  return { filename: primary.filename, url: primary.url };
}

// ✅ Fabric installer 및 loader 버전 가져오기
async function getLatestFabricInstallerUrl() {
  const { data } = await axios.get("https://meta.fabricmc.net/v2/versions/installer");
  return data?.[0]?.url;
}

async function getLatestFabricLoaderFor(mcVersion) {
  const { data } = await axios.get(`https://meta.fabricmc.net/v2/versions/loader/${mcVersion}`);
  return data?.[0]?.loader?.version;
}

// ✅ Fabric 설치
async function installFabric(mcDir, mcVersion, onProgress) {
  onProgress("Installing Fabric...");
  const installerUrl = await getLatestFabricInstallerUrl();
  if (!installerUrl) throw new Error("Failed to get Fabric installer URL");
  const loaderVer = await getLatestFabricLoaderFor(mcVersion);
  if (!loaderVer) throw new Error("Failed to get Fabric loader version");

  const cacheDir = path.join(mcDir, "salmoon-cache");
  fs.mkdirSync(cacheDir, { recursive: true });
  const installerPath = path.join(cacheDir, "fabric-installer.jar");
  await download(installerUrl, installerPath);

  await new Promise((resolve, reject) => {
    const child = spawn(
      "java",
      [
        "-jar",
        installerPath,
        "client",
        "-dir",
        mcDir,
        "-mcversion",
        mcVersion,
        "-loader",
        loaderVer,
        "-noprofile",
        "-downloadMinecraft",
      ],
      { stdio: "ignore" }
    );
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("Fabric installer failed"))));
  });

  onProgress(`Fabric installed: fabric-loader-${loaderVer}-${mcVersion}`);
  return `fabric-loader-${loaderVer}-${mcVersion}`;
}

// ✅ 프로필 작성 (RAM 반영, 복제 방지)
function writeLauncherProfile(mcDir, versionId, profileName, ramGB, onProgress) {
  const profileFile = path.join(mcDir, "launcher_profiles.json");
  const profileId = "salmoon_mod_launcher";
  try {
    let json = fs.existsSync(profileFile)
      ? JSON.parse(fs.readFileSync(profileFile, "utf8"))
      : { profiles: {} };

    json.profiles[profileId] = {
      name: profileName,
      type: "custom",
      created: new Date().toISOString(),
      lastUsed: new Date().toISOString(),
      icon: "Furnace",
      lastVersionId: versionId,
      javaArgs: `-Xms${ramGB}G -Xmx${ramGB}G -XX:+UnlockExperimentalVMOptions -XX:+UseG1GC -XX:G1NewSizePercent=20 -XX:G1ReservePercent=20 -XX:MaxGCPauseMillis=50 -XX:G1HeapRegionSize=32M`,
    };

    fs.writeFileSync(profileFile, JSON.stringify(json, null, 2), "utf8");
    onProgress(`Profile updated with ${ramGB}GB RAM → ${profileFile}`);
  } catch (e) {
    onProgress(`⚠️ Failed to write profile: ${e.message}`);
  }
}

// ✅ 모드 설치
async function installMods(mcDir, mcVersion, onProgress, confirmDelete) {
  const modsDir = path.join(mcDir, "mods");
  fs.mkdirSync(modsDir, { recursive: true });

  if (confirmDelete) {
    const files = fs.readdirSync(modsDir).filter((f) => f.endsWith(".jar"));
    for (const f of files) fs.rmSync(path.join(modsDir, f), { force: true });
    onProgress(`mods 폴더 초기화 완료 (${files.length}개 삭제).`);
  }

  const want = Object.values(MODS);
  let ok = 0;
  for (const slug of want) {
    onProgress(`Fetching ${slug}...`);
    const info = await fetchModrinthFile(slug, mcVersion, ["fabric"]);
    if (!info) {
      onProgress(`Skip ${slug} (no compatible file).`);
      continue;
    }
    await download(info.url, path.join(modsDir, info.filename));
    ok++;
    onProgress(`Installed: ${info.filename}`);
  }
  onProgress(`Mods installed (${ok}/${want.length}).`);
}

// ✅ 셰이더 설치 (Shaderpack 대응)
async function installShaders(mcDir, mcVersion, selectedShaders, onProgress) {
  if (!selectedShaders?.length) return;
  const shadersDir = path.join(mcDir, "shaderpacks");
  fs.mkdirSync(shadersDir, { recursive: true });
  let ok = 0;
  for (const key of selectedShaders) {
    const slug = SHADERS[key] || key;
    onProgress(`Fetching shader: ${slug}...`);
    // ✅ 셰이더는 loader 없이도 버전 매칭만으로 탐색
    const info = await fetchModrinthFile(slug, mcVersion, []); // loader 조건 제거
    if (!info) {
      onProgress(`Skip shader ${slug} (no compatible pack).`);
      continue;
    }
    await download(info.url, path.join(shadersDir, info.filename));
    ok++;
    onProgress(`Shader installed: ${info.filename}`);
  }
  onProgress(`Shaders installed (${ok}/${selectedShaders.length}).`);
}

// ✅ 전체 설치 프로세스
export async function installAll({
  mcVersion,
  profileName,
  selectedShaders,
  ramGB,
  confirmDelete,
  onProgress,
}) {
  const mcDir = getMinecraftDir();
  onProgress(`Minecraft dir: ${mcDir}`);

  if (!(await hasJava()))
    throw new Error("Java 17+ is required. Please install Java and retry.");

  const versionId = await installFabric(mcDir, mcVersion, onProgress);
  await installMods(mcDir, mcVersion, onProgress, confirmDelete);
  await installShaders(mcDir, mcVersion, selectedShaders, onProgress);
  writeLauncherProfile(mcDir, versionId, profileName, ramGB, onProgress);

  onProgress(`✅ Installation complete. Profile: "${profileName}"`);
  return { mcDir, versionId };
}
