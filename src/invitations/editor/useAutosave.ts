// Automatic saving for the editor: changes merge while the customer types, at most one request is in flight,
// changes made meanwhile queue and go next, and a failed save keeps its changes and retries with back-off.
import React from 'react';

export type SaveState = 'saved' | 'saving' | 'error';
// ok: saved. retry: offline or server trouble, try again later. fail: refused; wait for the next change or retry().
export type SendResult = 'ok' | 'retry' | 'fail';
type Changes = Record<string, unknown>;
type Timers = { set: (fn: () => void, ms: number) => unknown; clear: (id: unknown) => void };
const realTimers: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) };

// The top-level fields of next that differ from prev (same reference first, then by value).
export function changedFields(prev: Changes, next: Changes): Changes {
  const out: Changes = {};
  for (const k of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    if (Object.is(prev[k], next[k]) || JSON.stringify(prev[k]) === JSON.stringify(next[k])) continue;
    out[k] = next[k];
  }
  return out;
}

// Pure scheduler behind useAutosave (no React), so node tests can drive it with fake timers.
export function createSaver(send: (changes: Changes) => Promise<SendResult>, opts: { delayMs: number; maxDelayMs?: number; onState?: (s: SaveState) => void; timers?: Timers }) {
  const t = opts.timers ?? realTimers;
  let pending: Changes | null = null;
  let inFlight: Promise<void> | null = null;
  let timer: unknown = null;
  let failures = 0;
  let failed = false;
  const report = () => opts.onState?.(inFlight ? 'saving' : failed ? 'error' : pending ? 'saving' : 'saved');
  const clear = () => { if (timer != null) t.clear(timer); timer = null; };
  const schedule = (ms: number) => { clear(); timer = t.set(() => { timer = null; run(); }, ms); };

  function run() {
    if (inFlight || !pending) return;
    const batch = pending;
    pending = null;
    inFlight = (async () => {
      let r: SendResult;
      try { r = await send(batch); } catch { r = 'retry'; }
      inFlight = null;
      if (r === 'ok') {
        failures = 0;
        failed = false;
        if (pending && timer == null) run(); // changes made during the request, whose delay already passed
      } else {
        pending = { ...batch, ...pending }; // later changes win
        failed = true;
        if (r === 'retry') schedule(Math.min(opts.delayMs * 2 ** ++failures, opts.maxDelayMs ?? 30_000));
      }
      report();
    })();
    report();
  }

  return {
    change(patch: Changes) {
      pending = { ...pending, ...patch };
      schedule(opts.delayMs);
      report();
    },
    retry() { clear(); run(); },
    // Saves everything now and resolves true once nothing is left unsaved (false if a save failed).
    async flush(): Promise<boolean> {
      for (;;) {
        clear();
        if (!inFlight && !pending) return true;
        if (!inFlight) run();
        await inFlight;
        if (failed) return false;
      }
    },
  };
}

// payload: every saved field as it is now. The first payload seen while enabled is the baseline; later ones send their
// changed fields. save gets the merged changes; a non-2xx answer's { error } becomes message.
export function useAutosave(save: (changes: Changes) => Promise<Response>, payload: Changes, { delayMs = 800, enabled = true } = {}) {
  const [state, setState] = React.useState<SaveState>('saved');
  const [message, setMessage] = React.useState('');
  const saveRef = React.useRef(save);
  saveRef.current = save;
  const saver = React.useMemo(() => createSaver(async (changes) => {
    let res: Response;
    try { res = await saveRef.current(changes); } catch { setMessage('We could not reach the server. Retrying…'); return 'retry'; }
    if (res.ok) { setMessage(''); return 'ok'; }
    setMessage((await res.json().catch(() => null))?.error || 'Something went wrong.');
    return res.status >= 500 ? 'retry' : 'fail';
  }, { delayMs, onState: setState }), [delayMs]);
  const last = React.useRef<Changes | null>(null);
  React.useEffect(() => {
    if (!enabled) { last.current = null; return; }
    const prev = last.current;
    last.current = payload;
    if (!prev) return;
    const diff = changedFields(prev, payload);
    if (Object.keys(diff).length) saver.change(diff);
  });
  // settle: the server normalised these values (photo keys for data URLs); adopting them is not a change
  const settle = React.useCallback((patch: Changes) => { if (last.current) last.current = { ...last.current, ...patch }; }, []);
  return { state, message, retry: saver.retry, flush: saver.flush, change: saver.change, settle };
}
