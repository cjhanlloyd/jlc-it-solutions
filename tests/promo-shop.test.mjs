// Promo storefront: cart maths, the four layouts with a 40-product shop, steppers and the ended state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { addLine, bestDeal, cartTotals, setQty } from '../src/promo/cart.ts';
import { SAMPLE_ITEMS } from '../shared/promo-samples.ts';

globalThis.window = { location: { hostname: 'localhost' } }; // turnstile.ts reads it when loaded
const NAMES = ['Noel', 'NewYear', 'Launch', 'Spotlight', 'FlashSale', 'MenuDrop', 'BookSlot', 'Reveal'];
const outdir = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/promo-shop', import.meta.url));
const src = (p) => fileURLToPath(new URL(`../src/${p}`, import.meta.url));
await build({
  entryPoints: [...NAMES.map((n) => src(`invitations/layouts/${n}.tsx`)), src('promo/Shop.tsx'), src('promo/ScratchCard.tsx'), src('promo/ProductSheet.tsx'), src('promo/OfferBanner.tsx')],
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outdir, outExtension: { '.js': '.mjs' }, logLevel: 'warning',
});
const load = async (n) => (await import(pathToFileURL(`${outdir}/${n === 'Shop' ? 'promo' : 'invitations/layouts'}/${n}.mjs`).href)).default;
const ShopModule = await import(pathToFileURL(`${outdir}/promo/Shop.mjs`).href);
const Sheet = (await import(pathToFileURL(`${outdir}/promo/ProductSheet.mjs`).href)).default;
const Banner = (await import(pathToFileURL(`${outdir}/promo/OfferBanner.mjs`).href)).default;
const { offerText, needsPaint, default: ScratchCard } = await import(pathToFileURL(`${outdir}/promo/ScratchCard.mjs`).href);
const Shop = ShopModule.default, OrderForm = ShopModule.OrderForm, reserveQty = ShopModule.reserveQty;
const L = Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await load(n)])));

const scheme = { primary: '#8b1e3f', accent: '#c9a66b', background: '#fbf7f2', text: '#2b2b2b' };
const D = { businessName: 'Casa Bonita', headline: 'Merry Christmas', eventDate: '2099-12-25', cta: 'order', fulfilment: ['delivery', 'pickup'], askDate: false,
  message: 'Thank you for a wonderful year.', phone: '0917 123 4567', messengerUrl: 'https://m.me/casa', address: '1 Rizal St', socials: { facebook: 'https://facebook.com/casa' } };
const MANY = Array.from({ length: 40 }, (_, i) => ({ ...SAMPLE_ITEMS[i % 6], id: i + 1, name: `Product ${i + 1} ` + 'x'.repeat(50) }));
const shop = (over = {}) => createElement(Shop, { slug: 's', items: MANY, details: D, orderingOpen: true, hasPromoCode: true, ...over });

test('cart keeps one line per product and totals use the sale price', () => {
  let lines = addLine([], 2);
  lines = addLine(lines, 2, 2);
  lines = addLine(lines, 3);
  assert.deepEqual(lines, [{ itemId: 2, qty: 3 }, { itemId: 3, qty: 1 }]);
  assert.deepEqual(cartTotals(SAMPLE_ITEMS, lines), { count: 4, subtotal: 119900 * 3 + 45000 });
  assert.deepEqual(setQty(lines, 2, 0), [{ itemId: 3, qty: 1 }]);
  assert.equal(setQty(lines, 3, 500)[1].qty, 99);
  assert.deepEqual(setQty([], 1, -4), []);
  assert.deepEqual(cartTotals([{ id: 1, priceCentavos: 100, salePriceCentavos: null, availability: 'soldout' }], [{ itemId: 1, qty: 2 }, { itemId: 9, qty: 1 }]), { count: 0, subtotal: 0 });
});

test('cart refuses a 21st different product', () => {
  const full = Array.from({ length: 20 }, (_, i) => ({ itemId: i + 1, qty: 1 }));
  assert.equal(setQty(full, 99, 1), full);
  assert.equal(setQty(full, 5, 3).length, 20);
});

