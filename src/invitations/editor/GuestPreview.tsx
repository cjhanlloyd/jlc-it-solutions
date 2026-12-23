// "Preview as a guest": the finished invitation full screen, from the saved data, with RSVP and uploads shown but disabled.
import React from 'react';
import { X } from 'lucide-react';

export default function GuestPreview({ children, onClose, onContinue, title = 'Preview as a guest' }: { children: React.ReactNode; onClose: () => void; onContinue?: () => void; title?: string }) {
  const close = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[70] flex flex-col bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2">
        <p className="truncate text-sm font-bold text-slate-900">{title}</p>
        <div className="flex gap-2">
          {onContinue && <button type="button" onClick={onContinue} className="min-h-11 rounded-full bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-700 cursor-pointer">Continue to checkout</button>}
          <button ref={close} type="button" onClick={onClose} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-slate-300 px-4 text-sm font-bold text-slate-800 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" aria-hidden="true" /> Close
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}

// Stands in for the guest page's RSVP form
export function DisabledRsvp() {
  return (
    <fieldset disabled className="space-y-3 text-center">
      <p>Guests reply here once your invitation is live.</p>
      <button type="button" className="btn btn-solid" aria-disabled="true">Send RSVP</button>
    </fieldset>
  );
}
