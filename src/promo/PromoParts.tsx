// The greeting, call-to-action and footer shared by the four promo layouts.
import type { ReactNode } from 'react';
import type { PromoDetails } from '../../shared/occasions/promo';
import { Countdown, Cover, heroAttrs, longDate } from '../invitations/parts';
import type { CoverShown } from '../invitations/style-render';
import OfferBanner from './OfferBanner';

// The guest page adds the logo URL to the details so layouts need no extra prop.
export type PromoView = PromoDetails & { logo?: string; ended?: boolean; hasPromoCode?: boolean; promoPercent?: number; saleCount?: number; bestDeal?: { name: string; percentOff: number } | null };

const CTA_LABEL = { order: 'Order now', reserve: 'Reserve now', shop: 'Shop now', inquire: 'Inquire now', contact: 'Contact us', discover: 'Discover more', claim: 'Claim your offer' } as const;
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

export function CtaButton({ d, target }: { d: PromoView; target?: string }) {
  const talk = d.cta === 'inquire' || d.cta === 'contact';
  if (d.ended && !talk) return null; // an ended promo takes no orders
  const href = talk && d.messengerUrl ? d.messengerUrl : talk && d.phone ? telHref(d.phone) : target ?? '#shop';
  return <a className="btn btn-solid pr-cta" href={href} {...(href.startsWith('https') ? { target: '_blank', rel: 'noopener' } : {})}>{CTA_LABEL[d.cta] ?? CTA_LABEL.order}</a>;
}

export function PromoHeader({ d, cover, primary, eyebrow, deco }: { d: PromoView; cover: CoverShown | null; primary: string; eyebrow: string; deco?: ReactNode }) {
  return (
    <>
    <header {...heroAttrs('pr-hero', cover, primary)}>
      {cover && <Cover {...cover} />}
      {deco}
      {d.logo && <img className="pr-logo" src={d.logo} alt={`${d.businessName} logo`} />}
      <p className="pr-eyebrow">{eyebrow}</p>
      <h1 className="pr-headline">{d.headline}</h1>
      <p className="pr-business">{d.businessName}</p>
      {d.message && <p className="pr-message">{d.message}</p>}
      <p className="pr-until">Until {longDate(d.eventDate)}</p>
      {/* A promo with no end time runs through the last minute of its end date */}
      <Countdown details={{ eventDate: d.eventDate, eventTime: d.eventTime || '23:59' }} className="pr-countdown" />
      <CtaButton d={d} />
    </header>
    <OfferBanner hasPromoCode={!!d.hasPromoCode} promoPercent={d.promoPercent} saleCount={d.saleCount ?? 0} endsAt={d} orderingOpen={!d.ended} countdown={false} />
    </>
  );
}

const SOCIAL_LABEL = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', website: 'Website' } as const;

export function PromoFooter({ d }: { d: PromoView }) {
  const socials = Object.entries(d.socials ?? {}) as [keyof typeof SOCIAL_LABEL, string][];
  if (!d.phone && !d.messengerUrl && !d.address && !socials.length) return null;
  return (
    <footer className="pr-footer" aria-labelledby="pr-contact">
      <h2 id="pr-contact">Visit or contact {d.businessName}</h2>
      {d.address && <p className="pr-address">{d.address}</p>}
      <div className="pr-actions">
        {d.phone && <a className="btn" href={telHref(d.phone)}>Call {d.phone}</a>}
        {d.messengerUrl && <a className="btn" href={d.messengerUrl} target="_blank" rel="noopener">Message us</a>}
        {d.mapUrl && <a className="btn" href={d.mapUrl} target="_blank" rel="noopener">Open map</a>}
      </div>
      {socials.length > 0 && (
        <ul className="pr-socials">{socials.map(([k, url]) => <li key={k}><a href={url} target="_blank" rel="noopener">{SOCIAL_LABEL[k]}</a></li>)}</ul>
      )}
    </footer>
  );
}
