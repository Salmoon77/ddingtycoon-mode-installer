import React, { useEffect, useMemo, useRef, useState } from "react";

const SHADERS = [
  { key: "complementary-reimagined", name: "Complementary Shaders" }, // ✅
  { key: "bsl-shaders", name: "BSL Shaders" },
];

export default function App() {
  const [selected, setSelected] = useState([]);
  const [logs, setLogs] = useState([]);
  const [installing, setInstalling] = useState(false);
  const logRef = useRef(null);

  useEffect(() => {
    console.log("🔎 window.salmoon in React:", window.salmoon);

    if (!window.salmoon) {
      setLogs((p) => [...p, "⚠️ window.salmoon is undefined (preload not loaded)"]);
      return;
    }

    const off1 = window.salmoon.onProgress((msg) =>
      setLogs((p) => [...p, `• ${msg}`])
    );
    const off2 = window.salmoon.onFinished(() => {
      setInstalling(false);
      setLogs((p) => [...p, "✔ 설치 완료"]);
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

  const start = () => {
    setLogs(["🚀 Installation started..."]);
    setInstalling(true);
    console.log("▶️ React → calling startInstall with", selected);
    window.salmoon?.startInstall(selected);
  };

  const selectedText = useMemo(
    () => (selected.length ? selected.join(", ") : "None"),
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
          Zoomify, Mod Menu
        </p>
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
                onChange={() => toggle(s.key)}
              />
              {s.name}
            </label>
          ))}
        </div>
        <div className="muted">Selected: {selectedText}</div>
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

      <footer className="footer">
        © 소담마을 · mod launcher by salmoon
      </footer>
    </div>
  );
}
