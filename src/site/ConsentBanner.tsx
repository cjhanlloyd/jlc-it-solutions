// Analytics consent for the Google tag (public/gtag.js). Shown until the visitor chooses; the footer's "Cookie settings"
// reopens it by dispatching OPEN_CONSENT. The choice is stored in localStorage as jlc_consent.
import React from 'react';
import { NavLink } from './NavLink';

export const OPEN_CONSENT = 'jlc:consent';
const KEY = 'jlc_consent';
// Same private routes public/gtag.js never measures
const PRIVATE = /^\/(checkin|c\/|manage|order\/)/;

const read = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };

export default function ConsentBanner() {
  const [open, setOpen] = React.useState(() => read() === null && !PRIVATE.test(window.location.pathname));
  React.useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_CONSENT, show);
    return () => window.removeEventListener(OPEN_CONSENT, show);
  }, []);

  const choose = (granted: boolean) => {
    try { localStorage.setItem(KEY, granted ? 'granted' : 'denied'); } catch { /* storage blocked: applies to this visit only */ }
    (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.('consent', 'update', { analytics_storage: granted ? 'granted' : 'denied' });
    setOpen(false);
  };

  if (!open) return null;
  const btn = 'min-h-11 rounded-full px-3 text-sm sm:px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';
  // One short line and two buttons, so it hides as little of the page as possible.
  return (
    <div role="region" aria-label="Cookie choices" className="fixed inset-x-0 bottom-0 z-50 p-2 sm:p-4">
      <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-card border border-gold-light bg-white px-3 py-2 text-ink shadow-card sm:gap-5 sm:px-5">
        <p className="min-w-0 flex-1 text-[13px] leading-snug sm:text-sm">
          Allow analytics cookies?{' '}
          <NavLink href="/privacy" className="font-semibold text-brand-700 underline underline-offset-4">Privacy</NavLink>
        </p>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => choose(false)} className={`${btn} border border-gold text-ink hover:bg-sand`}>Decline</button>
          <button type="button" onClick={() => choose(true)} className={`${btn} bg-brand-700 text-white hover:bg-brand-800`}>Accept</button>
        </div>
      </div>
    </div>
  );
}
