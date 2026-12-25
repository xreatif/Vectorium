import { toSvg } from './export.js';

const RESOLUTION = 400;

async function pixels(svg, width, height) {
  const image = new Image(width, height);
  image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    await image.decode();
  } finally {
    URL.revokeObjectURL(image.src);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height).data;
}

/** The shapes as pasted, rebuilt from parsed values and moved to where the finished icon sits. */
function originalSvg(shapes, placement, width, height) {
  const paths = shapes.map(({ d, matrix, fill, fillRule, stroke, strokeFirst }) => {
    const line = stroke
      ? `stroke="${stroke.color}" stroke-width="${stroke.width}" stroke-linecap="${stroke.cap}" stroke-linejoin="${stroke.join}" stroke-miterlimit="${stroke.miter}"`
      : '';
    return `<path transform="matrix(${matrix.join(' ')})" d="${d}" fill="${fill ?? 'none'}" fill-rule="${fillRule}" ${line} ${strokeFirst ? 'paint-order="stroke"' : ''}/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
    + `<g transform="matrix(${placement.join(' ')})">${paths.join('')}</g></svg>`;
}

/**
 * Share of painted pixels that clearly differ between the pasted shapes and the
 * finished icon, both drawn by the browser. Catches geometry faults the eye may miss.
 */
export async function difference(shapes, icon) {
  const width = RESOLUTION, height = Math.max(1, Math.round((RESOLUTION * icon.height) / icon.width));
  const [before, after] = await Promise.all([
    pixels(originalSvg(shapes, icon.placement, icon.width, icon.height), width, height),
    pixels(toSvg(icon), width, height),
  ]);
  let painted = 0, different = 0;
  for (let i = 0; i < before.length; i += 4) {
    if (!before[i + 3] && !after[i + 3]) continue;
    painted++;
    // Colours only count where both are opaque; edges differ slightly from antialiasing.
    let gap = Math.abs(before[i + 3] - after[i + 3]);
    if (before[i + 3] > 250 && after[i + 3] > 250) {
      for (let c = 0; c < 3; c++) gap = Math.max(gap, Math.abs(before[i + c] - after[i + c]));
    }
    if (gap > 140) different++;
  }
  return painted ? different / painted : 0;
}
