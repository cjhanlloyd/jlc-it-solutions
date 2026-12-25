import { Plus, Trash2 } from 'lucide-react';
import React from 'react';
import { LIMITS } from '../../../shared/invitation-fields';
import { EXTRAS_LIMITS } from '../../../shared/extras';
import { PROMO_CTAS } from '../../../shared/occasions/promo';
import { PROMO_LIMITS } from '../../../shared/promo-pages';
import { Field, Section, inputCls } from '../kit';
import GiftQrField from '../studio/GiftQrField';
import type { PromoDraft } from './promo-draft';

const CTA_LABELS: Record<PromoDraft['cta'], string> = { order: 'Order Now', reserve: 'Reserve Now', shop: 'Shop Now', inquire: 'Inquire Now', contact: 'Contact Us', discover: 'Discover More', claim: 'Claim Your Offer' };
const LOGO = { id: 'promo-logo', label: 'Logo (optional)', hint: 'A square logo works best. It shows at the top of your page.', alt: 'Logo preview', remove: 'Remove logo' };
const QR = { id: 'promo-pay-qr', label: 'Payment QR code (optional)', hint: 'Customers see this after they send an order, and pay you directly. We never handle their payment.', alt: 'Payment QR code preview', remove: 'Remove QR code' };

type Props = { draft: PromoDraft; onChange: (d: PromoDraft) => void; lockNames?: boolean; logo?: string | null; onLogo?: (v: string | null) => void; qr?: string | null; onQr?: (v: string | null) => void; maxDays?: number };

