import { useEffect, useMemo, useRef, useState } from "react";
import {
  onValue, ref, runTransaction, set
} from "firebase/database";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db, signInGuest } from "./firebase";

const STARTING_NAMES = ["Richard", "Dylan", "Kieran", "Matt"];
const roomId = new URLSearchParams(window.location.search).get("room") || "main";
const roomRef = ref(db, `rooms/${roomId}`);

function Wheel({ names, currentIndex }) {
  const colorByName = {
    Richard: "#3b82f6", // Blue
    Dylan: "#a855f7",   // Purple
    Kieran: "#eab308",  // Yellow
    Matt: "#22c55e"     // Green
  };
  const fallbackColors = ["#0f9f8f", "#d97706", "#db2777", "#475569"];
  const count = Math.max(names.length, 1);

  // Rotate clockwise as the selected person advances. Each label counter-rotates
  // so it stays horizontal and readable while the coloured wheel turns.
  const previousIndex = useRef(currentIndex);
  const rotationValue = useRef(-currentIndex * 360 / count);
  const [rotation, setRotation] = useState(rotationValue.current);

  useEffect(() => {
    const steps = (currentIndex - previousIndex.current + count) % count;
    if (steps !== 0) {
      rotationValue.current -= steps * 360 / count;
      setRotation(rotationValue.current);
    }
    previousIndex.current = currentIndex;
  }, [currentIndex, count]);

  const slices = names.map((name, i) => {
    const start = (i * 360 / count - 90 - 360 / count / 2) * Math.PI / 180;
    const end = (i * 360 / count - 90 + 360 / count / 2) * Math.PI / 180;
    const x1 = 160 + 142 * Math.cos(start), y1 = 160 + 142 * Math.sin(start);
    const x2 = 160 + 142 * Math.cos(end), y2 = 160 + 142 * Math.sin(end);
    const large = 360 / count > 180 ? 1 : 0;
    const mid = (i * 360 / count - 90) * Math.PI / 180;
    const tx = 160 + 91 * Math.cos(mid), ty = 160 + 91 * Math.sin(mid) + 5;
    const fill = colorByName[name] || fallbackColors[i % fallbackColors.length];

    return (
      <g key={`${name}-${i}`}>
        <path
          d={`M160 160 L${x1} ${y1} A142 142 0 ${large} 1 ${x2} ${y2} Z`}
          fill={fill}
          opacity={i === currentIndex ? 1 : 0.82}
          stroke="#fff"
          strokeWidth="2"
        />
        <text
          x={tx}
          y={ty}
          fill="white"
          textAnchor="middle"
          fontSize={count > 6 ? "12" : "16"}
          fontWeight="700"
          style={{
            transform: `rotate(${-rotation}deg)`,
            transformBox: "view-box",
            transformOrigin: `${(tx / 320) * 100}% ${(ty / 320) * 100}%`,
            transition: "transform 900ms cubic-bezier(.16,1,.3,1)"
          }}
        >
          {name}
        </text>
      </g>
    );
  });

  return (
    <svg className="wheel" viewBox="0 0 320 320" role="img" aria-label="Name rotation wheel">
      <circle cx="160" cy="160" r="151" fill="#fff" stroke="#dbe3ef" strokeWidth="5" />
      <g
        className="wheel-rotor"
        style={{
          transform: `rotate(${rotation}deg)`,
          transformOrigin: "160px 160px"
        }}
      >
        {slices}
      </g>
      <circle cx="160" cy="160" r="34" fill="#111827" stroke="#fff" strokeWidth="4" />
      <text x="160" y="165" fill="white" textAnchor="middle" fontSize="13" fontWeight="800">NEXT</text>
      <path d="M146 3 L174 3 L160 28 Z" fill="#fbbf24" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [names, setNames] = useState(STARTING_NAMES);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [draft, setDraft] = useState(STARTING_NAMES.join(", "));
  const [showSettings, setShowSettings] = useState(false);
  const [status, setStatus] = useState("Connecting…");
  const [busy, setBusy] = useState(false);
  const currentName = names[currentIndex] || names[0] || "—";

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) setUser(u);
      else {
        try { await signInGuest(); }
        catch (e) { setStatus(`Sign-in error: ${e.message}`); }
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsub = onValue(roomRef, async (snapshot) => {
      if (!snapshot.exists()) {
        await set(roomRef, {
          names: STARTING_NAMES,
          currentIndex: 0,
          updatedAt: Date.now()
        });
        return;
      }
      const data = snapshot.val();
      const safeNames = Array.isArray(data.names) && data.names.length
        ? data.names.filter(n => typeof n === "string" && n.trim()).slice(0, 20)
        : STARTING_NAMES;
      setNames(safeNames.length ? safeNames : STARTING_NAMES);
      setDraft((safeNames.length ? safeNames : STARTING_NAMES).join(", "));
      setCurrentIndex(Math.max(0, Math.min(Number(data.currentIndex) || 0, safeNames.length - 1)));
      setStatus("Live and synchronised");
    }, (error) => setStatus(`Database error: ${error.message}`));
    return unsub;
  }, [user]);

  async function nextName() {
    if (!user || busy || !names.length) return;
    setBusy(true);
    try {
      await runTransaction(roomRef, (data) => {
        if (!data) return data;
        const list = Array.isArray(data.names) && data.names.length ? data.names : STARTING_NAMES;
        data.currentIndex = ((Number(data.currentIndex) || 0) + 1) % list.length;
        data.updatedAt = Date.now();
        return data;
      });
    } catch (e) {
      setStatus(`Could not update: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function saveNames(e) {
    e.preventDefault();
    const updated = draft.split(",").map(n => n.trim()).filter(Boolean).slice(0, 20);
    if (!updated.length) {
      setStatus("Please enter at least one name.");
      return;
    }
    try {
      await runTransaction(roomRef, (data) => ({
        names: updated,
        currentIndex: Math.min(Number(data?.currentIndex) || 0, updated.length - 1),
        updatedAt: Date.now()
      }));
      setShowSettings(false);
      setStatus("Names updated for everyone");
    } catch (e) {
      setStatus(`Could not save names: ${e.message}`);
    }
  }

  const shareUrl = useMemo(() => window.location.href, []);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setStatus("Shared link copied");
    } catch {
      setStatus("Copy unavailable — copy the address from your browser.");
    }
  }

  return <main className="page">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">↻</span><span>Name Rotation Wheel</span></div>
      <button className="small-button" onClick={() => setShowSettings(v => !v)}>⚙ Settings</button>
    </header>

    <section className="panel">
      <p className="eyebrow">SHARED LIVE WHEEL</p>
      <h1>Who's next?</h1>
      <p className="subheading">Press the button to move one place clockwise. Everyone connected sees the same result.</p>

      <div className="wheel-wrap">
        <Wheel names={names} currentIndex={currentIndex} />
      </div>

      <div className="current-card">
        <span className="current-label">CURRENT NAME</span>
        <strong>{currentName}</strong>
        <span className="position">Position {currentIndex + 1} of {names.length}</span>
      </div>

      <button className="next-button" onClick={nextName} disabled={!user || busy}>
        {busy ? "Updating…" : "→  NEXT NAME"}
      </button>

      <div className="people">{names.map((n, i) =>
        <span className={`person ${i === currentIndex ? "active" : ""}`} key={`${n}-${i}`}>{n}</span>
      )}</div>
      <div className="status"><span className="live-dot" />{status}</div>
    </section>

    {showSettings && <section className="settings panel">
      <h2>Wheel settings</h2>
      <form onSubmit={saveNames}>
        <label htmlFor="names">Names (separate each name with a comma)</label>
        <textarea id="names" value={draft} onChange={e => setDraft(e.target.value)} rows="3" maxLength="500" />
        <p className="hint">Up to 20 names. Changes are shared with everyone using this link.</p>
        <div className="actions">
          <button className="small-button" type="button" onClick={() => setShowSettings(false)}>Cancel</button>
          <button className="save-button" type="submit">Save names</button>
        </div>
      </form>
    </section>}

    <footer>
      <button className="link-button" onClick={copyLink}>↗ Copy shared link</button>
      <span>Room: {roomId}</span>
    </footer>
    <p className="notice">Anyone with this shared link can operate the wheel and edit its names. Keep the link within your group.</p>
  </main>;
}