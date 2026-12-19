# Changelog

## 0.9.1 — 2026-12-19

- Thumbnails for the four demos (`demo/thumbs/`). Every demo page ends with the same card
  navigation, replacing the text links, and the README shows the demos as a row of linked
  thumbnails.

## 0.9.0 — 2026-12-19

- The window demo is now an operator console for a simulated pump station: a TANK window with an
  animated process picture, a CONTROL window with clickable buttons, a TREND chart and an EVENTS
  log, with level alarms, automatic and manual mode, and a status bar. The simulation is a
  DOM-free module with unit tests; the button and the other widgets live in `demo/console/`.
- Demo keyboard handling no longer swallows every key. Only the console's own keys are handled,
  and never together with Ctrl, Alt or Meta, so reload and other browser shortcuts work.
  The focused window moves with the arrow keys; `h` `j` `k` `l` are gone, `H` is the heater.
- `?warmup=N` on the demo page runs N seconds of simulation before the first frame.

## 0.8.1 — 2026-12-19

- Debug mode: the fps label is removed from the canvas once debug is turned off. Before, only the
  red outline was cleaned up and the label stayed until something else painted over it.

## 0.8.0 — 2026-12-19

- `DotDisplay` draws in device pixels. Dot, gap and soft-gap sizes are converted with
  `devicePixelRatio` and rounded to whole device pixels, so dots stay sharp and equal on HiDPI
  screens, with fractional OS scaling and under browser zoom. The display follows changes of the
  ratio (zoom, moving the window to another screen): it watches a resolution media query and also
  checks the ratio on every repaint, then resizes the canvas and repaints everything.
- `Theme` sizes are still CSS pixels. With a fractional ratio the CSS size of the display can
  differ slightly from `cols × (dotSize + gap)`, because each dot is a whole number of device
  pixels. At ratio 1 the picture is unchanged.

## 0.7.0 — 2026-12-19

Breaking changes to the UI API, made before the first npm release.

- `LayerCompositor.on(name, callback)` replaces the single-callback setters. Any number of listeners
  can be added per event (`pointermove`, `pointerdown`, `pointerup`, `click`, `wheel`, `refresh`);
  it returns a function that removes the listener. Removed: `setOnPointerMove`, `setOnPointerDown`,
  `setOnPointerUp`, `setOnClick`, `setOnWheel`, `setOnRefresh`.
- `LayerCompositor.attach(display)` connects a display in one call — buffer, repaints and pointer
  events — checks that the sizes match, and returns a function that disconnects it.
  `subscribeEvents()` now returns an unsubscribe function too.
- `WindowManager` moves the dragged window itself. New options `draggable` and `clampToParent`
  (both on by default). `subscribeCompositor()` no longer takes over the compositor's pointer
  callbacks and returns an unsubscribe function. Removed: `dragOffX`, `dragOffY`.
- `DotDisplay.define(tag?)` registers the custom element and is safe to call more than once.

## 0.6.0 — 2026-12-19

- The repository is now a publishable npm package (not published yet). `npm run build:lib` compiles
  `src/` to `dist/` as ES modules with type declarations and source maps.
- Two entry points: `kropka` (the bare display) and `kropka/ui` (compositor, layers, window manager,
  `UiTheme`, `FontRegistry` and the built-in fonts, through the new `src/ui/index.mts`).
- `kropka/ui` no longer loads the `DotDisplay` element class, so it can be imported without a DOM.
- README: install section and a layer UI example; examples import from the package names.

## 0.5.0 — 2026-12-19

- Unit tests (Vitest, happy-dom): layer compositing and dirty rectangles, pointer event routing,
  `WindowManager`, the drawing and text layers, `ColorPalette`, color helpers, `FontRegistry`, and
  `DotDisplay` painting checked against a recording canvas context. Run with `npm test`.
- Linting with oxlint (`npm run lint`): explicit access modifiers, explicit return types, no `any`,
  no underscore-prefixed members. ESLint with typescript-eslint was not an option, as it does not
  support TypeScript 7 yet.
- CI workflow: type check, lint, tests and build on every push and pull request.
- Internal cleanup without behavior change: private members lost their underscore prefix, layer
  event handlers are looked up through a typed interface instead of `any`, and the `Window` and
  `ManagedWindow` types moved to `src/ui/WindowManager/types.mts`. The `LayerHit`,
  `LayerHandlerName` and `LayerEventHandlers` types are now exported.

## 0.4.1 — 2026-12-19

- "How it works" page and README: scene 3 now says that only the changed dots are repainted, and its
  counter shows how many dots changed inside the checked rectangle.

## 0.4.0 — 2026-12-19

- `DotDisplay` remembers what it last painted and repaints only the dots whose value changed,
  with or without a rect passed to `forceUpdate`. A buffer filled from outside (WebAssembly,
  a simulation) no longer costs a full repaint per frame. The first render after `init` or
  `setData` still paints everything; the picture is pixel-identical to the previous version.
  In the WebAssembly demo the render time per frame dropped from about 6.9 ms to about 0.2 ms.

## 0.3.1 — 2026-12-19

- WebAssembly demo: the wave front now moves at a constant speed. The engine floods whole distance
  rings instead of a fixed number of cells, and the page paces it by the clock (steps per second),
  so the speed no longer depends on the size of the wave or on the display's refresh rate.

## 0.3.0 — 2026-12-19

- `demo/bfs.html`: a breadth-first search written in Rust and compiled to WebAssembly fills the
  buffer; the bare display reads the module's memory in place, without copying.
- `wasm/bfs/`: the Rust engine (walls, wave front, distance bands, restart from any point) and its
  compiled module; `npm run wasm:build` rebuilds it.

## 0.2.0 — 2026-12-19

- `demo/life.html`: Conway's Game of Life writing directly into a layer's buffer, with a draggable
  window on top and a second display rendering the same buffer with another theme.
- Navigation links between the demo pages.

## 0.1.0 — 2026-12-19

- Initial import of the code from the playground project.
- `src/display/`: the bare dot-matrix display (`DotDisplay`, `Theme`, `ColorPalette`).
- `src/ui/`: layers, compositor, window manager, bitmap fonts and `UiTheme`
  (a `Theme` extended with a `FontRegistry`).
- `demo/`: window demo, run with `npm run dev`.
- `demo/explain.html`: a "how it works" page with three live scenes (buffer, layers, dirty rectangle).
- `README.md` with screenshots generated from the demo pages (`docs/`).
- GitHub Actions workflow that builds the demo and deploys it to GitHub Pages on every push to `main`.