export function PromoForm({ draft, onChange, lockNames = false, logo = null, onLogo, qr = null, onQr, maxDays = PROMO_LIMITS.endDays.standard }: Props) {
  const set = (patch: Partial<PromoDraft>) => onChange({ ...draft, ...patch });
  const text = (k: 'headline' | 'phone' | 'address', label: string, extra: { max: number; placeholder?: string; req?: boolean; type?: string }) => (
    <Field label={label + (extra.req ? ' *' : '')}>
      <input id={`f-${k}`} className={inputCls} type={extra.type} value={draft[k]} maxLength={extra.max} required={extra.req} onChange={(e) => set({ [k]: e.target.value })} placeholder={extra.placeholder} />
    </Field>
  );
  const link = (k: 'messengerUrl' | 'mapUrl' | 'facebook' | 'instagram' | 'tiktok' | 'website', label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <input className={inputCls} type="url" inputMode="url" value={draft[k]} maxLength={LIMITS.mapUrl} onChange={(e) => set({ [k]: e.target.value })} placeholder="https://..." />
    </Field>
  );
  const setPay = (i: number, patch: Partial<PromoDraft['pay'][number]>) => set({ pay: draft.pay.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const check = (k: 'delivery' | 'pickup' | 'askDate', label: string) => (
    <label className="flex items-center gap-3 min-h-11 text-sm text-slate-800">
      <input type="checkbox" className="h-5 w-5" checked={draft[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {label}
    </label>
  );

  return (
    <div className="space-y-6">
      <Section title="Business">
        <Field label="Business name *">
          <input id="f-businessName" className={inputCls} value={draft.businessName} maxLength={LIMITS.name} required disabled={lockNames} onChange={(e) => set({ businessName: e.target.value })} placeholder="e.g. Kusina ni Ana" />
        </Field>
        <p className="text-[13px] text-slate-600">Please double-check the spelling: the business name can't be changed after payment.</p>
        {onLogo && <GiftQrField value={logo} onChange={onLogo} copy={LOGO} />}
        {text('phone', 'Phone', { max: 20, type: 'tel' })}
        {link('messengerUrl', 'Messenger link', 'Your m.me or Facebook page link.')}
        {text('address', 'Address', { max: LIMITS.address })}
        {link('mapUrl', 'Google Maps link', 'Optional. Paste the link from Google Maps so guests can tap for directions.')}
        <div className="grid sm:grid-cols-2 gap-4">
          {link('facebook', 'Facebook page')}{link('instagram', 'Instagram')}{link('tiktok', 'TikTok')}{link('website', 'Website')}
        </div>
      </Section>

      <Section title="Greeting">
        {text('headline', 'Headline', { max: LIMITS.name, req: true, placeholder: 'e.g. Merry Christmas from our family to yours' })}
        <Field label="Message">
          <textarea className={inputCls} rows={3} value={draft.message} maxLength={LIMITS.message} onChange={(e) => set({ message: e.target.value })} placeholder="e.g. Order your holiday trays early." />
        </Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Promo ends on *" hint={`Today up to ${maxDays} days from today.`}>
            <input id="f-eventDate" className={inputCls} type="date" value={draft.eventDate} required min={new Date().toISOString().slice(0, 10) /* UTC, like the server check */} onChange={(e) => set({ eventDate: e.target.value })} />
          </Field>
          <Field label="Ends at">
            <input className={inputCls} type="time" value={draft.eventTime} onChange={(e) => set({ eventTime: e.target.value })} />
          </Field>
        </div>
      </Section>

      <Section title="Ordering">
        <Field label="Main button">
          <select className={inputCls} value={draft.cta} onChange={(e) => set({ cta: e.target.value as PromoDraft['cta'] })}>
            {PROMO_CTAS.map((c) => <option key={c} value={c}>{CTA_LABELS[c]}</option>)}
          </select>
        </Field>
        <fieldset>
          <legend className="text-xs font-bold text-slate-700 uppercase tracking-wider font-display mb-1">Customers can choose</legend>
          {check('delivery', 'Delivery')}
          {check('pickup', 'Pick-up')}
        </fieldset>
        {check('askDate', 'Ask customers for a date and time')}
      </Section>

      <Section title="Offer (optional)">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Promo code" hint="Letters and numbers, 3 to 20.">
            <input className={inputCls} autoCapitalize="characters" autoComplete="off" value={draft.code} maxLength={20} onChange={(e) => set({ code: e.target.value.toUpperCase() })} placeholder="e.g. XMAS10" />
          </Field>
          <Field label="Percent off" hint="1 to 90.">
            <input className={inputCls} type="number" inputMode="numeric" min={1} max={90} value={draft.percentOff} onChange={(e) => set({ percentOff: e.target.value })} />
          </Field>
        </div>
        <fieldset>
          <legend className="text-xs font-bold text-slate-700 uppercase tracking-wider font-display mb-1">Uses</legend>
          <div className="flex flex-wrap gap-x-6">
            {[false, true].map((limited) => (
              <label key={String(limited)} className="flex items-center gap-3 min-h-11 text-sm text-slate-800">
                <input type="radio" name="f-uses" className="h-5 w-5" checked={draft.limited === limited} onChange={() => set({ limited })} /> {limited ? 'Limited' : 'Unlimited'}
              </label>
            ))}
          </div>
          <p className="text-[13px] text-slate-600">Counted from orders that used the code; cancelled orders give their use back.</p>
        </fieldset>
        {draft.limited && (
          <Field label="Maximum uses" hint="1 to 1000.">
            <input className={inputCls} type="number" inputMode="numeric" min={1} max={1000} value={draft.maxUses} onChange={(e) => set({ maxUses: e.target.value })} />
          </Field>
        )}
      </Section>

      <Section title="How customers pay">
        <p className="text-[13px] text-slate-600">Customers pay you directly. List your GCash, Maya or bank details.</p>
        {draft.pay.map((p, i) => (
          <div key={i} className="grid gap-3 rounded-2xl border border-slate-200 p-3 sm:grid-cols-3">
            <Field label="Method"><input className={inputCls} value={p.label} maxLength={EXTRAS_LIMITS.label} onChange={(e) => setPay(i, { label: e.target.value })} placeholder="GCash" /></Field>
            <Field label="Account name"><input className={inputCls} value={p.accountName} maxLength={EXTRAS_LIMITS.accountName} onChange={(e) => setPay(i, { accountName: e.target.value })} /></Field>
            <Field label="Account number"><input className={inputCls} value={p.accountNumber} maxLength={EXTRAS_LIMITS.accountNumber} onChange={(e) => setPay(i, { accountNumber: e.target.value })} /></Field>
            <button type="button" onClick={() => set({ pay: draft.pay.filter((_, j) => j !== i) })} className="inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-red-700 underline cursor-pointer sm:col-span-3">
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove method<span className="sr-only"> {i + 1}</span>
            </button>
          </div>
        ))}
        {draft.pay.length < EXTRAS_LIMITS.methods && (
          <button type="button" onClick={() => set({ pay: [...draft.pay, { label: '', accountName: '', accountNumber: '' }] })} className="inline-flex items-center gap-1 min-h-11 px-4 rounded-full border border-slate-300 text-sm font-bold text-slate-800 cursor-pointer">
            <Plus className="h-4 w-4" aria-hidden="true" /> Add payment method
          </button>
        )}
        {onQr && <GiftQrField value={qr} onChange={onQr} copy={QR} />}
      </Section>
    </div>
  );
}
