import React, { useEffect, useMemo, useRef, useState } from "react";

const SHADERS = [
  { key: "complementary-unbound", name: "Complementary Unbound" },
  { key: "bsl-shaders", name: "BSL Shaders" },
];

export default function App() {
  const [selected, setSelected] = useState([]);
  const [logs, setLogs] = useState([]);
  const [installing, setInstalling] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(true);
  const [installMods, setInstallMods] = useState(true);
  const [installShaders, setInstallShaders] = useState(true);
  const [ramGB, setRamGB] = useState(8);
  const logRef = useRef(null);

  useEffect(() => {
    if (!window.salmoon) {
      setLogs((p) => [...p, "⚠️ window.salmoon is undefined (preload not loaded)"]);
      return;
    }
    const off1 = window.salmoon.onProgress((msg) =>
      setLogs((p) => [...p, `• ${msg}`])
    );
    const off2 = window.salmoon.onFinished(() => {
      setInstalling(false);
      setLogs((p) => [...p, "✅ 설치 완료"]);
    });
    const off3 = window.salmoon.onError((e) => {
      setInstalling(false);
      setLogs((p) => [...p, `✖ ERROR: ${e.message}`]);
    });
    return () => {
      off1?.();
      off2?.();
      off3?.();
    };
  }, []);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  const toggle = (key) => {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handlePlusRam = () => {
    setRamGB((prev) => {
      const next = prev + 1;
      if (next > 32) return 32;
      return next;
    });
  };

  const handleMinusRam = () => {
    setRamGB((prev) => {
      const next = prev - 1;
      if (next < 2) return 2;
      return next;
    });
  };

  const start = async () => {
    if (confirmDelete) {
      const ok = await window.salmoon.confirm(
        "⚠️ 설치를 시작하면 .minecraft/mods 폴더의 모든 파일이 삭제됩니다.\n계속하시겠습니까?"
      );
      if (!ok) {
        setLogs((p) => [...p, "설치 취소됨"]);
        return;
      }
    }
    setLogs(["🚀 Installation started..."]);
    setInstalling(true);

    window.salmoon.startInstall({
      selectedShaders: installShaders ? selected : [],
      confirmDelete,
      installMods,
      installShaders,
      ramGB,
    });
  };

  const selectedText = useMemo(
    () =>
      selected.length
        ? selected
            .map((k) => {
              const found = SHADERS.find((s) => s.key === k);
              return found ? found.name : k;
            })
            .join(", ")
        : "None",
    [selected]
  );

  return (
    <div className="wrap">
      <header className="header">
        <div className="title">
          Salmoon <span>Mod Launcher</span>
        </div>
        <div className="subtitle">Minecraft 1.21.4 · Fabric</div>
      </header>

      <section className="card">
        <h3>Included Mods</h3>
        <p className="muted">
          Fabric API, Sodium, Iris, AppleSkin, Caramel Chat, Xaero’s Minimap,
          Zoomify, Mod Menu, inventory hud+, borderless fullscreen, quite fishing,
          exetreme sound muffler
        </p>
        <div className="options" style={{ marginTop: 10 }}>
          <label className={`chip ${installMods ? "on" : ""}`}>
            <input
              type="checkbox"
              checked={installMods}
              onChange={(e) => setInstallMods(e.target.checked)}
            />
            모드 설치 활성화
          </label>
        </div>
      </section>

      <section className="card">
        <h3>Optional Shaderpacks</h3>
        <div className="options">
          {SHADERS.map((s) => (
            <label
              key={s.key}
              className={`chip ${selected.includes(s.key) ? "on" : ""}`}
            >
              <input
                type="checkbox"
                checked={selected.includes(s.key)}
                disabled={!installShaders}
                onChange={() => toggle(s.key)}
              />
              {s.name}
            </label>
          ))}
        </div>
        <div className="options" style={{ marginTop: 10 }}>
          <label className={`chip ${installShaders ? "on" : ""}`}>
            <input
              type="checkbox"
              checked={installShaders}
              onChange={(e) => setInstallShaders(e.target.checked)}
            />
            쉐이더 설치 활성화
          </label>
        </div>
        <div className="muted">Selected: {selectedText}</div>
      </section>

      <section className="card">
        <h3>설치 옵션</h3>
        <div className="options" style={{ alignItems: "center", gap: "12px" }}>
          <label className={`chip ${confirmDelete ? "on" : ""}`}>
            <input
              type="checkbox"
              checked={confirmDelete}
              onChange={(e) => setConfirmDelete(e.target.checked)}
            />
            설치 전 mods 폴더 비우기 (확인창 표시)
          </label>

          <div className="chip on" style={{ gap: 8, alignItems: "center" }}>
            <span>RAM 할당:</span>
            <button type="button" onClick={handleMinusRam} disabled={installing}>
              −
            </button>
            <b style={{ margin: "0 8px" }}>{ramGB} GB</b>
            <button type="button" onClick={handlePlusRam} disabled={installing}>
              +
            </button>
          </div>
        </div>
      </section>

      <section className="actions">
        <button className="btn" disabled={installing} onClick={start}>
          {installing ? "Installing…" : "Install"}
        </button>
      </section>

      <section className="card logs">
        <h3>Progress</h3>
        <div className="logbox" ref={logRef}>
          {logs.map((l, i) => (
            <div key={i} className={l.startsWith("✖") ? "log err" : "log"}>
              {l}
            </div>
          ))}
        </div>
      </section>

      <footer className="footer">© 소담마을 · mod launcher by salmoon</footer>
    </div>
  );
}
