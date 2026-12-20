// The opening over the guest page, for every design: the design's own scene (a plain backdrop until it loads), Skip, and a 4 s cap.
// Invitations open on a tap (that tap starts the music, per mobile autoplay rules); promo pages play on their own.
import { Component, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Card } from '../../../shared/occasions/card';
import type { InvitationStyle } from '../../../shared/invitation-style';
import type { LayoutKey } from '../layouts';
import { schemeVars, type Scheme } from '../parts';
import Words from './Words';
import { SCENES, monogram, type SceneModule, type ScenePhase, type SceneProps } from '.';
import './stage.css';

// Only if a scene fails to load or crashes: the card text, still. Never another design's animation.
export const Fallback = ({ card, greeting }: SceneProps) => <Words card={card} greeting={greeting} />;
const FALLBACK_SCENE: SceneModule = { default: Fallback, ms: 0 };
type Mode = 'tap' | 'auto';
const MAX_MS: Record<Mode, number> = { tap: 2200, auto: 1800 };

export function openingPlan({ mode, reducedMotion, sceneMs }: { mode: Mode; reducedMotion: boolean; sceneMs: number }) {
  return { waitForTap: mode === 'tap', playMs: reducedMotion ? 0 : Math.min(sceneMs, MAX_MS[mode]), capMs: 4000, fadeMs: reducedMotion ? 200 : 300 };
}

// A missing entry, a failed chunk or a module without a component all fall back to the still text, so the stage never blanks.
export const loadScene = (key: string, scenes: Partial<Record<string, () => Promise<SceneModule>>> = SCENES): Promise<SceneModule> =>
  Promise.resolve().then(() => scenes[key]?.()).then((m) => (m?.default ? m : FALLBACK_SCENE), () => FALLBACK_SCENE);

// onOpen at most once and only on a tap in tap mode; onDone exactly once, whichever of play end, Skip or the cap comes first.
export function openingControl(mode: Mode, onOpen: () => void, onDone: () => void, play: () => void) {
  let opened = false, done = false;
  const tapped = () => { if (mode !== 'tap' || opened) return false; opened = true; onOpen(); return true; };
  const finish = () => { if (!done) { done = true; onDone(); } };
  return {
    open: () => { if (!done && tapped()) play(); },
    // Skipping before opening is still the tap that lets the guest in, so it starts the music too
    skip: () => { if (!done) tapped(); finish(); },
    finish,
  };
}

// A scene that throws while rendering shows the still text instead of taking the page down with it.
class SceneBoundary extends Component {
  declare props: { fallback: ReactNode; children: ReactNode };
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

type Props = { layoutKey: LayoutKey; card: Card; scheme: Scheme; style: InvitationStyle; cover?: string; age?: number; greeting?: string;
  mode: Mode; onOpen: () => void; onDone: () => void };

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function OpeningStage({ layoutKey, card, scheme, style, cover, age, greeting, mode, onOpen, onDone }: Props) {
  const [scene, setScene] = useState<SceneModule | null>(null);
  const [phase, setPhase] = useState<ScenePhase>('closed');
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const start = () => { started.current = true; setPhase('opening'); };
  const [control] = useState(() => openingControl(mode, onOpen, () => { setGone(true); onDone(); }, start));

  // Nothing animates until the design's own scene is here: a tap opens it, auto mode starts it (the cap below covers a slow load)
  useEffect(() => {
    let live = true, t = 0;
    loadScene(layoutKey).then((s) => {
      if (!live || started.current) return;
      setScene(s);
      if (mode === 'auto') t = window.setTimeout(start, 50); // let the closed frame paint first
    });
    const cap = mode === 'auto' ? window.setTimeout(control.finish, 4000) : 0;
    return () => { live = false; clearTimeout(t); clearTimeout(cap); };
  }, [layoutKey, mode, control]);

  useEffect(() => {
    if (phase !== 'opening') return;
    const plan = openingPlan({ mode, reducedMotion: reduced(), sceneMs: scene?.ms ?? 0 });
    const t = [window.setTimeout(() => setFading(true), plan.playMs), window.setTimeout(control.finish, plan.playMs + plan.fadeMs), window.setTimeout(control.finish, plan.capMs)];
    return () => t.forEach(clearTimeout);
  }, [phase, mode, control, scene]);

  useEffect(() => {
    if (gone) return;
    root.current?.querySelector<HTMLButtonElement>('.opening-open, .opening-skip')?.focus();
  }, [gone, scene]);

  useEffect(() => {
    if (gone) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, [gone]);

  if (gone) return null;
  // Focus stays inside the dialog: Tab cycles its buttons (the page behind is inert while the stage is up)
  const keepFocus = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const b = Array.from(e.currentTarget.querySelectorAll('button') as NodeListOf<HTMLButtonElement>);
    b[(b.indexOf(document.activeElement as HTMLButtonElement) + (e.shiftKey ? -1 : 1) + b.length) % b.length]?.focus();
  };
  const props: SceneProps = { card, scheme, style, cover, initials: monogram(card.headline), age, greeting, phase };
  const Scene = scene?.default;

  return (
    <div ref={root} className={`inv opening-stage${fading ? ' is-done' : ''}`} data-phase={phase} style={schemeVars(scheme)}
      role="dialog" aria-modal="true" aria-label={card.headline || 'You are invited'} onKeyDown={keepFocus}
      onClick={() => { if (mode === 'auto' || phase === 'opening') control.skip(); }}>
      {Scene && <SceneBoundary fallback={<Fallback {...props} />}><Scene {...props} /></SceneBoundary>}
      {mode === 'tap' && Scene && <button type="button" className="btn btn-solid opening-open" onClick={control.open}>Open invitation</button>}
      <button type="button" className="btn opening-skip" onClick={control.skip}>Skip</button>
    </div>
  );
}
