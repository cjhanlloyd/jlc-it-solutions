// Path routes of the public site and redirects from legacy URLs. No React imports: the node tests load this file directly.
export type PolicyKind = 'terms' | 'refund-policy' | 'privacy';

export type Route =
  | { page: 'home' } | { page: 'designs' } | { page: 'promoPages' } | { page: 'design'; slug: string } | { page: 'customise'; slug: string }
  | { page: 'services' } | { page: 'about' } | { page: 'contact' }
  | { page: 'order'; ref: string } | { page: 'track' } | { page: 'manage' } | { page: 'edit' } | { page: 'account' } | { page: 'reviews' } | { page: 'policy'; kind: PolicyKind }
  | { page: 'checkin' } | { page: 'pass'; code: string } | { page: 'raket' }
  | { page: 'occasion'; key: OccasionKey } | { page: 'guides' } | { page: 'guide'; slug: string }
  | { page: 'notFound' };

const SITE = ' | JLC Solutions';

// Occasion landing pages and guides: their address, title and search description (the page bodies load with the page).
export type OccasionKey = 'wedding' | 'debut' | 'birthday';
export const OCCASION_PAGES: Record<OccasionKey, { path: string; productType: string; title: string; description: string }> = {
  wedding: { path: 'wedding-invitations', productType: 'wedding_invitation', title: 'Digital Wedding Invitations with RSVP' + SITE,
    description: 'Digital wedding invitations from ₱299 with RSVP, map, entourage and countdown. Pay with GCash or Maya and share one link with your guests.' },
  debut: { path: 'debut-invitations', productType: 'debut_invitation', title: 'Digital Debut Invitations for an 18th Birthday' + SITE,
    description: 'Digital debut invitations from ₱299 with RSVP, 18 roses and 18 candles lists, map and countdown. Pay with GCash or Maya and share one link.' },
  birthday: { path: 'birthday-invitations', productType: 'birthday_invitation', title: 'Digital Birthday Invitations with RSVP' + SITE,
    description: 'Digital birthday invitations from ₱299 for kids and milestone birthdays, with RSVP, map and countdown. Pay with GCash or Maya and share one link.' },
};
export const GUIDES: { slug: string; occasion: OccasionKey; title: string; description: string }[] = [
  { slug: 'debut-invitation-wording', occasion: 'debut', title: 'Debut Invitation Wording: Samples for 18 Roses and 18 Candles' + SITE,
    description: 'Debut invitation wording samples in English and Tagalog, plus how to word the 18 roses, 18 candles and 18 treasures, dress code and RSVP.' },
  { slug: 'wedding-invitation-wording', occasion: 'wedding', title: 'Wedding Invitation Wording in English and Tagalog' + SITE,
    description: 'Filipino wedding invitation wording samples in English and Tagalog: the opening line, principal sponsors, dress code, gifts and RSVP.' },
];
export const PAGE_META: Record<Route['page'], { title: string; description: string }> = {
  home: { title: 'Digital Invitations with RSVP, Pay with GCash' + SITE, description: 'Digital invitations for weddings, debuts and birthdays from ₱299. Personalise a design, pay with GCash or Maya, share one link and collect RSVPs.' },
  designs: { title: 'Wedding, Debut and Birthday Invitation Designs' + SITE, description: 'Browse digital invitation designs for weddings, debuts and birthdays, each with RSVP, map and countdown, from ₱299.' },
  promoPages: { title: 'Promo Pages for Small Businesses' + SITE, description: 'A seasonal greeting page for your business with your products, promo code and an order form. Share one link; customers order or reserve from their phone.' },
  design: { title: 'Invitation Design' + SITE, description: 'See this digital invitation design and personalise it with your event details.' },
  customise: { title: 'Customise Your Invitation' + SITE, description: 'Add your event details, preview your invitation live and place your order.' },
  services: { title: 'IT Services' + SITE, description: 'IT consulting, custom software and networks from JLC Solutions, with clear pricing.' },
  about: { title: 'About Us' + SITE, description: 'Who we are: a small, client-focused team making digital invitations and IT solutions.' },
  contact: { title: 'Contact Us' + SITE, description: 'Get in touch with JLC Solutions or send us an inquiry about your project.' },
  order: { title: 'Your Order' + SITE, description: 'Your invitation order: status, payment QR code and your invitation link.' },
  track: { title: 'Track Your Order' + SITE, description: 'Look up the status of your digital invitation order with your reference.' },
  edit: { title: 'Edit Your Invitation' + SITE, description: 'Edit your invitation, preview it as your guests will see it and place your order.' },
  manage: { title: 'Manage Your Invitation' + SITE, description: 'Get a link to manage your invitation, edit details and view RSVPs.' },
  account: { title: 'My Account' + SITE, description: 'Sign in with your email to see your invitations, share their links and manage your guests.' },
  reviews: { title: 'Customer Reviews' + SITE, description: 'What our clients say about their digital invitations from JLC Solutions.' },
  checkin: { title: 'Guest Check-in' + SITE, description: 'Door-phone check-in for event staff.' },
  pass: { title: 'Entry Pass' + SITE, description: 'A guest entry pass for an event.' },
  policy: { title: 'Policies' + SITE, description: 'Terms of service, refund policy and privacy policy of JLC Solutions.' },
  occasion: { title: 'Digital Invitations' + SITE, description: 'Digital invitations with RSVP you personalise, pay for with GCash or Maya and share with one link.' },
  raket: { title: 'Make Your Template Interactive' + SITE, description: 'Bought a JLC Solutions Canva template on Raket.ph? Get the interactive version with RSVP, map and countdown, 10% off.' },
  guides: { title: 'Invitation Guides and Wording Samples' + SITE, description: 'Free guides for Filipino celebrations: invitation wording samples in English and Tagalog for weddings, debuts and birthdays.' },
  guide: { title: 'Invitation Guide' + SITE, description: 'A guide to wording and sending your digital invitation.' },
  notFound: { title: 'Page Not Found' + SITE, description: 'This page could not be found. Browse our invitation designs or go to the homepage.' },
};

