// Premium background music: one looping track and a small round play/mute button.
// It tries to start on open; where the browser blocks sound until a tap, it starts on the guest's first tap or key press.
import { useEffect, useState, type RefObject } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { schemeVars, type Scheme } from './parts';

export type Music = { url: string; title: string; credit: string };
type Props = { music: Music; scheme: Scheme; ref: RefObject<HTMLAudioElement | null> };

// CC BY tracks must be credited; the line sits quietly at the end of the page, not over the invitation
export const needsCredit = (credit: string) => /\bCC BY\b/i.test(credit);

export default function MusicToggle({ music, scheme, ref }: Props) {
  const [playing, setPlaying] = useState(false);

  // Autoplay, and if the browser refuses, the first tap or key press anywhere starts it (unless the guest muted)
  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    let muted = false;
    const events = ['pointerdown', 'keydown', 'touchend'] as const;
    const stop = () => events.forEach((e) => document.removeEventListener(e, onFirst, true));
    const onFirst = (e: Event) => {
      stop();
      // A tap on the button itself is handled by the button, so it is not played and then paused at once
      if ((e.target as Element | null)?.closest?.('.music-toggle') || muted) return;
      audio.play().catch(() => {});
    };
    const onPause = () => { if (!document.hidden) muted = true; };
    audio.addEventListener('pause', onPause);
    audio.play().then(stop, () => events.forEach((e) => document.addEventListener(e, onFirst, { capture: true, passive: true })));
    return () => { stop(); audio.removeEventListener('pause', onPause); };
  }, [ref, music.url]);

  // Pause while the page is hidden; resume only if it was playing (a guest who muted stays muted).
  useEffect(() => {
    let resume = false;
    const onVisibility = () => {
      const audio = ref.current;
      if (!audio) return;
      if (document.hidden) { resume = !audio.paused; audio.pause(); }
      else if (resume) { resume = false; audio.play().catch(() => {}); }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [ref]);

  const toggle = () => {
    const audio = ref.current;
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  };

  return (
    <>
      <audio ref={ref} src={music.url} loop preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button type="button" className="music-toggle" style={schemeVars(scheme)} onClick={toggle} aria-label={playing ? 'Mute music' : 'Play music'}>
        {playing ? <Volume2 aria-hidden="true" size={20} /> : <VolumeX aria-hidden="true" size={20} />}
      </button>
      {needsCredit(music.credit) && <p className="music-credit" style={schemeVars(scheme)}>Music: {music.title} by {music.credit}</p>}
    </>
  );
}
