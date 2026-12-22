// Design package rules. Dependency-free: used by the Cloudflare server and the React client.
import type { Tier } from './tiers.ts';
export type Package = {
  key: string;
  name: string;
  priceCentavos: number;
  inclusions: string[];
  kind: 'template' | 'custom';
  tier?: Tier; // absent = standard
  listPriceCentavos?: number; // original price shown struck through; display only, never charged
};

const KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const bad = (error: string) => ({ ok: false as const, error });

export function validatePackages(input: unknown): { ok: true; packages: Package[] } | { ok: false; error: string } {
  if (!Array.isArray(input) || input.length < 1 || input.length > 4) return bad('Each design needs 1 to 4 packages.');
  const packages: Package[] = [];
  for (const raw of input) {
    const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const key = typeof p.key === 'string' ? p.key : '';
    if (!KEY_RE.test(key) || key.length > 30) return bad('Package key must be lowercase letters, numbers and dashes (30 characters max).');
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    if (!name || name.length > 40) return bad('Package name is required (40 characters max).');
    const price = p.priceCentavos;
    if (typeof price !== 'number' || !Number.isInteger(price) || price < 1000 || price > 10000000) {
      return bad('Package price must be between ₱10 and ₱100,000.');
    }
    if (p.kind !== 'template' && p.kind !== 'custom') return bad('Package kind must be template or custom.');
    if (p.tier !== undefined && p.tier !== 'standard' && p.tier !== 'premium') return bad('Package tier must be standard or premium.');
    const incl = Array.isArray(p.inclusions) ? p.inclusions : [];
    if (!incl.every((s) => typeof s === 'string')) return bad('Package inclusions must be text.');
    const inclusions = (incl as string[]).map((s) => s.trim()).filter(Boolean);
    if (inclusions.length > 10 || inclusions.some((s) => s.length > 80)) {
      return bad('A package can have up to 10 inclusions of 80 characters each.');
    }
    const list = p.listPriceCentavos;
    if (list !== undefined && (typeof list !== 'number' || !Number.isInteger(list) || list <= price || list > 10000000)) return bad('Original price must be higher than the price.');
    packages.push({ key, name, priceCentavos: price, inclusions, kind: p.kind, ...(p.tier !== undefined && { tier: p.tier as Tier }), ...(list !== undefined && { listPriceCentavos: list as number }) });
  }
  if (new Set(packages.map((p) => p.key)).size !== packages.length) return bad('Package keys must be unique.');
  if (!packages.some((p) => p.kind === 'template')) return bad('Each design needs at least one package that can be ordered online.');
  return { ok: true, packages };
}

/** Lowest template price (what "From ₱x" shows). Assumes validated input. */
export function fromPrice(packages: Package[]): number {
  return Math.min(...packages.filter((p) => p.kind === 'template').map((p) => p.priceCentavos));
}

/** Original price of the cheapest template package (pairs with fromPrice), or null. */
export function fromList(packages: Package[]): number | null {
  const t = packages.filter((p) => p.kind === 'template');
  return t.length ? (saleOf(t.reduce((a, b) => (b.priceCentavos < a.priceCentavos ? b : a)))?.list ?? null) : null;
}

/** Sale display data when the package has a valid original price, else null. Display only: the price paid is always priceCentavos. */
export function saleOf(pkg: { priceCentavos: number; listPriceCentavos?: number }): { price: number; list: number; percent: number } | null {
  const list = pkg.listPriceCentavos;
  if (typeof list !== 'number' || !(list > pkg.priceCentavos)) return null;
  const percent = Math.round((1 - pkg.priceCentavos / list) * 100);
  return percent >= 1 ? { price: pkg.priceCentavos, list, percent } : null; // under 1% off is not shown as a sale
}

/** Exact key (any kind), else the first template package, else null. */
export function pickPackage(packages: Package[], key?: string): Package | null {
  return (key !== undefined && packages.find((p) => p.key === key)) || packages.find((p) => p.kind === 'template') || null;
}

/** Like pickPackage but never returns a custom package: exact template key, else the first template. */
export function resolvePackage(packages: Package[], key?: string): Package | null {
  return packages.find((p) => p.key === key && p.kind === 'template') || packages.find((p) => p.kind === 'template') || null;
}

/** For the order flow: exact key of any kind (custom included), else the first template, else null. */
export function resolveOrderPackage(packages: Package[], key?: string): Package | null {
  return packages.find((p) => p.key === key) || packages.find((p) => p.kind === 'template') || null;
}

/** The key a loaded draft must save: the package the editor shows, when its stored one was removed (checkout refuses that). */
export const repairedPackageKey = (stored: string | null | undefined, shown: Package | null): string | null => (shown && shown.key !== stored ? shown.key : null);
