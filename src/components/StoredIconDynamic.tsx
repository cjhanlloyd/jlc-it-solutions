import { DynamicIcon } from 'lucide-react/dynamic';
import type { LucideIcon } from 'lucide-react';
import { isKnownIcon, toKebab } from './icon-name';

/** The stored icon itself; loaded on demand by StoredIcon, so the ~1,600-icon map stays out of every page's first download. */
export default function StoredIconDynamic({ name, fallback: Fallback, className }: { name: string; fallback: LucideIcon; className?: string }) {
  if (!isKnownIcon(name)) return <Fallback className={className} />;
  return <DynamicIcon name={toKebab(name) as never} className={className} fallback={() => <Fallback className={className} />} />;
}
