// Sale price display for the public site: price, struck-through original and a "50% OFF" pill. Display only; the price paid never changes.
import { peso } from '../invitations/kit';
import { saleOf } from '../../shared/packages.ts';

const SIZES = { sm: 'text-base', md: 'text-xl', lg: 'font-serif text-4xl' } as const;

export default function PriceTag({ price, list, from = false, size = 'sm' }: { price: number; list?: number | null; from?: boolean; size?: keyof typeof SIZES }) {
  const sale = saleOf({ priceCentavos: price, listPriceCentavos: list ?? undefined });
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className={`font-semibold text-ink ${SIZES[size]}`}>{from && 'From '}{peso(price)}</span>
      {sale && (
        <>
          <s className="text-sm text-ink/80"><span className="sr-only">, was </span>{peso(sale.list)}</s>
          <span className="rounded-full bg-ink px-2 py-0.5 text-[0.7rem] font-semibold uppercase tracking-wide text-gold-light">{sale.percent}% off<span className="sr-only">.</span></span>
        </>
      )}
    </span>
  );
}
