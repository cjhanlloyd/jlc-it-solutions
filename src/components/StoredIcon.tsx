import React from 'react';
import type { LucideIcon } from 'lucide-react';

const Dynamic = React.lazy(() => import('./StoredIconDynamic'));

/** Renders an icon chosen by admin-stored name; unknown or empty names show the fallback icon (also while the icon loads). */
export function StoredIcon({ name, fallback: Fallback, className }: { name?: string | null; fallback: LucideIcon; className?: string }) {
  if (!name) return <Fallback className={className} />;
  return (
    <React.Suspense fallback={<Fallback className={className} />}>
      <Dynamic name={name} fallback={Fallback} className={className} />
    </React.Suspense>
  );
}
