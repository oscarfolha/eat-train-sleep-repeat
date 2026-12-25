/**
 * Draw the splash image: the four words of the name, stacked, in the display font.
 *
 *   npm run splash:build
 *
 * Android 12+ cuts the splash to a circle, so the block stays close to square.
 */
import sharp from 'sharp';

const FONT = 'node_modules/@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf';
const SIZE = 768;
const LINE = SIZE / 4;
/** Same as `text` and `accent` in the dark theme (src/theme/tokens.ts). */
const WORDS = [
  ['Eat', '#F3F5EE'],
  ['Train', '#F3F5EE'],
  ['Sleep', '#F3F5EE'],
  ['Repeat', '#C6F432'],
];

const layers = await Promise.all(
  WORDS.map(async ([word, color], i) => ({
    input: await sharp({
      text: {
        text: `<span foreground="${color}">${word}</span>`,
        font: 'Space Grotesk Bold 200',
        fontfile: FONT,
        rgba: true,
        dpi: 72,
      },
    })
      .png()
      .toBuffer({ resolveWithObject: true }),
    row: i,
  })),
);
/** Baseline of each line; only "p" goes below it. */
const DESCENT = { Sleep: 0.21, Repeat: 0.21 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
// One line taller than the text, so no descender is cut; then trim and centre.
const block = await sharp({
  create: { width: SIZE, height: SIZE + LINE, channels: 4, background: CLEAR },
})
  .composite(
    layers.map(({ input, row }) => ({
      input: input.data,
      left: 0,
      top: Math.round((row + 1) * LINE - input.info.height + (DESCENT[WORDS[row][0]] ?? 0) * 200),
    })),
  )
  .png()
  .toBuffer();
await sharp(block)
  .trim({ background: CLEAR, threshold: 0 })
  .resize(SIZE, SIZE, { fit: 'contain', background: CLEAR })
  .png({ compressionLevel: 9 })
  .toFile('assets/images/splash-icon.png');
