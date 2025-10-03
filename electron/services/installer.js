import os from "os";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import axios from "axios";

// 🎯 모드 목록 (Zoomify 의존성 포함)
const MODS = {
  fabricApi: "fabric-api",
  sodium: "sodium",
  iris: "iris",
  appleskin: "appleskin",
  caramelchat: "caramel-chat",
  xaerosMinimap: "xaeros-minimap",
  zoomify: "zoomify",
  modmenu: "modmenu",
  fabricLanguageKotlin: "fabric-language-kotlin",   // ✅ 추가
  yetAnotherConfigLib: "yacl"                       // ✅ 추가
};

// 🎨 쉐이더 목록
const SHADERS = {
  complementary: "complementary-reimagined",
  bsl: "bsl-shaders"
};
export const ShaderSlugMap = SHADERS;

function getMinecraftDir() {
  const home = os.homedir();
  if (process.platform === "win32") {
    return path.join(
      process.env.APPDATA || path.join(home, "AppData", "Roaming"),
      ".minecraft"
    );
  }
  if (process.platform === "darwin") {
    return path.join(home, "Library", "Application Support", "minecraft");
  }
  return path.join(home, ".minecraft");
}

async function hasJava() {
  return await new Promise((resolve) => {
    const bin = process.platform === "win32" ? "java.exe" : "java";
    const child = spawn(bin, ["-version"]);
    child.on("error", () => resolve(false));
    child.on("exit", (code) => resolve(code === 0));
  });
}

async function download(url, dest) {
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    maxRedirects: 5,
  });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, res.data);
  return dest;
}

/**
 * Modrinth 파일 가져오기
 * type = "mod" | "shader"
 */
async function fetchModrinthFile(projectSlug, gameVersion, type = "mod") {
  const url = `https://api.modrinth.com/v2/project/${projectSlug}/version`;
  const { data } = await axios.get(url, { timeout: 20000 });

  let match;
  if (type === "mod") {
    match = data.find(
      (ver) =>
        ver.game_versions.includes(gameVersion) &&
        ver.loaders.includes("fabric")
    );
  } else {
    // shader → loader 체크 안 함
    match = data.find((ver) => ver.game_versions.includes(gameVersion));
  }

  if (!match) return null;
  const primary = match.files?.[0];
  if (!primary) return null;
  return { filename: primary.filename, url: primary.url };
}

async function getLatestFabricInstallerUrl() {
  const { data } = await axios.get(
    "https://meta.fabricmc.net/v2/versions/installer"
  );
  return data?.[0]?.url;
}

async function getLatestFabricLoaderFor(mcVersion) {
  const { data } = await axios.get(
    `https://meta.fabricmc.net/v2/versions/loader/${mcVersion}`
  );
  return data?.[0]?.loader?.version;
}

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
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error("Fabric installer failed"))
    );
  });

  onProgress(`Fabric installed: fabric-loader-${loaderVer}-${mcVersion}`);
  return `fabric-loader-${loaderVer}-${mcVersion}`;
}

// ✅ 프로필 중복 방지 (copy 안 생기게)
function writeLauncherProfile(mcDir, versionId, profileName) {
  const candidates = [
    path.join(mcDir, "launcher_profiles.json"),
    path.join(mcDir, "launcher_profiles_microsoft_store.json"),
  ];

  const profileId = "salmoon_mod_launcher"; // 고정 ID

  for (const file of candidates) {
    try {
      let json = {};
      if (fs.existsSync(file)) json = JSON.parse(fs.readFileSync(file, "utf8"));
      json.profiles = json.profiles || {};

      // 🔥 기존에 같은 이름(name) 가진 프로필 전부 제거
      for (const key of Object.keys(json.profiles)) {
        if (
          json.profiles[key].name === profileName ||
          json.profiles[key].lastVersionId === versionId
        ) {
          delete json.profiles[key];
        }
      }

      // ✅ 고정 ID로 다시 작성
      json.profiles[profileId] = {
        name: profileName,
        type: "custom",
        created: new Date().toISOString(),
        lastUsed: new Date().toISOString(),
        icon: "Furnace",
        lastVersionId: versionId,
      };

      fs.writeFileSync(file, JSON.stringify(json, null, 2), "utf8");
    } catch (e) {
      console.error("Failed to write profile:", file, e);
    }
  }
}


async function installMods(mcDir, mcVersion, onProgress) {
  const modsDir = path.join(mcDir, "mods");
  fs.mkdirSync(modsDir, { recursive: true });

  const want = Object.values(MODS);

  let ok = 0;
  for (const slug of want) {
    onProgress(`Fetching ${slug}...`);
    const info = await fetchModrinthFile(slug, mcVersion, "mod");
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

async function installShaders(mcDir, mcVersion, selectedShaders, onProgress) {
  if (!selectedShaders?.length) return;
  const shadersDir = path.join(mcDir, "shaderpacks");
  fs.mkdirSync(shadersDir, { recursive: true });
  let ok = 0;
  for (const slug of selectedShaders) {
    onProgress(`Fetching shader: ${slug}...`);
    const info = await fetchModrinthFile(slug, mcVersion, "shader");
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

export async function installAll({
  mcVersion,
  profileName,
  selectedShaders,
  onProgress,
}) {
  const mcDir = getMinecraftDir();
  onProgress(`Minecraft dir: ${mcDir}`);

  if (!(await hasJava()))
    throw new Error("Java 17+ is required. Please install Java and retry.");

  const versionId = await installFabric(mcDir, mcVersion, onProgress);
  await installMods(mcDir, mcVersion, onProgress);
  await installShaders(mcDir, mcVersion, selectedShaders, onProgress);

  writeLauncherProfile(mcDir, versionId, profileName);
  onProgress(
    `Profile "${profileName}" created. Open Minecraft Launcher and select it.`
  );

  return { mcDir, versionId };
}
