# Vectorium

Turn SVG code into clean SVG and EPS files for microstock. Vectorium runs in your browser, and your drawings are never uploaded.

**Open it:** https://xreatif.github.io/Vectorium/

## Use

1. Give your AI chat [`skill/SKILL.md`](skill/SKILL.md) as a skill or as instructions. This is needed only once.
2. Click **Create prompt**, choose the ratio, style and palette, then paste the prompt into the chat and type your theme.
3. Pick a concept by its number, and the chat writes the SVG code.
4. Paste the code into Vectorium and change the colors if you like.
5. Download the SVG or EPS.

## Output

- Shortest side is 4000 px, with the ratio of the original `viewBox`
- Transparent artboard and solid RGB colors
- Strokes converted to shapes

## Run locally

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080. Opening `index.html` directly does not work.

## Test

```bash
npm install
npm test
npm run test:e2e   # needs Chrome
```

## Third-party licenses

PathKit, colord and Google Sans Flex are included in `vendor/` with their licenses.
