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

export type PromoSample = { logo: string; cover: string; items: ShopItem[] };
type Extra = Partial<ShopItem>;
// Product n uses photo pN.jpg.
const sample = (slug: string, rows: [name: string, description: string, priceCentavos: number, extra?: Extra][]): PromoSample => {
  const dir = `/samples/promo/${slug}`;
  return { logo: `${dir}/logo.svg`, cover: `${dir}/cover.jpg`, items: rows.map(([name, description, price, extra], i) => item(i + 1, name, description, price, { photo: `${dir}/p${i + 1}.jpg`, ...extra })) };
};
const reserve: Extra = { mode: 'reserve' };

export const PROMO_SAMPLES: Record<'noel' | 'newyear' | 'launch' | 'spotlight' | 'flashsale' | 'menudrop' | 'bookslot' | 'reveal', PromoSample> = {
  noel: sample('noel-promo', [
    ['Decorated Christmas cookies', 'Gingerbread friends and iced stars, baked fresh.', 35000, { tag: 'bestseller' }],
    ['Christmas tree cupcake', 'Soft vanilla cupcake with a buttercream tree.', 9500],
    ['Noche Buena cookie tower', 'Three tiers of cookies and pastries to share.', 145000],
    ['Pamasko cookie gift box', 'Assorted cookies, boxed and ribboned for giving.', 52000],
    ['Butter cookie tray', 'A full tray straight from our oven.', 68000],
  ]),
  newyear: sample('new-year-sale', [
    ['Floral day dress', 'Light and breezy, ready for any handaan.', 129900, { salePriceCentavos: 99900 }],
    ['Blush pink top', 'Soft fabric that pairs with everything.', 59900],
    ['Knit set with ankle boots', 'A cosy head-to-toe look for cool nights.', 249900, { tag: 'new' }],
    ['Pink everyday handbag', 'Roomy enough for your daily essentials.', 149900],
    ['Kraft eco tote', 'A sturdy tote for your market runs.', 29900],
  ]),
  launch: sample('grand-opening', [
    ['Latte and croissant pares', 'Our house latte with buttery croissants.', 22000, { tag: 'bestseller' }],
    ['Latte for two', 'Two hot lattes for you and your kaibigan.', 26000],
    ['Cream puffs', 'Light choux filled with vanilla cream.', 15000],
    ['Fruit danish', 'Flaky pastry topped with fresh fruit.', 12000],
    ['Almond pastry ring', 'Good for sharing at merienda.', 38000, { tag: 'new' }],
  ]),
  spotlight: sample('spotlight-promo', [
    ['Hot stone massage', '60 minutes to ease tired muscles.', 95000, { tag: 'bestseller', ...reserve }],
    ['Wash and blow-dry styling', 'Salon-fresh hair for your big day.', 35000, reserve],
    ['Aromatherapy oil', 'Calming scent to take home.', 28000],
    ['Stone therapy add-on', '20 extra minutes of warm stones.', 30000, reserve],
    ['Home spa kit', 'Everything for a relaxing pahinga at home.', 89000],
  ]),
  flashsale: sample('flash-sale', [
    ['Basic tees, pack of 3', 'Everyday cotton shirts that go with anything.', 59900, { salePriceCentavos: 39900 }],
    ['White hoodie', 'Thick, soft and easy to style.', 89900, { tag: 'limited' }],
    ['Canvas tote bag', 'Matibay at washable.', 24900],
    ['Wireless headphones', 'Clear sound with all-day battery.', 199900, { salePriceCentavos: 129900, tag: 'limited' }],
  ]),
  menudrop: sample('menu-drop', [
    ['Leche flan', 'Creamy, rich and made the Lola way.', 18000, { tag: 'bestseller' }],
    ['Lumpiang sariwa', 'Fresh lumpia with sweet peanut sauce.', 15000],
    ['Ulam rice meal', 'A full plate with rice, ready to eat.', 16500, { tag: 'new' }],
    ['Pork barbecue, 5 sticks', 'Smoky, sweet and grilled to order.', 17500],
    ['Inihaw na longganisa', 'Garlicky grilled sausages, good for two.', 19000],
  ]),
  bookslot: sample('book-a-slot', [
    ['Classic manicure', 'Clean, shape and polish.', 25000, reserve],
    ['Hair spa and wash', 'Deep conditioning with a relaxing wash.', 60000, { tag: 'bestseller', ...reserve }],
    ['Lash extensions', 'Natural-looking lashes that last for weeks.', 120000, reserve],
    ['Hot stone massage', '60 minutes of warm, deep relaxation.', 90000, reserve],
    ['Gel polish', 'Glossy colour that stays chip-free.', 45000, reserve],
  ]),
  reveal: sample('the-reveal', [
    ['Mechanical keyboard', 'Tactile keys with backlight.', 289900, { tag: 'new' }],
    ['Wireless headphones', 'Over-ear comfort with deep bass.', 249900],
    ['Smartwatch', 'Calls, steps and alerts on your wrist.', 349900],
    ['Wireless earbuds', 'Pocket-size case, clear calls.', 159900],
  ]),
};

export const sampleItemsFor = (layoutKey: string): ShopItem[] => PROMO_SAMPLES[layoutKey as keyof typeof PROMO_SAMPLES]?.items ?? SAMPLE_ITEMS;
