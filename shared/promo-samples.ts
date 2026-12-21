// Generic products shown in a promo page's customiser preview and in render tests.
import type { StoredItem } from './promo-pages.ts';

// `photos` = photo 1 then the extras (the server sends it; absent on sample products).
export type ShopItem = StoredItem & { photo: string | null; photos?: string[] };

const item = (id: number, name: string, description: string, priceCentavos: number, extra: Partial<ShopItem> = {}): ShopItem =>
  ({ id, name, description, priceCentavos, salePriceCentavos: null, tag: null, availability: 'available', mode: 'order', photo: null, ...extra });

export const SAMPLE_ITEMS: ShopItem[] = [
  item(1, 'Signature gift box', 'Our best-loved picks, wrapped and ready to give.', 89900, { tag: 'bestseller' }),
  item(2, 'Holiday bundle', 'Three favourites together at a lower price.', 149900, { salePriceCentavos: 119900 }),
  item(3, 'Everyday essentials set', 'A handy set for home or the office.', 45000),
  item(4, 'Party tray', 'Good for 8 to 10 people.', 120000, { tag: 'new' }),
  item(5, 'Small treat', 'A little something for yourself.', 12500),
  item(6, 'Gift card', 'Let them choose what they like.', 50000),
  item(7, '1-hour session', 'Book a time that suits you.', 60000, { mode: 'reserve' }),
];