for (const name of NAMES) {
  test(`${name}: 40 long-named products, steppers and contact details render`, () => {
    const html = renderToStaticMarkup(createElement(L[name], { details: D, scheme, photos: [], style: {}, rsvpSlot: shop() }));
    for (let i = 1; i <= 40; i++) assert.ok(html.includes(`Product ${i} xxxxx`), `product ${i}`);
    assert.ok(html.includes('aria-label="Quantity of Product 1 '));
    assert.ok(html.includes('aria-label="Add one"') && html.includes('aria-label="Remove one"'));
    for (const s of ['Merry Christmas', 'Casa Bonita', 'Order now', 'tel:09171234567', 'https://m.me/casa', '1 Rizal St', 'Facebook', 'id="shop"']) assert.ok(html.includes(s), s);
  });
}

test('an ended promo says so and has no products or form', () => {
  const html = renderToStaticMarkup(shop({ orderingOpen: false }));
  assert.ok(html.includes('This promo has ended. Thank you!'));
  assert.doesNotMatch(html, /<form|Add one|Quantity of/);
});

test('preview shows sample products without sending', () => {
  const html = renderToStaticMarkup(shop({ preview: true, items: [] }));
  assert.ok(html.includes('Signature gift box') && html.includes('Preview with sample products'));
});

test('sale price, tag and sold-out state are shown', () => {
  const items = [{ ...SAMPLE_ITEMS[1], id: 1 }, { ...SAMPLE_ITEMS[0], id: 2 }, { ...SAMPLE_ITEMS[2], id: 3, availability: 'soldout' }];
  const html = renderToStaticMarkup(shop({ items }));
  assert.ok(html.includes('₱1,499') && html.includes('₱1,199') && html.includes('Bestseller') && html.includes('Sold out'));
  assert.equal((html.match(/aria-label="Add one"/g) || []).length, 2);
});

test('the Inquire button opens Messenger, else calls', () => {
  const render = (d) => renderToStaticMarkup(createElement(L.Spotlight, { details: { ...D, ...d }, scheme, photos: [], style: {}, rsvpSlot: null }));
  assert.match(render({ cta: 'inquire' }), /href="https:\/\/m\.me\/casa"[^>]*>Inquire now/);
  assert.match(render({ cta: 'contact', messengerUrl: undefined }), /href="tel:09171234567">Contact us/);
  assert.match(render({ cta: 'shop' }), /href="#shop">Shop now/);
});

test('an ended promo keeps no Order now button; inquire keeps its contact action', () => {
  const render = (d) => renderToStaticMarkup(createElement(L.Noel, { details: { ...D, ended: true, ...d }, scheme, photos: [], style: {}, rsvpSlot: null }));
  assert.doesNotMatch(render({}), /Order now|pr-cta/);
  assert.doesNotMatch(render({ cta: 'reserve' }), /Reserve now/);
  assert.match(render({ cta: 'inquire' }), /Inquire now/);
});

