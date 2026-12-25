# Vectorium

Turn SVG code into clean SVG and EPS files for microstock. Vectorium runs in your browser, and your drawings are never uploaded.

**Open it:** https://xreatif.github.io/vectorium/

## Use

1. Get the SVG code of one icon or flat background. To have an AI chat write it, give the chat [`skill/SKILL.md`](skill/SKILL.md) as a skill or as instructions.
2. Paste the code into Vectorium and change the colors if you like.
3. Download the SVG or EPS.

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
