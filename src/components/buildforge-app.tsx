'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';

import { ModelViewer } from '@/components/model-viewer';
import type { Database } from '@/types/database';

type CompilationRow = Database['public']['Tables']['compilations']['Row'];
type ManifoldState = 'DRAFT' | 'COMPILING' | 'CHECKOUT_READY';

const SESSION_STORAGE_KEY = 'manifold_session_id';
const POLL_INTERVAL_MS = 2500;
const MANIFOLD_PRICE_USD = 61;

const scaleOptions = [
  { label: 'Tabletop 28mm', value: 28 },
  { label: 'Mini desk figure', value: 54 },
  { label: '6 inch collectible', value: 152 },
];

export function BuildForgeApp() {
  const [sessionId] = useState(createAnonymousSessionId);
  const [prompt, setPrompt] = useState('');
  const [scaleMm, setScaleMm] = useState(28);
  const [finish] = useState('RAW');
  const [compilationId, setCompilationId] = useState<string | null>(null);
  const [compilation, setCompilation] = useState<CompilationRow | null>(null);
  const [state, setState] = useState<ManifoldState>('DRAFT');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [isCheckingOut, setIsCheckingOut] = useState(false);

  const draftHasContent = Boolean(prompt.trim());
  const displayName = useMemo(() => deriveFigureName(prompt), [prompt]);
  const details = useMemo(() => extractFigureDetails(prompt), [prompt]);
  const modelUrl = compilation?.glb_url || compilation?.stl_url || null;
  const isCompiling = state === 'COMPILING';
  const isReady = state === 'CHECKOUT_READY';

  useEffect(() => {
    if (state !== 'COMPILING' || !compilationId) return;

    let isCancelled = false;
    async function pollCompilation() {
      try {
        const response = await fetch(`/api/compilation/${compilationId}`, { cache: 'no-store' });
        const body = await response.json();
        if (isCancelled) return;

        if (!response.ok) {
          setErrors([body.error || 'Could not check compilation status.']);
          return;
        }

        const nextCompilation = body as CompilationRow;
        setCompilation(nextCompilation);

        if (nextCompilation.status === 'CHECKOUT_READY') {
          setState('CHECKOUT_READY');
          setErrors([]);
        } else if (nextCompilation.status === 'FAILED') {
          setState('DRAFT');
          setErrors(['Compilation failed. Adjust the prompt and manifest again.']);
        }
      } catch {
        if (!isCancelled) setErrors(['Could not reach the compilation status endpoint.']);
      }
    }

    pollCompilation();
    const intervalId = window.setInterval(pollCompilation, POLL_INTERVAL_MS);

    return () => {
      isCancelled = true;
      window.clearInterval(intervalId);
    };
  }, [compilationId, state]);

  async function submitManifold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (state === 'CHECKOUT_READY') {
      await startCheckout();
      return;
    }

    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      setErrors(['Manifest needs a prompt.']);
      return;
    }
    if (!sessionId) {
      setErrors(['Anonymous session is still initializing. Try again in a moment.']);
      return;
    }

    setState('COMPILING');
    setCompilation(null);
    setCompilationId(null);
    setEmail('');
    setErrors([]);

    try {
      const response = await fetch('/api/compile', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmedPrompt,
          scale_mm: scaleMm,
          finish,
          session_id: sessionId,
        }),
      });
      const body = await response.json();

      if (!response.ok) {
        throw new Error(body.error || 'Could not start compilation.');
      }

      setCompilationId(body.compilation_id);
    } catch (error) {
      setState('DRAFT');
      setErrors([error instanceof Error ? error.message : 'Could not start compilation.']);
    }
  }

  async function startCheckout() {
    if (!compilation || !email.includes('@')) {
      setErrors(['Add an email so Stripe can authorize production.']);
      return;
    }

    setIsCheckingOut(true);
    setErrors([]);

    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          compilation_id: compilation.id,
          customer_email: email,
        }),
      });
      const body = await response.json();

      if (!response.ok || !body.url) {
        throw new Error(body.error || 'Could not create checkout session.');
      }

      window.location.href = body.url;
    } catch (error) {
      setIsCheckingOut(false);
      setErrors([error instanceof Error ? error.message : 'Could not create checkout session.']);
    }
  }

  function startNewFigure() {
    setPrompt('');
    setCompilation(null);
    setCompilationId(null);
    setEmail('');
    setErrors([]);
    setState('DRAFT');
  }

  return (
    <main className="forge-shell forge-shell-simple manifold-shell">
      <header className="forge-topbar forge-appbar">
        <button type="button" onClick={startNewFigure} className="forge-brand-button">
          <span className="forge-kicker">Manifold</span>
          <strong>Thought to atom</strong>
        </button>
        <nav className="forge-view-tabs" aria-label="Compile steps">
          <button type="button" className={state === 'DRAFT' ? 'forge-view-active' : ''}>
            Manifest
          </button>
          <button type="button" className={state !== 'DRAFT' ? 'forge-view-active' : ''}>
            Compile
          </button>
        </nav>
        <button
          type="button"
          onClick={startNewFigure}
          className="forge-library-button manifold-avatar"
          aria-label="Start a new anonymous manifold"
          title="New manifold"
        >
          +
        </button>
      </header>

      {errors.length > 0 ? <div className="forge-global-error">{errors.join(' ')}</div> : null}

      <section className="forge-tunnel manifold-create">
        <aside className="forge-panel forge-panel-form forge-tunnel-form manifold-prompt-panel">
          <PanelTitle eyebrow="Manifold" title="Geometry is destiny." />
          <form className="forge-form" onSubmit={submitManifold}>
            <label className="manifold-command">
              <span>_</span>
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="Manifest something."
                className="forge-input forge-textarea forge-big-textarea manifold-input"
                disabled={state !== 'DRAFT'}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
            </label>

            <div className="forge-scale-choice manifold-scale-choice" aria-label="Object scale">
              {scaleOptions.map((scale) => (
                <button
                  key={scale.value}
                  type="button"
                  onClick={() => setScaleMm(scale.value)}
                  disabled={state !== 'DRAFT'}
                  className={scaleMm === scale.value ? 'forge-scale-active' : ''}
                >
                  {scale.label}
                </button>
              ))}
            </div>

            {isReady ? (
              <label className="forge-field manifold-production-form">
                <span>Email for checkout and tracking</span>
                <input
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="forge-input"
                />
              </label>
            ) : null}

            <button
              disabled={isCompiling || isCheckingOut}
              className={`forge-primary forge-big-button manifold-compile-button ${isCompiling ? 'manifold-scan-active' : ''}`}
            >
              {getActionLabel(state, isCheckingOut)}
            </button>
          </form>
        </aside>

        <section className="forge-panel forge-concept-stage manifold-plinth-room">
          <div className="forge-concept-head">
            <PanelTitle
              eyebrow={isReady ? 'Hologram' : isCompiling ? 'Compiler' : 'Void'}
              title={displayName || 'Awaiting thoughtform'}
            />
            <StatusPill label="Status" value={stateLabel(state)} />
          </div>

          <div className="forge-concept-canvas">
            {isReady && modelUrl ? (
              <ModelViewer key={`${compilation?.id}:${modelUrl}`} modelUrl={modelUrl} label="Generated figure GLB preview" />
            ) : (
              <div className="forge-plinth-preview">
                <div className={`forge-silhouette ${isCompiling ? 'manifold-scan-active' : ''}`} />
                <span>{isCompiling ? 'ATOMIZING' : draftHasContent ? 'Press MANIFEST' : '[_]'}</span>
              </div>
            )}
          </div>

          <div className="forge-magic-actions">
            <div className="manifold-telemetry">
              <span>CONFIDENCE: {draftHasContent || compilation ? '99.1%' : '--'}</span>
              <span>ESTIMATED MASS: {estimateMassGrams(scaleMm)}g</span>
            </div>
            <div className="forge-pill-row" aria-label="Detected figure details">
              {details.map((pill) => (
                <span key={pill}>{pill}</span>
              ))}
            </div>
          </div>
        </section>
      </section>
    </main>
  );
}