test('sold-out products carry a Sold out label and are not dimmed text', () => {
  const html = renderToStaticMarkup(shop({ items: [{ ...SAMPLE_ITEMS[2], id: 3, availability: 'soldout' }] }));
  assert.ok(html.includes('class="pr-soldout">Sold out'));
  const css = readFileSync(fileURLToPath(new URL('../src/invitations/invitations.css', import.meta.url)), 'utf8');
  assert.doesNotMatch(css, /\.pr-out \{/);
});

test('the order form shows the values the customer already typed, including an unapplied code', () => {
  const form = { name: 'Ana Reyes', phone: '0917 555 0000', fulfilment: 'delivery', address: '5 Mabini St', date: '', time: '', party: '2', notes: 'No nuts', code: 'XMAS10', applied: null, codeMsg: '' };
  const html = renderToStaticMarkup(createElement(OrderForm, { slug: 's', items: SAMPLE_ITEMS, lines: [{ itemId: 3, qty: 2 }], set() {}, form, setForm() {}, details: D, hasPromoCode: true, preview: false, heading: { current: null }, onBack() {}, onSent() {} }));
  for (const v of ['value="Ana Reyes"', 'value="0917 555 0000"', '5 Mabini St', 'No nuts', 'value="XMAS10"']) assert.ok(html.includes(v), v);
  assert.ok(html.includes('Total ₱900'));
});

const sheetItem = { ...SAMPLE_ITEMS[1], name: 'Holiday bundle', tag: 'bestseller', description: 'Three favourites.\nAll wrapped.', photos: ['/photos/a.jpg', '/photos/b.jpg', '/photos/c.jpg'] };
const sheet = (over = {}, item = sheetItem) => renderToStaticMarkup(createElement(Sheet, { item, qty: 2, onQty() {}, onClose() {}, orderingOpen: true, ...over }));

test('product sheet: dialog, every photo with its alt text, description, prices, tag, stepper and Close', () => {
  const html = sheet();
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /aria-labelledby="pr-sheet-h"/);
  assert.match(html, /<h2 id="pr-sheet-h">Holiday bundle<\/h2>/);
  for (const i of [1, 2, 3]) assert.ok(html.includes(`alt="Holiday bundle, photo ${i} of 3"`), `photo ${i}`);
  assert.equal((html.match(/aria-label="Show photo \d of 3"/g) || []).length, 3);
  assert.ok(html.includes('Three favourites.\nAll wrapped.') && html.includes('Bestseller'));
  assert.ok(html.includes('₱1,499') && html.includes('₱1,199'));
  assert.ok(html.includes('aria-label="Quantity of Holiday bundle"') && html.includes('>Close<'));
});

test('product sheet: no stepper when ordering is closed, "Sold out" for a sold-out product, no dots for one photo', () => {
  assert.ok(!sheet({ orderingOpen: false }).includes('Quantity of'));
  const out = sheet({}, { ...sheetItem, availability: 'soldout' });
  assert.ok(out.includes('Sold out') && !out.includes('Quantity of'));
  const one = sheet({}, { ...sheetItem, photos: ['/photos/a.jpg'] });
  assert.ok(one.includes('alt="Holiday bundle, photo 1 of 1"') && !one.includes('Show photo'));
});

test('a product card still has its own stepper, and the card opens the sheet only through its button', () => {
  const html = renderToStaticMarkup(shop({ items: SAMPLE_ITEMS }));
  assert.ok(html.includes('aria-label="Quantity of Holiday bundle"') && html.includes('class="pr-open"'));
  assert.ok(!html.includes('pr-sheet'));
});

const ENDS = { eventDate: '2099-12-25' };
const banner = (over = {}) => renderToStaticMarkup(createElement(Banner, { hasPromoCode: true, promoPercent: 15, saleCount: 0, endsAt: ENDS, orderingOpen: true, ...over }));

test('offer banner: nothing without an offer or once ordering is closed', () => {
  assert.equal(banner({ hasPromoCode: false, promoPercent: undefined }), '');
  assert.equal(banner({ orderingOpen: false, saleCount: 3 }), '');
});

test('offer banner: says to enter the code at checkout with the discount, shows the countdown, never a code', () => {
  const html = banner();
  assert.ok(html.includes('Have a promo code? Enter it at checkout') && html.includes('15% off') && html.includes('cd-num'));
  assert.ok(!banner({ promoPercent: undefined }).includes('% off'));
  const sale = banner({ hasPromoCode: false, saleCount: 2 });
  assert.ok(sale.includes('2 items on sale') && !sale.includes('promo code'));
});

test('the promo hero shows the banner under it from the guest data', () => {
  const html = renderToStaticMarkup(createElement(L.Noel, { details: { ...D, hasPromoCode: true, promoPercent: 10 }, scheme, photos: [], style: {}, rsvpSlot: null }));
  assert.ok(html.includes('Enter it at checkout'));
  assert.ok(!renderToStaticMarkup(createElement(L.Noel, { details: { ...D, hasPromoCode: true, ended: true }, scheme, photos: [], style: {}, rsvpSlot: null })).includes('Enter it at checkout'));
});

test('cart bar announces its count politely and bumps on change', () => {
  const html = renderToStaticMarkup(createElement(ShopModule.CartBar, { count: 2, subtotal: 5000, onOpen() {} }));
  assert.match(html, /aria-live="polite"[^>]*>.*2 items/);
  assert.ok(html.includes('Review order') && html.includes('pr-bar'));
});

