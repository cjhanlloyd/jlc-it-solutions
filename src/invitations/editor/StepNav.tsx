// Back · Preview · Next. Fixed to the bottom on phones (the page leaves room for it), inline on desktop.
export default function StepNav({ onBack, onNext, nextLabel, onPreview, busy, btn }: { onBack?: () => void; onNext?: () => void; nextLabel: string; onPreview?: () => void; busy: boolean; btn: string }) {
  const ghost = 'min-h-11 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer';
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:pt-6 lg:backdrop-blur-none">
      <div className="mx-auto flex max-w-xl items-center gap-2 lg:max-w-none">
        {onBack && <button type="button" onClick={onBack} disabled={busy} className={ghost}>Back</button>}
        {onPreview && <button type="button" onClick={onPreview} disabled={busy} className={`${ghost} lg:hidden`}>Preview</button>}
        {onNext && (
          <button type="button" onClick={onNext} disabled={busy} aria-busy={busy}
            className={`ml-auto min-h-11 min-w-0 flex-1 rounded-full px-5 text-sm font-bold text-white shadow-lg disabled:opacity-60 cursor-pointer ${btn}`}>
            {busy ? 'Saving…' : nextLabel}
          </button>
        )}
      </div>
    </div>
  );
}
