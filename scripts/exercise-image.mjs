/**
 * One look for every exercise drawing: trimmed, as large as it fits, centred in a
 * 4:3 tile on a soft white.
 */
import sharp from 'sharp';

export const TILE = { width: 640, height: 480 };
const PADDING = 20;
const QUALITY = 76;
/** Pure white glares in dark mode: scale it down to about #F0F0F0. */
const PAPER = 0.94;

/** Drawing file -> WebP tile. */
export async function exerciseTile(file) {
  const flat = await sharp(file).flatten({ background: '#ffffff' }).png().toBuffer();
  const inner = await sharp(flat)
    .trim({ background: '#ffffff', threshold: 24 })
    .resize(TILE.width - PADDING * 2, TILE.height - PADDING * 2, { fit: 'inside' })
    .png()
    .toBuffer();
  const tile = await sharp({ create: { ...TILE, channels: 3, background: '#ffffff' } })
    .composite([{ input: inner }])
    .png()
    .toBuffer();
  return sharp(tile).linear(PAPER, 0).webp({ quality: QUALITY }).toBuffer();
}
