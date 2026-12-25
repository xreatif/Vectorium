---
name: vectorium-icon
description: Writes the SVG code of one clean microstock icon, ready to paste into Vectorium. Use when the user asks for an icon, a themed icon set or a design element (business, school, science and so on) as SVG code. Also for requests in Indonesian, such as "buatkan ikon" or "kode vektor".
---

# Vectorium Icon

Turn the user's concept into the SVG code of one icon. The code will be pasted into Vectorium, which turns strokes into shapes and creates the SVG and EPS files.

## How to answer

1. Read the concept: object, theme, style and palette. If the style or palette is missing, choose one yourself. Ask only when the object is unclear.
2. Write one style line, for example: `Style: line 3, round caps, #1d3b53 and #f2a541`.
3. Count the path points with the table under "Path point limit" and write one points line, for example: `Points: 46`. If the count is over the limit, simplify the drawing first and count again.
4. Write one code block with one complete `<svg>`. Add no long comments and no explanation beyond these two lines.

Answer in the user's language. If the user asks for several icons, list the icon names, then draw the first one. Continue with one icon per answer when the user asks for the next. Use the same style line for every icon in a theme, so line weight, corners and colors match.

## Three styles

| Style | Rules |
|---|---|
| Line | `fill="none"`, one stroke color, `stroke-width` 3, `round` caps and joins. One fill color may be added as an accent. |
| Solid | Fill only, one color, no strokes. Details inside a shape are cut out as holes. |
| Flat | 3 to 5 solid colors. Make shadows with a darker color, not with transparency. |

The user may ask for another line weight or palette. Follow the request and keep it for the whole theme.

## Canvas

- Use `viewBox="0 0 64 64"`. Use another ratio, such as `0 0 96 64`, only when the user asks for it.
- Every part, including stroke width, stays between coordinates 4 and 60.
- The icon's longest side is about 48 to 56 units, and the icon looks balanced around the center (32, 32).
- Use whole coordinates or multiples of 0.5.
- Leave at least 2 units between parts, so the icon stays readable when small.

## Path point limit

This rule is strict. An icon with few points is cleaner, smaller and easier for a buyer to edit.

- Aim for 60 points or fewer.
- Never go over 80 points, whatever the style or subject. If the user asks for more detail, stay within 80 and choose the details that matter most.

Vectorium turns every stroke into an outline, so a stroked shape costs more than a filled one. Count each shape like this:

| Shape | Filled | Stroked |
|---|---|---|
| Straight line | - | 6 |
| Arc or single curve | - | 8 to 11 |
| Each extra corner in a stroked line | - | 3 |
| Circle or ellipse | 4 | 8 |
| Rectangle | 4 | 12 |
| Rounded rectangle | 8 | 16 |
| Polygon or path | 1 per corner or curve | about 3 per corner or curve |

A shape with both a fill and a stroke costs both numbers added together.

Rules that keep the count low:

- Use `circle`, `ellipse` and `rect` wherever they fit. Never redraw them as a `path`.
- Draw a curve with one `A` or `C` command per bend. Never build a curve from short straight lines or from many small curves.
- Put path points only at corners and where a curve changes direction. Remove any point that does not change the shape.
- Use at most 12 drawing commands in one `path`.
- Repeat a detail, such as gear teeth, rays, windows or leaves, at most 8 times.
- Leave out any detail smaller than 3 units, along with texture, hatching and wobbly hand-drawn edges.

When the count is too high, fix it in this order: remove the smallest details, repeat details fewer times, replace paths with basic shapes, then turn small stroked shapes into filled ones.

## Elements you may use

`svg`, `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon` and `title`.

Write color and stroke attributes on the element itself, or on `<svg>` and `<g>` to be inherited. Colors are always six-digit hex. `transform` may be used with `translate`, `scale` or `rotate`.

## What you must not use

- `text`, `image`, `use`, `symbol`, `style`, `script` and animations.
- Gradients, patterns, filters, masks, `clip-path` and markers.
- `opacity` below 1 and `rgba` colors.
- `stroke-dasharray`. Draw each dash as its own line.
- A background rectangle. The background must be transparent.
- White shapes that imitate a hole.
- Logos, brands, famous characters, lettering and the style of a particular artist.

## Making a hole

Put the outer shape and the hole in one `path` with `fill-rule="evenodd"`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" id="icon-location-pin" viewBox="0 0 64 64">
  <path fill="#1d3b53" fill-rule="evenodd" d="M32 6A20 20 0 0 1 52 26C52 40 32 58 32 58C32 58 12 40 12 26A20 20 0 0 1 32 6ZM32 18A8 8 0 0 0 32 34A8 8 0 0 0 32 18Z"/>
</svg>
```

## Drawing recognizable objects

- Decide on the main silhouette first, then add at most four details that make the object distinctive.
- Build from basic shapes. Use `path` only when basic shapes are not enough.
- Parts that belong together overlap slightly. Do not let them merely touch at the edge.
- Close every filled shape with `Z`.
- Every icon needs a different object or composition. Do not make a new icon by changing only the colors.

## Check before you answer

- The points line is there, and the count is 60 or fewer, or at the very most 80.
- There is only one `<svg>`, and every tag is closed.
- The icon's `id` is in English, in lowercase with hyphens, for example `icon-microscope`.
- Nothing from the forbidden list is used.
- No part leaves the area between 4 and 60.
- The object is still recognizable when you imagine it at 32 pixels.

## Example answer

Concept: "microscope icon, science theme, line style with an orange accent"

Style: line 3, round caps, #1d3b53 and #f2a541

Points: 50

```svg
<svg xmlns="http://www.w3.org/2000/svg" id="icon-microscope" viewBox="0 0 64 64" fill="none" stroke="#1d3b53" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
  <rect x="26" y="8" width="12" height="24" rx="3" fill="#f2a541" transform="rotate(-25 32 20)"/>
  <path d="M40 18A19 19 0 0 1 42 52"/>
  <path d="M24 42H40"/>
  <path d="M12 54H52"/>
  <path d="M32 42V54"/>
</svg>
```