// #/<tab> links of the old hash-routed site → their new paths.
const LEGACY_TABS: Record<string, string> = {
  shop: '/', home: '/services', services: '/services', pricing: '/services#pricing', why: '/services#why',
  about: '/about', contact: '/contact', inquiry: '/contact',
};
const STATIC: Record<string, Route> = {
  designs: { page: 'designs' }, 'promo-pages': { page: 'promoPages' }, services: { page: 'services' }, about: { page: 'about' }, contact: { page: 'contact' },
  track: { page: 'track' }, checkin: { page: 'checkin' }, manage: { page: 'manage' }, edit: { page: 'edit' }, account: { page: 'account' }, reviews: { page: 'reviews' },
  guides: { page: 'guides' }, raket: { page: 'raket' },
  'wedding-invitations': { page: 'occasion', key: 'wedding' }, 'debut-invitations': { page: 'occasion', key: 'debut' }, 'birthday-invitations': { page: 'occasion', key: 'birthday' },
  terms: { page: 'policy', kind: 'terms' }, 'refund-policy': { page: 'policy', kind: 'refund-policy' }, privacy: { page: 'policy', kind: 'privacy' },
};
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const NOT_FOUND = { route: { page: 'notFound' } } as const;

function decode(s: string): string | null {
  try { return decodeURIComponent(s); } catch { return null; }
}

export function routeFor(pathname: string, hash: string): { route: Route } | { redirect: string } {
  const seg = pathname.split('/').filter(Boolean);
  if (seg.length === 0) {
    const tab = hash.split('?')[0].replace(/^#\/?/, '');
    if (own(LEGACY_TABS, tab)) return { redirect: LEGACY_TABS[tab] };
    return { route: { page: 'home' } }; // plain anchors (#how) and unknown hashes
  }
  if (seg[0] === 'invitations' && seg.length <= 2) return { redirect: seg[1] ? `/designs/${seg[1]}/customise` : '/designs' };
  if (seg.length === 1) return own(STATIC, seg[0]) ? { route: STATIC[seg[0]] } : NOT_FOUND;
  const value = decode(seg[1]);
  if (value === null) return NOT_FOUND;
  if (seg[0] === 'guides' && seg.length === 2) return GUIDES.some((g) => g.slug === value) ? { route: { page: 'guide', slug: value } } : NOT_FOUND;
  if (seg[0] === 'c' && seg.length === 2) return { route: { page: 'pass', code: value } };
  if (seg[0] === 'order' && seg.length === 2) return { route: { page: 'order', ref: value.toUpperCase() } };
  if (seg[0] === 'designs' && seg.length === 2) return { route: { page: 'design', slug: value } };
  if (seg[0] === 'designs' && seg.length === 3 && seg[2] === 'customise') return { route: { page: 'customise', slug: value } };
  return NOT_FOUND;
}

// Occasions with a landing page link there; any other occasion opens the filtered marketplace.
export function occasionHref(productType: string): string {
  const page = Object.values(OCCASION_PAGES).find((o) => o.productType === productType);
  return page ? `/${page.path}` : `/designs?occasion=${encodeURIComponent(productType)}`;
}

// The page's own title and description: occasion pages and guides have their own, every other page the one for its kind.
export function metaFor(route: Route): { title: string; description: string } {
  if (route.page === 'occasion') return OCCASION_PAGES[route.key];
  if (route.page === 'guide') return GUIDES.find((g) => g.slug === route.slug) ?? PAGE_META.guide;
  return PAGE_META[route.page];
}

// A legacy redirect keeps the visitor's query string (ad UTM parameters) unless the target has its own.
export function withSearch(target: string, search: string): string {
  if (!search || target.includes('?')) return target;
  const i = target.indexOf('#');
  return i < 0 ? target + search : target.slice(0, i) + search + target.slice(i);
}

// Old admin URLs (invite/reset query links, #/admin and #/login hashes) → the /admin portal; null for any other URL.
export function legacyAdminRedirect(href: string): string | null {
  const u = new URL(href);
  if (u.pathname !== '/') return null;
  for (const [param, page] of [['inviteToken', 'invite'], ['resetToken', 'reset']] as const) {
    const token = u.searchParams.get(param);
    if (token) return `/admin#/${page}?email=${encodeURIComponent(u.searchParams.get('email') ?? '')}&token=${encodeURIComponent(token)}`;
  }
  return ['#/admin', '#/login', '#/login/forgot-password'].includes(u.hash) ? '/admin' : null;
}