test('the order form always renders its Send button, in a stage that animates opacity/transform only', () => {
  const form = { name: '', phone: '', fulfilment: 'pickup', address: '', date: '', time: '', party: '2', notes: '', code: '', applied: null, codeMsg: '' };
  const html = renderToStaticMarkup(createElement(OrderForm, { slug: 's', items: SAMPLE_ITEMS, lines: [{ itemId: 3, qty: 1 }], set() {}, form, setForm() {}, details: D, hasPromoCode: false, preview: false, heading: { current: null }, onBack() {}, onSent() {} }));
  assert.match(html, /<button type="submit"[^>]*>Send order<\/button>/);
  assert.doesNotMatch(html, /hidden|display:\s*none/);
  const motion = readFileSync(fileURLToPath(new URL('../src/invitations/motion.css', import.meta.url)), 'utf8');
  const reduced = motion.slice(motion.indexOf('prefers-reduced-motion: no-preference'));
  for (const k of ['pr-bar-in', 'pr-bump', 'pr-stage-in']) assert.ok(reduced.includes(k), k);
});

test('hero plus banner show exactly one countdown', () => {
  const html = renderToStaticMarkup(createElement(L.Noel, { details: { ...D, hasPromoCode: true, promoPercent: 10 }, scheme, photos: [], style: {}, rsvpSlot: null }));
  assert.equal((html.match(/class="cd /g) || []).length, 1);
  assert.equal((banner({ countdown: false }).match(/class="cd /g) || []).length, 0);
});

test('CTA press state and banner shine are transform/opacity only, under no-preference only', () => {
  const motion = readFileSync(fileURLToPath(new URL('../src/invitations/motion.css', import.meta.url)), 'utf8');
  const i = motion.indexOf('prefers-reduced-motion: no-preference');
  assert.ok(i >= 0 && !motion.slice(0, i).match(/pr-cta|pr-shine/));
  const block = motion.slice(i);
  assert.match(block, /\.pr-cta:active[^{]*\{ transform: scale\(\.97\)/);
  assert.match(block, /\.pr-cta[^{]*\{ transition: transform/);
  assert.match(block, /@keyframes pr-shine \{ to \{ transform: translateX\(100%\); \} \}/);
  assert.match(block, /\.pr-offer::after \{[^}]*pointer-events: none/);
  assert.doesNotMatch(block.match(/@keyframes pr-(lift|shine)[^\n]*/g).join(''), /width|height|margin|top|left/);
});

test('the cart bar entrance does not hold a transform over its :active press state', () => {
  const motion = readFileSync(fileURLToPath(new URL('../src/invitations/motion.css', import.meta.url)), 'utf8');
  const bar = motion.match(/\.pr-bar \{ animation: pr-bar-in [^;]*;/)[0];
  assert.doesNotMatch(bar, /\b(both|forwards)\b/);
  assert.doesNotMatch(motion.match(/@keyframes pr-bar-in \{[^\n]*/)[0], /\bto\b/);
});

test('bestDeal picks the biggest available discount, first on ties, null with no sale', () => {
  assert.deepEqual(bestDeal(SAMPLE_ITEMS), { name: 'Holiday bundle', percentOff: 20 });
  const big = { ...SAMPLE_ITEMS[0], id: 9, name: 'Big', priceCentavos: 1000, salePriceCentavos: 100, availability: 'soldout' };
  assert.equal(bestDeal([big, ...SAMPLE_ITEMS]).name, 'Holiday bundle');
  assert.equal(bestDeal(SAMPLE_ITEMS.slice(2)), null);
  const a = { ...SAMPLE_ITEMS[0], name: 'A', priceCentavos: 1000, salePriceCentavos: 800 }, b = { ...a, id: 8, name: 'B' };
  assert.equal(bestDeal([a, b]).name, 'A');
});

test('Discover more and Claim your offer buttons hide when ended', () => {
  const render = (d) => renderToStaticMarkup(createElement(L.Launch, { details: { ...D, ...d }, scheme, photos: [], style: {}, rsvpSlot: null }));
  assert.match(render({ cta: 'discover' }), /href="#shop"[^>]*>Discover more</);
  assert.ok(render({ cta: 'claim' }).includes('>Claim your offer<'));
  for (const cta of ['discover', 'claim']) assert.ok(!/Discover more|Claim your offer/.test(render({ cta, ended: true })));
});

for (const view of ['grid', 'strip', 'deck', 'list']) {
  test(`${view} view: empty, ended and 40 long products`, () => {
    const html = (over) => renderToStaticMarkup(shop({ view, ...over }));
    assert.ok(html({ items: [] }).includes('No products are listed yet. Please check back soon.'));
    const ended = html({ orderingOpen: false });
    assert.ok(ended.includes('This promo has ended. Thank you!') && !ended.includes('<button'));
    const many = html({});
    for (let i = 1; i <= 40; i++) assert.ok(many.includes(`Product ${i} xxxxx`), `product ${i}`);
    assert.ok(many.includes('aria-label="Quantity of Product 1 '));
  });
}

test('the private promo code never reaches guest markup', () => {
  const d = { ...D, promoCode: { code: 'SECRET10', percentOff: 10 } };
  const html = renderToStaticMarkup(createElement(L.Launch, { details: d, scheme, photos: [], style: {}, rsvpSlot: shop({ details: d }) }));
  assert.ok(!html.includes('SECRET10'));
});

const FS = (over = {}, rsvpSlot = null) => renderToStaticMarkup(createElement(L.FlashSale, { details: { ...D, bestDeal: { name: 'Holiday bundle', percentOff: 20 }, ...over }, scheme, photos: [], style: {}, rsvpSlot }));

test('offerText: best deal, else the promo percent, else the headline; never a code', () => {
  assert.deepEqual(offerText({ ...D, bestDeal: { name: 'Holiday bundle', percentOff: 20 } }), { big: 'Up to 20% off', small: 'Holiday bundle' });
  assert.deepEqual(offerText({ ...D, hasPromoCode: true, promoPercent: 15, bestDeal: null }), { big: '15% off', small: 'Enter your code at checkout' });
  assert.deepEqual(offerText(D), { big: 'Merry Christmas', small: 'Casa Bonita' });
});

test('flash sale: hidden offer behind a scratch canvas, a Reveal offer button, claim link; ended removes the card', () => {
  const html = FS({ cta: 'claim' });
  assert.match(html, /id="claim"/);
  assert.match(html, /<canvas[^>]*aria-hidden="true"/);
  assert.match(html, /aria-hidden="true"><strong>Up to 20% off/);
  assert.equal(html.split('Up to 20% off').length - 1, 1, 'the deal appears once, inside the card');
  assert.ok(html.indexOf('Up to 20% off') > html.indexOf('id="claim"'));
  assert.match(html, /class="fs-big" aria-hidden="true">Flash sale/);
  assert.ok(html.includes('>Reveal offer</button>'));
  assert.match(html, /href="#claim">Claim your offer/);
  const ended = FS({ ended: true });
  assert.doesNotMatch(ended, /id="claim"|Reveal offer/);
  assert.match(FS({ headline: 'H'.repeat(60) }), /<h1 class="pr-headline">H{60}<\/h1>/);
});

test('flash sale revealed: the offer is readable and focusable, announced, and the button is gone', () => {
  const html = renderToStaticMarkup(createElement(ScratchCard, { d: { ...D, bestDeal: { name: 'Holiday bundle', percentOff: 20 } }, startRevealed: true }));
  assert.match(html, /<div class="fs-offer" tabindex="-1" aria-hidden="false"><strong>Up to 20% off/);
  assert.match(html, /role="status">Up to 20% off\. Holiday bundle/);
  assert.ok(!html.includes('Reveal offer'));
});

test('strip view: a duplicated aria-hidden marquee before the grid; none without products', () => {
  const html = renderToStaticMarkup(shop({ items: SAMPLE_ITEMS, view: 'strip' }));
  const strip = html.match(/<div class="pr-marquee" aria-hidden="true">(.*?)<\/div>/)[1];
  assert.equal(strip.split('Holiday bundle').length - 1, 2);
  assert.ok(html.indexOf('pr-marquee') < html.indexOf('pr-grid'));
  assert.doesNotMatch(renderToStaticMarkup(shop({ items: [], view: 'strip' })), /pr-marquee/);
});

test('flash sale motion sits under no-preference', () => {
  const css = readFileSync(fileURLToPath(new URL('../src/invitations/invitations.css', import.meta.url)), 'utf8');
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{(?:[^{}]|\{[^}]*\})*\}/g, '');
  assert.doesNotMatch(outside, /animation:[^;]*(?:pr-marquee|fs-)|\.fs-canvas[^{]*\{[^}]*transition/);
  assert.match(css, /no-preference\) \{[^@]*\.pr-marquee-run \{[^}]*animation/);
});

test('deck view: a carousel region with one card per item, steppers outside the flip button, previous/next buttons', () => {
  const items = [...SAMPLE_ITEMS.slice(0, 6), { ...SAMPLE_ITEMS[0], id: 9, name: 'Gone', availability: 'soldout' }];
  const html = renderToStaticMarkup(shop({ items, view: 'deck' }));
  assert.match(html, /<div class="pr-deck" role="region" aria-label="Products" aria-roledescription="carousel">/);
  assert.equal((html.match(/<li class="pr-card/g) ?? []).length, 7);
  assert.equal((html.match(/aria-label="Quantity of /g) ?? []).length, 6);
  assert.equal((html.match(/Sold out/g) ?? []).length, 1);
  assert.equal((html.match(/<button[^>]*aria-pressed="false"/g) ?? []).length, 7);
  assert.doesNotMatch(html, /<button[^>]*aria-pressed[^>]*>(?:(?!<\/button>).)*(?:Add one|Sold out)/);
  assert.ok(html.indexOf('aria-label="Previous product"') > html.indexOf('pr-deck-track') && html.indexOf('aria-label="Next product"') > html.indexOf('aria-label="Previous product"'));
  assert.match(html, /<button type="button" class="pr-deck-nav" aria-label="Previous product">/);
  assert.doesNotMatch(renderToStaticMarkup(shop({ items: [], view: 'deck' })), /pr-deck/);
  assert.ok(renderToStaticMarkup(shop({ items: [], view: 'deck' })).includes('No products are listed yet. Please check back soon.'));
});

const MD = (over = {}, rsvpSlot = null) => renderToStaticMarkup(createElement(L.MenuDrop, { details: { ...D, ...over }, scheme, photos: [], style: {}, rsvpSlot }));

test('menu drop: board title, headline, fresh strip and button come first; ended removes the button', () => {
  const html = MD({}, shop({ items: SAMPLE_ITEMS, view: 'deck' }));
  const hero = html.match(/<header.*?<\/header>/s)[0];
  for (const s of ['Casa Bonita', 'Merry Christmas', 'Fresh today', 'Order now']) assert.ok(hero.includes(s), s);
  assert.ok(hero.indexOf('Casa Bonita') < hero.indexOf('Merry Christmas'));
  assert.match(MD({ headline: 'H'.repeat(60), businessName: 'B'.repeat(60) }), /<h1 class="pr-headline">H{60}<\/h1>/);
  assert.doesNotMatch(MD({ ended: true }), /Order now/);
});

test('menu drop: card flip and smooth scrolling sit under no-preference', () => {
  const css = readFileSync(fileURLToPath(new URL('../src/invitations/invitations.css', import.meta.url)), 'utf8');
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{(?:[^{}]|\{[^}]*\})*\}/g, '');
  assert.doesNotMatch(outside, /rotateY|transition[^;]*\.pr-face|\.pr-face[^{]*\{[^}]*transition/);
  assert.match(css, /no-preference\) \{[^@]*\.pr-flip\[aria-pressed\] \.pr-face \{[^}]*transition/);
  assert.doesNotMatch(css, /@media[^{]*(?:min|max)-width[^{]*\{[^}]*\.md2/);
});

test('list view: Reserve now per available reserve item, a stepper per order item, Sold out per sold-out item', () => {
  const items = [...SAMPLE_ITEMS, { ...SAMPLE_ITEMS[6], id: 9, name: 'Busy', availability: 'soldout' }];
  const html = renderToStaticMarkup(shop({ items, view: 'list' }));
  assert.match(html, /<ul class="pr-list">/);
  assert.equal((html.match(/<li class="pr-row/g) ?? []).length, 8);
  assert.equal((html.match(/<button type="button" class="btn btn-solid">Reserve now/g) ?? []).length, 1);
  assert.equal((html.match(/aria-label="Quantity of /g) ?? []).length, 6);
  assert.equal((html.match(/Sold out/g) ?? []).length, 1);
  assert.ok(html.includes('1-hour session') && html.includes('Book a time that suits you.'));
  assert.ok(renderToStaticMarkup(shop({ items: [], view: 'list' })).includes('No products are listed yet. Please check back soon.'));
  assert.doesNotMatch(renderToStaticMarkup(shop({ items: [], view: 'list' })), /pr-list/);
  assert.equal((renderToStaticMarkup(shop({ view: 'list' })).match(/<li class="pr-row/g) ?? []).length, 40); // MANY: long names
});

test('reserveQty keeps a higher quantity and otherwise books one', () => {
  assert.deepEqual([0, 1, 3].map(reserveQty), [1, 1, 3]);
});

const BK = (over = {}, rsvpSlot = null) => renderToStaticMarkup(createElement(L.BookSlot, { details: { ...D, ...over }, scheme, photos: [], style: {}, rsvpSlot }));

test('book a slot: appointment card with headline, business, address, prompt and a #shop button; ended removes the button', () => {
  const hero = BK({ cta: 'reserve' }).match(/<header.*?<\/header>/s)[0];
  for (const s of ['Casa Bonita', 'Merry Christmas', '1 Rizal St', 'Pick a service below', 'href="#shop"']) assert.ok(hero.includes(s), s);
  assert.ok(!BK({ address: '' }).includes('bk-where'));
  assert.match(BK({ headline: 'H'.repeat(60), businessName: 'B'.repeat(60) }), /<h1 class="pr-headline">H{60}<\/h1>/);
  assert.doesNotMatch(BK({ cta: 'reserve', ended: true }), /Reserve now/);
});

test('book a slot: no width media queries, motion only under no-preference', () => {
  const css = readFileSync(fileURLToPath(new URL('../src/invitations/invitations.css', import.meta.url)), 'utf8');
  assert.doesNotMatch(css, /@media[^{]*(?:min|max)-width[^{]*\{[^}]*\.(?:bk|pr-list)/);
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{(?:[^{}]|\{[^}]*\})*\}/g, '');
  assert.doesNotMatch(outside, /\.bk[^{]*\{[^}]*(?:animation|transition)/);
});

const { revealOnScroll } = await import(pathToFileURL(`${outdir}/invitations/layouts/Reveal.mjs`).href);
const RV = (over = {}, extra = {}) => renderToStaticMarkup(createElement(L.Reveal, { details: { ...D, ...over }, scheme, photos: [], style: {}, rsvpSlot: null, ...extra }));
const rvCover = { photos: ['/p/cover.jpg'], style: { cover: { photo: 0 } } };

test('reveal: a veiled cover stage with a Discover more button; no cover gives a logo or initial panel; ended uncovers it', () => {
  const html = RV({ cta: 'discover' }, rvCover);
  assert.match(html, /<section id="reveal" class="rv-stage" data-shown="false"[^>]*>(?:(?!<\/section>).)*<img [^>]*src="\/p\/cover.jpg"/s);
  assert.ok(html.includes('>Discover more</button>'));
  assert.match(html, /href="#reveal">Discover more<\/a>/);
  assert.match(RV({ logo: '/l.png' }), /rv-panel[^>]*>.*<img [^>]*src="\/l.png"/s);
  assert.match(RV(), /<div class="rv-panel"[^>]*>C<\/div>/);
  const ended = RV({ cta: 'discover', ended: true }, rvCover);
  assert.match(ended, /data-shown="true"/);
  assert.doesNotMatch(ended, /Discover more/);
  assert.match(RV({ headline: 'H'.repeat(60), businessName: 'B'.repeat(60) }), /<h1 class="pr-headline">H{60}<\/h1>/);
});

test('reveal: the shop stays visible; blur and transition only under no-preference; phone sizing uses a container query', () => {
  assert.ok(RV({}, { rsvpSlot: createElement('p', null, 'Shelf') }).includes('<p>Shelf</p>'));
  const css = readFileSync(fileURLToPath(new URL('../src/invitations/invitations.css', import.meta.url)), 'utf8');
  const outside = css.replace(/@media \(prefers-reduced-motion: (?:no-preference|reduce)\) \{(?:[^{}]|\{[^}]*\})*\}/g, ''); // a reduce rule only stops motion
  assert.doesNotMatch(outside, /\.rv[^{]*\{[^}]*(?:animation|transition)/);
  assert.match(css, /no-preference\) \{[^@]*\.rv-frame img \{[^}]*transition/);
  assert.doesNotMatch(css, /@media[^{]*(?:min|max)-width[^{]*\{[^}]*\.rv/);
});

test('reveal: scroll reveal needs a scroll and 60% in view; hero text never uses the raw accent on the dark hero', () => {
  assert.deepEqual([[0.9, false], [0.5, true], [0.6, true], [1, true]].map(([r, s]) => revealOnScroll(r, s)), [false, false, true, true]);
  const css = readFileSync(fileURLToPath(new URL('../src/invitations/invitations.css', import.meta.url)), 'utf8');
  assert.doesNotMatch(css, /\.rv[^{]*\{[^}]*(?<![-\w])color: var\(--a\)/);
});

test('menu drop: the deck track is the containing block for its screen-reader spans, so they cannot widen the page', () => {
  const css = readFileSync(fileURLToPath(new URL('../src/invitations/invitations.css', import.meta.url)), 'utf8');
  assert.match(css, /\.pr-deck-track \{[^}]*position: relative/);
});

const CSS = readFileSync(fileURLToPath(new URL('../src/invitations/invitations.css', import.meta.url)), 'utf8');

test('the marquee does not reuse the photo carousel class: only carousel rules style .pr-strip', () => {
  const rules = [...CSS.matchAll(/(^|\n)\s*([^{}\n@][^{}]*)\{([^}]*)\}/g)].filter((m) => /\.pr-strip\b/.test(m[2]));
  assert.ok(rules.length > 0);
  for (const m of rules) assert.doesNotMatch(m[3], /overflow:\s*hidden|background|animation/, m[2]);
  assert.doesNotMatch(CSS, /@keyframes pr-strip/);
});

test('the four new templates show the whole message: no line-clamp', () => {
  for (const t of ['fs', 'md2', 'bk', 'rv']) assert.doesNotMatch(CSS.match(new RegExp(`\\.${t} \\.pr-message \\{[^}]*\\}`))?.[0] ?? '', /line-clamp/, t);
});

test('scratch coating repaints when the canvas gains or changes size, never when revealed or the same size', () => {
  assert.equal(needsPaint(null, 300, 150, false), true);
  assert.equal(needsPaint(null, 0, 0, false), false); // hidden: nothing to paint on yet
  assert.equal(needsPaint({ w: 0, h: 0 }, 300, 150, false), true); // shown after being mounted hidden
  assert.equal(needsPaint({ w: 300, h: 150 }, 300, 150, false), false); // keeps a partly scratched card
  assert.equal(needsPaint({ w: 300, h: 150 }, 320, 150, false), true);
  assert.equal(needsPaint(null, 300, 150, true), false);
});

test('an ended Reveal does not show the deal or percent offer', () => {
  const html = renderToStaticMarkup(createElement(L.Reveal, { details: { ...D, ended: true, hasPromoCode: true, promoPercent: 15, bestDeal: { name: 'Bundle', percentOff: 20 } }, scheme, photos: [], style: {}, rsvpSlot: null }));
  assert.ok(html.includes('Promo ended'));
  assert.doesNotMatch(html, /% off|Bundle/);
});