function createAnonymousSessionId(): string {
  if (typeof window === 'undefined') return '';

  const existingSessionId = window.localStorage.getItem(SESSION_STORAGE_KEY);
  if (existingSessionId) return existingSessionId;

  const nextSessionId = crypto.randomUUID();
  window.localStorage.setItem(SESSION_STORAGE_KEY, nextSessionId);
  return nextSessionId;
}

function getActionLabel(state: ManifoldState, isCheckingOut: boolean): string {
  if (state === 'COMPILING') return '[ ATOMIZING BITS... ]';
  if (state === 'CHECKOUT_READY') {
    return isCheckingOut ? '[ REDIRECTING TO STRIPE... ]' : `[ AUTHORIZE PRODUCTION — $${MANIFOLD_PRICE_USD} ]`;
  }
  return `[ MANIFEST — $${MANIFOLD_PRICE_USD} ]`;
}

function stateLabel(state: ManifoldState): string {
  const labels: Record<ManifoldState, string> = {
    DRAFT: 'Draft',
    COMPILING: 'Compiling',
    CHECKOUT_READY: 'Checkout ready',
  };
  return labels[state];
}

function deriveFigureName(prompt: string): string {
  const words = prompt
    .trim()
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .split(/\s+/)
    .filter((word) => !['a', 'an', 'the', 'with', 'and', 'of', 'in'].includes(word.toLowerCase()))
    .slice(0, 4);
  return words.length > 0 ? words.map((word) => word[0]?.toUpperCase() + word.slice(1)).join(' ') : '';
}

function estimateMassGrams(scaleMm: number): string {
  const mass = scaleMm <= 28 ? 14.8 : scaleMm <= 54 ? 32.4 : 86.1;
  return mass.toFixed(1);
}

function extractFigureDetails(prompt: string): string[] {
  const text = prompt.toLowerCase();
  const accessory =
    ['staff', 'sword', 'blade', 'key', 'satchel', 'backpack', 'visor', 'poncho', 'cape', 'shield', 'pistol', 'rifle'].find(
      (item) => text.includes(item)
    ) || 'signature accessory';
  const pose = text.includes('running')
    ? 'running action pose'
    : text.includes('jump') || text.includes('leap')
      ? 'mid-air action pose'
      : text.includes('sitting')
        ? 'seated display pose'
        : text.includes('confident') || text.includes('hero')
          ? 'confident hero stance'
          : 'standing display pose';
  const base = text.includes('rock') || text.includes('ruin') ? 'rocky display base' : 'simple display base';

  return [`Pose: ${pose}`, `Accessory: ${accessory}`, `Base: ${base}`];
}

function PanelTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="forge-panel-title">
      <span>{eyebrow}</span>
      <h2>{title}</h2>
    </div>
  );
}

function StatusPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="forge-status-pill">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
