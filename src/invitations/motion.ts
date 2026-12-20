// Page motion: sections rise in as the guest scrolls. Content is only hidden after JS has marked it (data-reveal), never otherwise.
import { useEffect, type RefObject } from 'react';

// Which sections show at once: all of them without motion or an observer, else only those already on screen.
export function revealPlan(sections: Element[], env: { reducedMotion: boolean; hasObserver: boolean }, inView: (el: Element) => boolean = () => false): boolean[] {
  return sections.map((s) => env.reducedMotion || !env.hasObserver || inView(s));
}

// A section shows once its top is inside the upper 85% of the screen, however tall it is (a ratio threshold never fires for sections taller than ~6 screens), or once it is fully on screen (a short last section on a tall screen never gets its top above the 85% line).
export const REVEAL_MARGIN = '0px 0px -15% 0px';
export const inReveal = (r: { top: number; bottom?: number }, viewportHeight: number) => r.top < viewportHeight * 0.85 || (r.bottom !== undefined && r.bottom <= viewportHeight);

// Sections hold the shop and nested cards in some layouts: reveal outer sections only, and never the promo shop.
const pick = (root: HTMLElement) => [...root.querySelectorAll('section')].filter((s) => s.id !== 'shop' && !s.parentElement?.closest('section'));

export function useReveal(root: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    const el = root.current;
    if (!el || !enabled) return;
    const env = { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, hasObserver: typeof IntersectionObserver === 'function' };
    if (env.reducedMotion || !env.hasObserver) return; // everything stays visible and still
    const sections = pick(el);
    const shown = revealPlan(sections, env, (s) => inReveal(s.getBoundingClientRect(), innerHeight));
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === el) el.toggleAttribute('data-paused', !e.isIntersecting); // ambient layers pause when the page is off screen
        else if (e.isIntersecting) { e.target.setAttribute('data-in', ''); io.unobserve(e.target); full.unobserve(e.target); }
      }
    }, { rootMargin: REVEAL_MARGIN });
    // Fully on screen with no margin: reveals short sections the 85% line never reaches
    const full = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.setAttribute('data-in', ''); io.unobserve(e.target); full.unobserve(e.target); }
    }, { threshold: 1 });
    io.observe(el);
    sections.forEach((s, i) => {
      s.setAttribute('data-reveal', '');
      if (shown[i]) s.setAttribute('data-in', ''); else { io.observe(s); full.observe(s); }
    });
    return () => { io.disconnect(); full.disconnect(); el.removeAttribute('data-paused'); sections.forEach((s) => { s.removeAttribute('data-reveal'); s.removeAttribute('data-in'); }); };
  }, [root, enabled]);
}
