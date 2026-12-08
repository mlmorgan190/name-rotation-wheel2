import { useEffect, useMemo, useRef, useState } from 'react';
import { onValue, ref, runTransaction } from 'firebase/database';
import { db, signInGuest } from './firebase.js';

const DEFAULT_NAMES = ['Richard', 'Dylan', 'Kieran', 'Matt'];
const COLORS = ['#3B82F6', '#A855F7', '#EAB308', '#22C55E'];
const COLOR_BY_NAME = { Richard: '#3B82F6', Dylan: '#A855F7', Kieran: '#EAB308', Matt: '#22C55E' };
const colorFor = (name, index) => COLOR_BY_NAME[name] || COLORS[index % COLORS.length];

function roomFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || 'main').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'main';
}

const positiveModulo = (value, divisor) => ((value % divisor) + divisor) % divisor;

export default function App() {
  const room = useMemo(roomFromUrl, []);
  const [wheel, setWheel] = useState({ names: DEFAULT_NAMES, currentIndex: 0 });
  const [draftNames, setDraftNames] = useState(DEFAULT_NAMES);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [error, setError] = useState('');
  const [rotation, setRotation] = useState(0);
  const rotationRef = useRef(0);
  const positionedRef = useRef(false);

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
          // Put the four standard names in the requested order while keeping
          // the same person selected after the one-time shared-data migration.
          const existingNames = Array.isArray(current.names) ? current.names : [];
          const standardSet = [...existingNames].sort().join('|') === [...DEFAULT_NAMES].sort().join('|');
          if (standardSet) {
            const oldIndex = Number.isInteger(current.currentIndex) ? current.currentIndex : 0;
            const selectedName = existingNames[positiveModulo(oldIndex, existingNames.length)];
            return { ...current, names: DEFAULT_NAMES, currentIndex: DEFAULT_NAMES.indexOf(selectedName) };
          }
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
          setWheel({ names: safeNames, currentIndex: positiveModulo(index, safeNames.length) });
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

  // The database index is the shared source of truth. Every connected browser
  // animates to the same selected segment when Firebase broadcasts a change.
  useEffect(() => {
    if (!ready || !wheel.names.length) return;
    const segment = 360 / wheel.names.length;
    const alignedRotation = -((wheel.currentIndex + 0.5) * segment);

    if (!positionedRef.current) {
      positionedRef.current = true;
      rotationRef.current = alignedRotation;
      setRotation(alignedRotation);
      return;
    }

    const clockwiseCorrection = positiveModulo(alignedRotation - rotationRef.current, 360);
    const nextRotation = rotationRef.current + 720 + clockwiseCorrection;
    rotationRef.current = nextRotation;
    setSpinning(true);
    setRotation(nextRotation);
  }, [ready, wheel.currentIndex, wheel.names.length]);

  async function nextName() {
    if (busy || !ready || error) return;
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
        <p className="intro">The wheel spins clockwise to the next person. Everyone sharing this room sees the same result.</p>

        {!ready && <div className="status">Connecting to shared wheel…</div>}
        {ready && !error && <div className="status online"><span /> Connected · changes sync live</div>}
        {error && <div className="error" role="alert">{error}</div>}

        <div className="wheel-stage">
          <div className="pointer" aria-hidden="true"><span /></div>
          <div
            className={`wheel ${spinning ? 'is-spinning' : ''}`}
            style={{
              background: `conic-gradient(${wheel.names.map((_, i) => `${colorFor(wheel.names[i], i)} ${i * segment}deg ${(i + 1) * segment}deg`).join(', ')})`,
              transform: `rotate(${rotation}deg)`
            }}
            onTransitionEnd={() => setSpinning(false)}
            aria-label={`Wheel showing ${wheel.names.join(', ')}`}
          >
            {wheel.names.map((name, i) => {
              const angle = i * segment + segment / 2;
              return (
                <div
                  className="wheel-label"
                  key={`${name}-${i}`}
                  style={{ transform: `rotate(${angle}deg) translateY(-112px) rotate(-${angle}deg)` }}
                >
                  {name}
                </div>
              );
            })}
          </div>
          <div className="wheel-hub" aria-hidden="true"><span>NOW UP</span><strong>{currentName}</strong></div>
        </div>

        <div className="current-card">
          <span>CURRENT PERSON</span>
          <strong>{currentName}</strong>
          <small>{wheel.currentIndex + 1} of {wheel.names.length}</small>
        </div>
        <button className="next-button" onClick={nextName} disabled={!ready || busy || !!error}>
          {busy ? 'Updating…' : spinning ? 'Wheel spinning…' : 'Spin to next name'}
        </button>

        <form className="editor" onSubmit={saveNames}>
          <h2>Edit shared names</h2>
          <p>Changes are shared with everyone using this room link.</p>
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
