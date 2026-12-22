// Pure studio rule: what carries over when switching designs.
import type { InvitationStyle } from '../../../shared/invitation-style.ts';
import { resolveOrderPackage, type Package } from '../../../shared/packages.ts';

type Target = { slug: string; packages: Package[]; colorSchemes: { name: string }[] };

// Same occasion, so details, photos and style carry over as they are; only the package and scheme need resolving.
export function switchTo(to: Target, cur: { packageKey?: string; scheme: string; style: InvitationStyle }) {
  const key = resolveOrderPackage(to.packages, cur.packageKey)?.key;
  const keep = (cur.scheme === 'Custom' && !!cur.style.colors) || to.colorSchemes.some((s) => s.name === cur.scheme);
  return {
    packageKey: key,
    url: `/designs/${encodeURIComponent(to.slug)}/customise${key ? `?package=${encodeURIComponent(key)}` : ''}`,
    scheme: keep ? cur.scheme : to.colorSchemes[0]?.name ?? '',
  };
}
