// A product's detail sheet: swipeable photo gallery, full description, price and the quantity stepper.
import { useEffect, useRef, useState } from 'react';
import type { ShopItem } from '../../shared/promo-samples.ts';
import { Price, Stepper } from './Shop';

const TAG = { new: 'New', bestseller: 'Bestseller', limited: 'Limited' } as const;
type Props = { item: ShopItem & { photos: string[] }; qty: number; onQty: (n: number) => void; onClose: () => void; orderingOpen: boolean };

export default function ProductSheet({ item, qty, onQty, onClose, orderingOpen }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const n = item.photos.length;
  useEffect(() => {
    dialog.current?.showModal(); // modal: traps focus, Escape closes, focus returns to the card that opened it
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  const go = (i: number) => { const el = strip.current; if (el) el.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * el.clientWidth }); };
  return (
    <dialog ref={dialog} role="dialog" aria-modal="true" aria-labelledby="pr-sheet-h" className="inv inv-dialog pr-sheet" onClose={onClose}>
      <button type="button" className="btn pr-sheet-x" onClick={() => dialog.current?.close()}>Close</button>
      {n > 0 && (
        <div className="pr-gal">
          <div ref={strip} className="pr-strip" tabIndex={0} role="group" aria-roledescription="carousel" aria-label={`Photos of ${item.name}`}
            onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth || 1)))}
            onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(at + (e.key === 'ArrowRight' ? 1 : -1)); } }}>
            {item.photos.map((src, i) => <img key={src} src={src} alt={`${item.name}, photo ${i + 1} of ${n}`} decoding="async" />)}
          </div>
          {n > 1 && <div className="pr-dots">{item.photos.map((src, i) => <button key={src} type="button" aria-label={`Show photo ${i + 1} of ${n}`} aria-current={i === at} onClick={() => go(i)} />)}</div>}
        </div>
      )}
      <h2 id="pr-sheet-h">{item.name}</h2>
      <p><Price item={item} /></p>
      {(item.tag || item.mode === 'reserve') && <p className="pr-chips">{item.tag && <span className="pr-chip">{TAG[item.tag]}</span>}{item.mode === 'reserve' && <span className="pr-chip">Reserve</span>}</p>}
      {item.mode === 'reserve' && <p className="pr-note">Reservation: you choose a date when you order.</p>}
      {item.description && <p className="pr-desc">{item.description}</p>}
      {item.availability === 'soldout' ? <p className="pr-soldout">Sold out</p> : orderingOpen && <Stepper item={item} qty={qty} onSet={onQty} />}
    </dialog>
  );
}
