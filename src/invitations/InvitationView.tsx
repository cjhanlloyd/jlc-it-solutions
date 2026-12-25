// Renders an invitation in its chosen layout. The countdown, map links and photos live in ./parts and are placed by each layout.
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { InvitationStyle } from '../../shared/invitation-style';
import { shownVenues } from '../../shared/invitation-fields';
import type { EventData } from './event-view';
import { LAYOUTS, type LayoutKey } from './layouts';
import { useStyleFonts, type Scheme } from './parts';
import { effectiveScheme } from './style-render';
import './invitations.css';
import './motion.css';

// style.cover.photo must already be an index into photos (see resolveCoverIndex for stored keys).
type Props = { layoutKey: string; scheme: Scheme; details: any; photos: string[]; style?: InvitationStyle | null; rsvpSlot?: ReactNode; giftQr?: string; events?: EventData; tier?: 'standard' | 'premium' };

// Premium hero tilt: --tilt-x / --tilt-y (-1 to 1) follow the pointer on desktop and the phone's angle where the browser
// gives it without asking. Layouts use them in CSS under [data-tier="premium"]; reduce motion keeps them at 0.
export function useTilt(root: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = root.current;
    if (!el || !on || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0, x = 0, y = 0;
    const set = (nx: number, ny: number) => {
      // Only while the top of the page is in view, and only for a real change: hand shake and reading below stay free.
      if (el.getBoundingClientRect().top < -innerHeight) return;
      nx = Math.max(-1, Math.min(1, nx)); ny = Math.max(-1, Math.min(1, ny));
      if (Math.abs(nx - x) < 0.02 && Math.abs(ny - y) < 0.02) return;
      x = nx; y = ny;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; el.style.setProperty('--tilt-x', x.toFixed(3)); el.style.setProperty('--tilt-y', y.toFixed(3)); });
    };
    const onMove = (e: PointerEvent) => { if (e.pointerType === 'mouse') set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); };
    const onTurn = (e: DeviceOrientationEvent) => { if (e.gamma == null || e.beta == null) return; const a = screen.orientation?.angle ?? 0; const s = a === 90 ? 1 : -1; if (a % 180) set(e.beta / 30 * s, -e.gamma / 30 * s); else set(e.gamma / 30, (e.beta - 45) / 30); };
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('deviceorientation', onTurn, { passive: true });
    return () => { removeEventListener('pointermove', onMove); removeEventListener('deviceorientation', onTurn); cancelAnimationFrame(frame); };
  }, [root, on]);
}

export default function InvitationView({ layoutKey, scheme, style, details, tier, ...rest }: Props) {
  const s = style ?? {};
  useStyleFonts(s);
  const root = useRef<HTMLDivElement>(null);
  useTilt(root, tier === 'premium');
  // Unknown keys get a placeholder instead of feeding details to a layout of another occasion.
  if (!Object.prototype.hasOwnProperty.call(LAYOUTS, layoutKey)) return <p className="p-10 text-center text-sm text-slate-500">Preview available soon</p>;
  const Layout = LAYOUTS[layoutKey as LayoutKey];
  return <div ref={root} className="inv-root" data-tier={tier ?? 'standard'}><Layout scheme={effectiveScheme(scheme, s)} style={s} details={details && shownVenues(details)} {...rest} /></div>;
}
