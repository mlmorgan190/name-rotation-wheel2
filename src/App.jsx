import { useEffect, useMemo, useState } from 'react';
import { onValue, ref, runTransaction } from 'firebase/database';
import { db, signInGuest } from './firebase.js';

const DEFAULT_NAMES = ['Matt', 'Richard', 'Kieran', 'Dylan'];

function roomFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || 'main').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'main';
}

export default function App() {
  const room = useMemo(roomFromUrl, []);
  const [wheel, setWheel] = useState({ names: DEFAULT_NAMES, currentIndex: 0 });
  const [draftNames, setDraftNames] = useState(DEFAULT_NAMES);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let unsubscribe = () => {};
    let cancelled = false;

    async function connect() {
      try {
        await signInGuest();
        if (cancelled) return;
        const roomRef = ref(db, `rooms/${room}`);
        await runTransaction(roomRef, current => {
          if (current === null) return { names: DEFAULT_NAMES, currentIndex: 0 };
          return current;
        });
        if (cancelled) return;
        unsubscribe = onValue(roomRef, snapshot => {
          const value = snapshot.val() || {};
          const names = Array.isArray(value.names) && value.names.length
            ? value.names.map(name => String(name ?? '').trim()).filter(Boolean)
            : DEFAULT_NAMES;
          const safeNames = names.length ? names : DEFAULT_NAMES;
          const index = Number.isInteger(value.currentIndex) ? value.currentIndex : 0;
          setWheel({ names: safeNames, currentIndex: ((index % safeNames.length) + safeNames.length) % safeNames.length });
          setDraftNames(safeNames);
          setReady(true);
          setError('');
        }, err => {
          setError(`Database error: ${err.message}`);
          setReady(true);
        });
      } catch (err) {
        setError(`Could not connect to Firebase: ${err.message}. Check Anonymous Authentication and Realtime Database rules.`);
        setReady(true);
      }
    }

    connect();
    return () => { cancelled = true; unsubscribe(); };
  }, [room]);

  async function nextName() {
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    try {
      await runTransaction(ref(db, `rooms/${room}`), current => {
        const names = Array.isArray(current?.names) && current.names.length ? current.names : DEFAULT_NAMES;
        const index = Number.isInteger(current?.currentIndex) ? current.currentIndex : 0;
        return { ...current, names, currentIndex: (index + 1) % names.length };
      });
    } catch (err) {
      setError(`Couldn't advance the wheel: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function saveNames(event) {
    event.preventDefault();
    const names = draftNames.map(name => name.trim()).filter(Boolean);
    if (names.length < 2) {
      setError('Please enter at least two names.');
      return;
    }
    try {
      await runTransaction(ref(db, `rooms/${room}`), current => ({
        ...(current || {}),
        names,
        currentIndex: (Number.isInteger(current?.currentIndex) ? current.currentIndex : 0) % names.length
      }));
      setError('');
    } catch (err) {
      setError(`Couldn't save names: ${err.message}`);
    }
  }

  const currentName = wheel.names[wheel.currentIndex] || '—';
  const segment = 360 / wheel.names.length;

  return (
    <main className="page">
      <section className="app-shell">
        <div className="eyebrow">SHARED GROUP WHEEL · ROOM: {room}</div>
        <h1>Name Rotation Wheel</h1>
        <p className="intro">Everyone using this link sees the same wheel. Press the button to move clockwise to the next name.</p>

        {!ready && <div className="status">Connecting to shared wheel…</div>}
        {ready && !error && <div className="status online"><span /> Connected · changes sync live</div>}
        {error && <div className="error" role="alert">{error}</div>}

        <div className="wheel-wrap">
          <div className="pointer" aria-hidden="true" />
          <div className="wheel" style={{ background: `conic-gradient(${wheel.names.map((_, i) => {
            const colors = ['#dbeafe', '#fce7f3', '#dcfce7', '#fef3c7', '#ede9fe', '#cffafe'];
            return `${colors[i % colors.length]} ${i * segment}deg ${(i + 1) * segment}deg`;
          }).join(', ')})` }}>
            {wheel.names.map((name, i) => (
              <div className="wheel-label" key={`${name}-${i}`} style={{ transform: `rotate(${i * segment + segment / 2}deg) translateY(-118px) rotate(-${i * segment + segment / 2}deg)` }}>
                {name}
              </div>
            ))}
            <div className="wheel-center"><span>UP NEXT</span><strong>{currentName}</strong></div>
          </div>
        </div>

        <div className="current-card">
          <span>CURRENT NAME</span>
          <strong>{currentName}</strong>
          <small>{wheel.currentIndex + 1} of {wheel.names.length}</small>
        </div>
        <button className="next-button" onClick={nextName} disabled={!ready || busy}>
          {busy ? 'Updating…' : 'Next name →'}
        </button>

        <form className="editor" onSubmit={saveNames}>
          <h2>Edit shared names</h2>
          <p>Anyone with this link can update the names for everyone.</p>
          <div className="name-inputs">
            {draftNames.map((name, i) => (
              <label key={i}>Name {i + 1}
                <input value={name} onChange={e => setDraftNames(old => old.map((v, j) => j === i ? e.target.value : v))} />
              </label>
            ))}
          </div>
          <button className="save-button" type="submit" disabled={!ready}>Save names for everyone</button>
        </form>
        <footer>Share this page URL with the group · All users must use the same room link.</footer>
      </section>
    </main>
  );
}
