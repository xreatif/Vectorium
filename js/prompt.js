// The canvases and style names must match skill/SKILL.md.
export const RATIOS = { '1:1': '0 0 64 64', '4:3': '0 0 96 72', '16:9': '0 0 128 72' };
export const STYLES = ['Line', 'Solid', 'Flat', 'Filled outline', 'Duotone'];

/** Colors from a Color Hunt link, which carries them in its address, or from hex codes typed by hand. */
export function readPalette(text) {
  const link = text.match(/colorhunt\.co\/palette\/((?:[0-9a-f]{6})+)(?![0-9a-z])/i);
  if (link) return link[1].toLowerCase().match(/.{6}/g).map((hex) => `#${hex}`);
  const words = text.trim().split(/[\s,;]+/);
  return words.every((word) => /^#?[0-9a-f]{6}$/i.test(word)) ? words.map((word) => `#${word.replace('#', '').toLowerCase()}`) : [];
}

/** The theme comes last, so it can be typed right after pasting. */
export function conceptPrompt({ ratio, style, colors }) {
  const palette = colors.length ? colors.join(' ') : 'choose 4 hex colors that suit the theme and use them for every concept';
  return `You are a professional icon designer for microstock. Suggest icon concepts for the theme at the end of this message.

Settings for every concept:
- Aspect ratio: ${ratio}, viewBox="${RATIOS[ratio]}"
- Style: ${style}
- Color palette: ${palette}

Write a numbered list. For each concept, give:
- Name, and search keywords in English
- Main object and its silhouette
- At most 4 supporting details
- Composition: position, rough size, and order from front to back
- Color of each part. Parts that overlap must have different colors.

Rules:
- Every concept shows a different object or composition, and all of them look like one set.
- Each concept must be possible within 80 path points, without text, gradients or transparency.
- Do not write code or generate images yet. Wait until I pick a number.
- When I pick a number, write the SVG code for that concept with the vectorium-icon skill. Use these settings and do not ask about them again.
- Answer in the language I use for the theme. If the theme is empty, ask me for it first.

Number of concepts: 10
Theme: `;
}
