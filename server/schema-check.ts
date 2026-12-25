/// <reference types="@cloudflare/workers-types" />
// Detects a live database that is behind the code: one schema marker per migration (its last table or column).
// Migrations run by hand on production, so a skipped one otherwise only shows up as a generic 500.

type Marker = { migration: string; table: string; column?: string } | { migration: string; dataOnly: true };

export const MIGRATION_MARKERS: Marker[] = [
  { migration: '0001_invitations', table: 'rsvps' },
  { migration: '0002_occasions', table: 'rsvps', column: 'kids_count' },
  { migration: '0003_orders_gcash', table: 'payment_settings' },
  { migration: '0003_orders_gcash', table: 'orders', column: 'updated_at' },
  { migration: '0004_remap_legacy', dataOnly: true }, // data remap only: nothing to detect
  { migration: '0005_design_marketing', table: 'products_designs', column: 'featured' },
  { migration: '0006_packages_content', table: 'faqs', column: 'category' },
  { migration: '0006_packages_content', table: 'orders', column: 'package_name' },
  { migration: '0007_custom_orders', table: 'orders', column: 'designer_notes' },
  { migration: '0007_custom_orders', table: 'order_proofs' },
  { migration: '0008_invitation_style', table: 'invitations', column: 'style' },
  { migration: '0009_new_designs', dataOnly: true }, // data only: five inactive designs
  { migration: '0010_design_sample_photos', table: 'products_designs', column: 'sample_photos' },
  { migration: '0011_premium_tier', table: 'music_tracks' },
  { migration: '0012_tier_prices', dataOnly: true }, // data only: tier packages, prices and descriptions
  { migration: '0013_accounts_guests', table: 'invitation_guests' },
  { migration: '0014_music_reviews_promos', table: 'reviews' },
  { migration: '0015_event_features', table: 'invitation_media' },
  { migration: '0016_weddings_list_prices', dataOnly: true }, // data only: original prices and five wedding designs
  { migration: '0017_phase1_prices', dataOnly: true }, // data only: new prices and longer time online
  { migration: '0018_rsvp_events', table: 'rsvps', column: 'events' },
  { migration: '0019_promo_pages', table: 'invitations', column: 'logo_key' },
  { migration: '0020_promo_designs', dataOnly: true }, // data only: four promo designs and three FAQs
  { migration: '0021_item_photos', table: 'campaign_item_photos' },
  { migration: '0022_promo_templates', dataOnly: true }, // data only: four more promo designs
  { migration: '0023_review_requests', table: 'orders', column: 'review_requested_at' },
  { migration: '0024_server_drafts', table: 'invitations', column: 'designer_notes' },
  { migration: '0025_music_categories', table: 'music_tracks', column: 'category' },
  { migration: '0026_draft_reminders', table: 'invitations', column: 'draft_reminded_at' },
  { migration: '0027_promo_customer_limit', table: 'promo_codes', column: 'max_uses_per_customer' },
];

/** Names of migrations whose marker is missing, in order, without duplicates. */
export async function missingMigrations(db: D1Database): Promise<string[]> {
  const checks = MIGRATION_MARKERS.filter((m): m is Extract<Marker, { table: string }> => 'table' in m);
  const tables = new Set(((await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>()).results || []).map((r) => r.name));
  const columns = new Map<string, Set<string>>();
  for (const t of new Set(checks.filter((c) => c.column && tables.has(c.table)).map((c) => c.table))) {
    const rows = (await db.prepare('SELECT name FROM pragma_table_info(?)').bind(t).all<{ name: string }>()).results || [];
    columns.set(t, new Set(rows.map((r) => r.name)));
  }
  const missing = checks.filter((c) => !tables.has(c.table) || (c.column && !columns.get(c.table)?.has(c.column))).map((c) => c.migration);
  return [...new Set(missing)];
}

export const migrationWarning = (missing: string[]) =>
  `The live database is missing ${missing.length === 1 ? 'migration' : 'migrations'} ${missing.join(', ')}. Run ${missing.length === 1 ? 'it' : 'them'} on the live database, then reload.`;
