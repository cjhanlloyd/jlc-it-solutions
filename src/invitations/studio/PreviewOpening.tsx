// "Preview opening" in the Design tab: plays the design's opening over the studio with the draft's card, colours and cover. No music.
import React from 'react';
import { occasionOf } from '../../../shared/occasions';
import type { InvitationStyle } from '../../../shared/invitation-style';
import type { LayoutKey } from '../layouts';
import type { Scheme } from '../parts';
import { coverFor } from '../style-render';
import OpeningStage from '../openings/Stage';

type Props = { enabled: boolean; promo: boolean; productType: string; layoutKey: LayoutKey; details: any; scheme: Scheme; style: InvitationStyle; photos: string[] };

export default function PreviewOpening({ enabled, promo, productType, layoutKey, details, scheme, style, photos }: Props) {
  const [open, setOpen] = React.useState(false);
  const btn = React.useRef<HTMLButtonElement>(null);
  const card = enabled ? occasionOf(productType)?.card(details) : undefined;
  const close = () => { setOpen(false); setTimeout(() => btn.current?.focus(), 0); };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button ref={btn} type="button" disabled={!card} onClick={() => setOpen(true)}
        className="min-h-11 px-5 rounded-full border border-slate-300 text-sm font-bold text-slate-900 hover:bg-slate-100 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">Preview opening</button>
      {!enabled && <span className="text-xs font-bold text-slate-600">Premium</span>}
      {open && card && <OpeningStage layoutKey={layoutKey} card={card} scheme={scheme} style={style} cover={coverFor(style, photos).cover?.url}
        age={typeof details?.age === 'number' ? details.age : undefined} mode={promo ? 'auto' : 'tap'} onOpen={() => {}} onDone={close} />}
    </div>
  );
}
