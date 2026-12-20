// Page motion: sections rise in as the guest scrolls. Content is only hidden after JS has marked it (data-reveal), never otherwise.
import { useEffect, type RefObject } from 'react';

// Which sections show at once: all of them without motion or an observer, else only those already on screen.
export function revealPlan(sections: Element[], env: { reducedMotion: boolean; hasObserver: boolean }, inView: (el: Element) => boolean = () => false): boolean[] {
  return sections.map((s) => env.reducedMotion || !env.hasObserver || inView(s));
}

// Sections hold the shop and nested cards in some layouts: reveal outer sections only, and never the promo shop.
const pick = (root: HTMLElement) => [...root.querySelectorAll('section')].filter((s) => s.id !== 'shop' && !s.parentElement?.closest('section'));

export function useReveal(root: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    const el = root.current;
    if (!el || !enabled) return;
    const env = { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, hasObserver: typeof IntersectionObserver === 'function' };
    if (env.reducedMotion || !env.hasObserver) return; // everything stays visible and still
    const sections = pick(el);
    const shown = revealPlan(sections, env, (s) => s.getBoundingClientRect().top < innerHeight);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === el) el.toggleAttribute('data-paused', !e.isIntersecting); // ambient layers pause when the page is off screen
        else if (e.isIntersecting) { e.target.setAttribute('data-in', ''); io.unobserve(e.target); }
      }
    }, { threshold: 0.15 });
    io.observe(el);
    sections.forEach((s, i) => {
      s.setAttribute('data-reveal', '');
      if (shown[i]) s.setAttribute('data-in', ''); else io.observe(s);
    });
    return () => { io.disconnect(); el.removeAttribute('data-paused'); sections.forEach((s) => { s.removeAttribute('data-reveal'); s.removeAttribute('data-in'); }); };
  }, [root, enabled]);
}
