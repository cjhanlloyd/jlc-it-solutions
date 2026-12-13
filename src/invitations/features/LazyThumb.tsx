// Guest-photo moderation thumbnail, shared by the admin portal and the manage page. Each caller supplies its own
// authenticated loader (a data: URL; the site CSP allows data: images, not blob:); it runs once the thumbnail scrolls into view.
import React from 'react';

export default function LazyThumb({ load, k, alt, className }: { load: () => Promise<string>; k: string | number; alt: string; className: string }) {
  const [src, setSrc] = React.useState('');
  const [seen, setSeen] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  const loader = React.useRef(load);
  loader.current = load;
  React.useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setSeen(true);
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  React.useEffect(() => {
    if (!seen) return;
    let live = true;
    loader.current().then((u) => { if (live) setSrc(u); }, () => {});
    return () => { live = false; };
  }, [k, seen]);
  return src ? <img src={src} alt={alt} className={`${className} object-cover`} /> : <div ref={box} role="img" aria-label={`${alt} (loading)`} className={className} />;
}
