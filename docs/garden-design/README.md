# The Garden design system

The colours, shapes, bees and logo that the Garden theme (`kandu/themes/garden/`) is drawn from. Open `index.html` in a
browser: a sample screen, every shape by day and by night, and controls that recolour them. The page is in Persian. It
is a workbench, not part of the dashboard: Kandu never loads it, and a change made on the page lasts until you close it.

- `src/color.js`: the colour engine. `src/modern.js`: the palettes and every shape. `src/app.js` and `src/page.html`: the page.
- `icons-LICENSE.txt`: the licences of the two signs that come from Lucide and Feather.
- `node docs/garden-design/build.mjs` writes `index.html`, `export/logo.svg` and `export/colors.json`.
- To change the look, change `src/`, build, then carry the new values to the theme's `theme.json`, `overview.js` and `logo.svg`.

## Colour

- Every colour is computed in OKLCH, a colour space where equal steps look equal. The neutrals, the brand colour and the
  ground all come from one base hue, honey (82).
- Eight families say who has to act: wait (grey), go (pink), work (blue), you (orange), trouble (red), honey (yellow, for
  what is done and for the bees), queen (a full, bright yellow with no pale end, for her and her home) and debt (garden green, a spanner on it).
- Colour says who has to act and shape says what is going on. States of one family share a colour and differ in shape and sign.
- Red means a real problem, nothing else.
- Text and buttons have a contrast of at least 4.5, by day and by night. The page shows this live for the colours
  chosen on it; `tests/test_theme.py` checks the colours the theme ships.
- Known limit: for red-green colour blindness, go and wait are 3.8 apart (OKLab x100), where the aim is 8. Their shapes and signs differ.

## Shapes

- No outlines. Light comes from above: each fill runs from a lighter neighbouring hue to its own colour.
- Every shape sits on one 96-unit grid and is drawn at one scale. Never scale a single shape by itself: a sprout is smaller than a flower.
- A finished task is one cell of a honeycomb: a regular hexagon with the flat side up, never squeezed.
- The hive is the queen's home. Awake, she stands on it with open wings; asleep, she lies on it.
- A bee at work stands on top of its task's flower.
- The logo is one honeycomb cell with a honey rim, dark inside, with the bee in it. The same drawing serves day and night.

## Type and page

- Headings are in Lalezar (SIL Open Font License, shipped with the theme) and everything else is in Vazirmatn.
- Dark is the default. The top bar is a plain panel, with no pattern and no colour of its own.
- Short numbers in Persian use the word's first letter: «م» for million, «ه» for thousand. English uses M and K.
- The names of things come from Kandu's own vocabulary; the design system adds none.
