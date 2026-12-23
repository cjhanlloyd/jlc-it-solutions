// "Step 2 of 5 · Look & photos" with a dot per step; steps up to done (other than the current one) can be jumped to.
import type { EditorStep } from './steps';

export const STEP_HEADING = 'ed-step-heading';

export default function StepBar({ steps, current, done, onJump }: { steps: EditorStep[]; current: number; done: number; onJump: (i: number) => void }) {
  return (
    <nav aria-label="Order steps" className="space-y-2">
      <h2 id={STEP_HEADING} tabIndex={-1} aria-live="polite" className="text-lg font-extrabold text-slate-900 font-display focus:outline-hidden">
        Step {current + 1} of {steps.length} · {steps[current].title}
      </h2>
      <ol className="flex items-center gap-1">
        {steps.map((s, i) => {
          const dot = `block h-2.5 w-2.5 rounded-full ${i === current ? 'bg-slate-900 ring-2 ring-slate-900 ring-offset-2' : i <= done ? 'bg-slate-500' : 'bg-slate-200'}`;
          return (
            <li key={s.id}>
              {i !== current && i <= done
                ? <button type="button" onClick={() => onJump(i)} aria-label={`Go to step ${i + 1}: ${s.title}`} className="flex h-11 w-11 items-center justify-center rounded-full cursor-pointer hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-slate-900"><span className={dot} /></button>
                : <span className="flex h-11 w-11 items-center justify-center" aria-current={i === current ? 'step' : undefined}><span className={dot} /></span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
