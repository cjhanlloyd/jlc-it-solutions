// Reads width, height and type from the first bytes of a JPEG, PNG or WebP (link previews state the image size). Null if unrecognised.
export type ImageInfo = { width: number; height: number; type: 'image/jpeg' | 'image/png' | 'image/webp' };

export function imageSize(b: Uint8Array): ImageInfo | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1];
  const le16 = (i: number) => b[i] | (b[i + 1] << 8);
  const le24 = (i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  const str = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  const ok = (type: ImageInfo['type'], width: number, height: number) => (width > 0 && height > 0 ? { width, height, type } : null);
  if (b.length >= 24 && b[0] === 0x89 && str(1, 'PNG') && str(12, 'IHDR'))
    return ok('image/png', ((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19]) >>> 0, ((b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]) >>> 0);
  if (b.length >= 30 && str(0, 'RIFF') && str(8, 'WEBP')) {
    if (str(12, 'VP8X')) return ok('image/webp', 1 + le24(24), 1 + le24(27));
    if (str(12, 'VP8L') && b[20] === 0x2f) return ok('image/webp', 1 + (b[21] | ((b[22] & 0x3f) << 8)), 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)));
    if (str(12, 'VP8 ')) return ok('image/webp', le16(26) & 0x3fff, le16(28) & 0x3fff);
    return null;
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return ok('image/jpeg', u16(i + 7), u16(i + 5));
      i += m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) ? 2 : 2 + u16(i + 2);
    }
  }
  return null;
}
