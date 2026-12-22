// Sales and lead events for Google Tag Manager: public/gtag.js sets up dataLayer and GTM forwards events to Analytics,
// subject to the visitor's consent. Events pushed before the tag loads wait in the queue.
type Item = { slug: string; name: string; productType: string };

export function track(event: 'view_item' | 'begin_checkout' | 'generate_lead', item?: Item, centavos = 0) {
  const w = window as unknown as { dataLayer?: unknown[] };
  const layer = (w.dataLayer ??= []);
  if (!item) { layer.push({ event }); return; }
  const price = centavos / 100;
  layer.push({ ecommerce: null }); // GA4: clear the previous item so its fields don't carry over
  layer.push({ event, ecommerce: { currency: 'PHP', value: price, items: [{ item_id: item.slug, item_name: item.name, item_category: item.productType, price }] } });
}
