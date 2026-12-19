// A QR code as an SVG built from React elements. Always near-black on white so it scans in any colour scheme.
import { qrPath } from './qr';

export default function QrCode({ text, label, px = 224, download }: { text: string; label: string; px?: number; download?: string }) {
  const { size, d } = qrPath(text);
  const svg = (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} width={px} height={px} shapeRendering="crispEdges" style={{ maxWidth: '100%', height: 'auto', background: '#fff' }}>
      <rect width={size} height={size} fill="#fff" />
      <path d={d} fill="#111" />
    </svg>
  );
  if (!download) return svg;
  return (
    <div className="flex flex-col items-start gap-3">
      {svg}
      <button type="button" onClick={() => downloadQrPng(text, download)}
        className="inline-flex min-h-11 items-center justify-center rounded-full border border-gold bg-white px-5 py-2.5 text-sm font-semibold text-ink hover:bg-sand cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">Download QR</button>
    </div>
  );
}

// Saves the code as a PNG (scaled up for print and screens) through a canvas.
export function downloadQrPng(text: string, filename: string) {
  const { size, d } = qrPath(text);
  const scale = Math.ceil(1024 / size);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * scale;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.scale(scale, scale);
  c.fillStyle = '#111';
  c.fill(new Path2D(d));
  canvas.toBlob((b) => {
    if (!b) return;
    const url = URL.createObjectURL(b);
    Object.assign(document.createElement('a'), { href: url, download: filename }).click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}
