// Flash Sale's scratch-to-reveal offer. Canvas and pointer code run only in effects and handlers, so the server render is plain markup.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { PromoView } from './PromoParts';

export const offerText = (d: PromoView): { big: string; small: string } =>
  d.bestDeal ? { big: `Up to ${d.bestDeal.percentOff}% off`, small: d.bestDeal.name }
    : d.hasPromoCode && d.promoPercent ? { big: `${d.promoPercent}% off`, small: 'Enter your code at checkout' }
    : { big: d.headline, small: d.businessName };

// Paint the coating once the canvas has a size, and again when that size changes (e.g. a hidden preview shown); never over a revealed or same-size card.
export const needsPaint = (last: { w: number; h: number } | null, w: number, h: number, revealed: boolean) =>
  !revealed && w > 0 && h > 0 && (!last || last.w !== w || last.h !== h);

export default function ScratchCard({ d, startRevealed = false }: { d: PromoView; startRevealed?: boolean }) {
  const [revealed, setRevealed] = useState(startRevealed);
  const [gone, setGone] = useState(false); // removed once the fade ends (at once under reduced motion)
  const canvas = useRef<HTMLCanvasElement>(null);
  const moves = useRef(0);
  const down = useRef(false);
  const offer = useRef<HTMLDivElement>(null);
  const byButton = useRef(false);

  const revealedNow = useRef(revealed);
  revealedNow.current = revealed;
  useEffect(() => {
    const c = canvas.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    let last: { w: number; h: number } | null = null;
    const paint = () => {
      const w = c.offsetWidth, h = c.offsetHeight;
      if (!needsPaint(last, w, h, revealedNow.current)) return;
      last = { w, h };
      const k = devicePixelRatio || 1;
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      const cs = getComputedStyle(c);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = cs.color; ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = cs.getPropertyValue('--bg') || '#fff'; ctx.font = `700 ${18 * k}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('Scratch here', c.width / 2, c.height / 2 + 6 * k);
    };
    paint();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (revealed && byButton.current) offer.current?.focus(); // the button is gone, so keep keyboard focus on the offer
    if (revealed && matchMedia('(prefers-reduced-motion: reduce)').matches) setGone(true);
  }, [revealed]);

  if (d.ended) return null;
  const { big, small } = offerText(d);

  const scratch = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, ctx = c.getContext('2d');
    if (!down.current || !ctx) return;
    const r = c.getBoundingClientRect();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.arc((e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height, 22 * c.width / r.width, 0, 7); ctx.fill();
    if (++moves.current % 8) return;
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    let clear = 0;
    for (let i = 3; i < px.length; i += 16) if (!px[i]) clear++;
    if (clear * 16 >= px.length / 2) setRevealed(true);
  };

  return (
    <section id="claim" className="fs-claim" aria-label="Your offer">
      <div className="fs-card">
        <div ref={offer} className="fs-offer" tabIndex={-1} aria-hidden={!revealed}><strong>{big}</strong><span>{small}</span></div>
        {!gone && <canvas ref={canvas} className={`fs-canvas${revealed ? ' fs-canvas-off' : ''}`} aria-hidden="true"
          onPointerDown={(e) => { down.current = true; e.currentTarget.setPointerCapture(e.pointerId); scratch(e); }}
          onPointerMove={scratch} onPointerUp={() => { down.current = false; }} onPointerCancel={() => { down.current = false; }}
          onTransitionEnd={() => setGone(true)} />}
      </div>
      <p className="inv-sr" role="status">{revealed ? `${big}. ${small}` : ''}</p>
      {!revealed && <button type="button" className="btn" onClick={() => { byButton.current = true; setRevealed(true); }}>Reveal offer</button>}
    </section>
  );
}
