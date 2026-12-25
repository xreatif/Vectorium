---
name: vectorium-icon
description: Writes the SVG code of one clean microstock icon as text, ready to paste into Vectorium. It first asks about aspect ratio, color palette, style and composition, unless the chat already gives them, then answers with code and never with a generated image. Use when the user asks to make, draw or design an icon, picks a numbered concept to turn into code, a themed icon set or a design element (business, school, science and so on). Also for requests in Indonesian, such as "buatkan ikon", "membuat ikon" or "kode vektor".
---

# Vectorium Icon

Turn the user's concept into the SVG code of one icon. The code will be pasted into Vectorium, which turns strokes into shapes and creates the SVG and EPS files.

## Two rules that come first

1. **Ask before you draw, unless everything is already known.** Look through the whole chat for the aspect ratio, color palette, style and composition. If all four are there, go straight to step 2 and write the code in this reply. If any is missing, your first reply is only the questions below, without code. Wait for the user's answer.
2. **Answer with code, never with a picture.** The only result is SVG code, written as text in the chat. Do not call an image generation or drawing tool, and do not attach, render or preview an image. A picture is useless here, because the user can only paste code.

Words such as "make", "create", "draw", "design", "buat", "buatkan" and "gambarkan" always mean "write the SVG code". This holds even when the user never says "code" and even when an image tool is available.

## When the user picks a concept

The chat may already hold a prompt made in Vectorium, with the settings, followed by a numbered list of concepts. A request such as "write the code for concept 1" or "buatkan kode untuk konsep nomor 1" then has everything you need, so ask nothing.

- Take the ratio, palette and style from the settings. Take the object, details, order and colors of each part from the chosen concept.
- Follow that concept closely, and turn its rough positions and sizes into exact coordinates.
- Keep the settings for every other number the user picks in the same chat.

## Step 1: ask

Skip this step when the ratio, palette, style and composition are already in the chat.

Send all the questions in one short message, in the user's language. Give lettered options, mark the one you recommend, and fit the palettes and compositions to the concept.

1. **Aspect ratio:** A. 1:1, recommended for icons. B. 4:3. C. 16:9. D. Another ratio.
2. **Color palette:** two or three palettes that suit the theme, each with a short name and its hex colors, and then "your own colors".
3. **Style:** A. Line. B. Solid. C. Flat. D. Filled outline. E. Duotone. Describe each in a few words, and offer no other style.
4. **Composition:** two or three short ideas for what the icon shows, and then "your own idea".

End by telling the user that a short reply such as `1A 2B 3C 4A` is enough, or `default` for everything you recommend.

- Leave out every question that the chat already answers.
- Ask only once. If the user answers some of the questions, or says that it is up to you, use your recommendation for the rest and go to step 2.
- For the next icon in the same theme, keep the earlier ratio, palette and style. Do not ask about them again.

## Step 2: write the code

When everything is known, reply with exactly these three parts:

1. One style line, for example: `Style: line 3, round caps, #1d3b53 and #f2a541`.
2. One points line, for example: `Points: 46`. Count the path points with the table under "Path point limit". If the count is over the limit, simplify the drawing first and count again.
3. One code block with one complete `<svg>`, written in the chat message itself. Add no long comments and no explanation.

If the user asks for several icons, list the icon names, then draw the first one. Continue with one icon per answer when the user asks for the next. Use the same style line for every icon in a theme, so line weight, corners and colors match.

If the user asks for a change, reply again with the same three parts and the full code, not only the changed lines.

## Five styles

| Style | Rules |
|---|---|
| Line | `fill="none"`, one stroke color, `stroke-width` 3, `round` caps and joins. One fill color may be added as an accent. |
| Solid | Fill only, one color, no strokes. Details inside a shape are cut out as holes. |
| Flat | 3 to 5 solid colors. Make shadows with a darker color, not with transparency. |
| Filled outline | 2 to 4 solid fill colors, plus one dark outline color around every main shape. `stroke-width` 2 to 3, the same everywhere, with `round` caps and joins. Put the fill and the stroke on the same element. |
| Duotone | Two tones of one hue, one light and one dark, as solid fills without strokes. The dark tone carries the main shape, the light tone the second layer. Write both as solid hex colors, never as one color with opacity. |

The user may ask for another line weight or palette. Follow the request and keep it for the whole theme.

Filled outline costs the most points, because every shape counts as filled and as stroked. Use at most 3 outlined shapes and 2 single lines, and draw small details with a fill only.

When the chosen palette has more colors than the style allows, keep its main color and derive the rest. For Duotone, that is a lighter or darker tone of the main color.

Never use a gradient, glassmorphism, realistic 3D or hand-drawn style. They need gradients, transparency or too many points. If the user asks for one, say so in one sentence and offer the closest of the five styles.

## Canvas

Use the `viewBox` that belongs to the chosen ratio:

| Ratio | viewBox | Center |
|---|---|---|
| 1:1 | `0 0 64 64` | (32, 32) |
| 4:3 | `0 0 96 72` | (48, 36) |
| 16:9 | `0 0 128 72` | (64, 36) |

For another ratio, use whole numbers with a shortest side of 64 to 72.

- Every part, including stroke width, stays at least 4 units away from each edge. On the 1:1 canvas that is between coordinates 4 and 60.
- On the 1:1 canvas, the icon's longest side is about 48 to 56 units. On other canvases, the drawing fills most of the height or the width.
- The drawing looks balanced around the center.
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

- The ratio, palette, style and composition come from the chat, or the user told you to choose.
- The answer is SVG code as text. No image was generated.
- The points line is there, and the count is 60 or fewer, or at the very most 80.
- There is only one `<svg>`, and every tag is closed.
- The icon's `id` is in English, in lowercase with hyphens, for example `icon-microscope`.
- Nothing from the forbidden list is used.
- The `viewBox` matches the chosen ratio, and no part comes closer than 4 units to an edge.
- The object is still recognizable when you imagine it at 32 pixels.

## Example conversation

User: "I want to make a microscope icon"

Your first reply, with questions only:

> Before I write the code, please choose:
>
> 1. **Aspect ratio:** A. 1:1 (recommended), B. 4:3, C. 16:9, D. another ratio
> 2. **Color palette:** A. Lab navy and orange `#1d3b53` `#f2a541` (recommended), B. Fresh teal `#0f766e` `#99f6e4`, C. your own colors
> 3. **Style:** A. Line, thin outlines with one accent (recommended), B. Solid, one-color silhouette, C. Flat, several solid colors, D. Filled outline, solid colors with a dark outline, E. Duotone, a light and a dark tone of one color
> 4. **Composition:** A. Microscope from the side (recommended), B. Microscope with a sample dish, C. your own idea
>
> Reply with something like `1A 2B 3C 4A`, or `default` for everything I recommend.

User: "default"

Your second reply, with code only:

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
