// Longer pastes stay plain so typing never waits for the colours.
const MAX_LENGTH = 200_000;

const INSIDE = [
  ['string', /"[^"<]*"?|'[^'<]*'?/y],
  ['name', /[^\s=<>"'/?]+/y],
  ['space', /\s+/y],
  ['mark', /[^]/y],
];

/** Splits markup into lines of [kind, text] pairs. Joining every text gives back the input. */
export function highlight(text) {
  const lines = [[]];
  const add = (kind, value) => value.split('\n').forEach((part, i) => {
    if (i) lines.push([]);
    if (part) lines.at(-1).push([kind, part]);
  });
  if (text.length > MAX_LENGTH) {
    add('plain', text);
    return lines;
  }
  const opening = /<!--[^]*?(?:-->|$)|<[/?!]?[a-z][\w:.-]*/gi;
  let at = 0;
  for (let match; (match = opening.exec(text));) {
    add('plain', text.slice(at, match.index));
    at = opening.lastIndex;
    if (match[0].startsWith('<!--')) {
      add('comment', match[0]);
      continue;
    }
    add('tag', match[0]);
    // Read attributes up to the closing bracket, or up to the next tag when it is missing.
    while (at < text.length && text[at] !== '<') {
      const end = /[/?]?>/y;
      end.lastIndex = at;
      const close = end.exec(text);
      if (close) {
        add('tag', close[0]);
        at = end.lastIndex;
        break;
      }
      for (const [kind, pattern] of INSIDE) {
        pattern.lastIndex = at;
        const token = pattern.exec(text);
        if (!token) continue;
        add(kind, token[0]);
        at = pattern.lastIndex;
        break;
      }
    }
    opening.lastIndex = at;
  }
  add('plain', text.slice(at));
  return lines;
}
