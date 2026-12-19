# Kropka

[![CI](https://github.com/wiecznyPoszukiwacz/kropka/actions/workflows/ci.yml/badge.svg)](https://github.com/wiecznyPoszukiwacz/kropka/actions/workflows/ci.yml)

*Kropka* is Polish for "dot". It is a dot-matrix display for the web: a custom element that renders a grid of dots on a canvas, plus a small layer-based UI (text, windows, a cursor) that draws onto it.

Live demos:

| [![Operator console](demo/thumbs/console.png)](https://wiecznyposzukiwacz.github.io/kropka/) | [![Game of Life](demo/thumbs/life.png)](https://wiecznyposzukiwacz.github.io/kropka/life.html) | [![WebAssembly](demo/thumbs/bfs.png)](https://wiecznyposzukiwacz.github.io/kropka/bfs.html) | [![How it works](demo/thumbs/explain.png)](https://wiecznyposzukiwacz.github.io/kropka/explain.html) |
|:---:|:---:|:---:|:---:|
| [Operator console](https://wiecznyposzukiwacz.github.io/kropka/) | [Game of Life](https://wiecznyposzukiwacz.github.io/kropka/life.html) | [WebAssembly](https://wiecznyposzukiwacz.github.io/kropka/bfs.html) | [How it works](https://wiecznyposzukiwacz.github.io/kropka/explain.html) |

![Operator console demo: a tank with pump and valve, control buttons, a trend chart and an event log in four windows, next to a 1:1 pixel view of the same buffer](docs/demo.png)

Nothing in that picture is HTML. There is one `<canvas>` and one `Uint8Array`; the text, the windows, the buttons, the chart and the mouse cursor are all drawn dot by dot. The demo is the operator console of a simulated pump station — click the buttons, drag the windows, trip an alarm.

## How it works

### 1. A display is a buffer

A display is `cols × rows` bytes. Each byte is one dot, and its value is an index into the theme's color palette, not a color.

![A small display next to the same buffer written out as numbers](docs/buffer.png)

Anything that can fill a `Uint8Array` can draw on the display. The buffer is attached without copying, so several displays can show the same memory.

### 2. Layers are composited into that buffer

A layer is a rectangle with its own small buffer. The compositor flattens all layers into the display buffer in z-order. A layer pixel can be opaque, transparent, or *invert* — it flips whatever is underneath, which is how the cursor stays visible on any background.

![Four layers shown separately, and the composited result](docs/layers.png)

Layers nest: a window is a layer whose frame, title and content are child layers.

### 3. Only the changed dots are repainted

When a layer moves or its content changes, it reports a dirty rectangle. The display checks only that area and repaints the dots in it whose value changed. Below, the red box marks the area checked at each step.

![Animation: a counter ticks and a window slides; a red box marks the checked area](docs/dirty-rect.gif)

## Why canvas and not CSS

CSS can imitate the look: a pixel font, some borders, a grid overlay. It cannot give you the model. Here the buffer is the source of truth and windows are just one program that writes to it. That is what makes these possible:

- **Any source.** A game loop, a simulation or a WebAssembly module can write straight into the buffer. The [WebAssembly demo](https://wiecznyposzukiwacz.github.io/kropka/bfs.html) renders a Rust engine's memory in place, without copying.
- **Shared memory.** Two displays with different themes can render the same buffer, as the 1:1 view in the demo does.
- **Per-dot operations.** Inversion, line drawing and hit-testing work on dots, not on DOM elements.
- **Scale.** A 300 × 200 display is 60,000 dots. As DOM nodes that is heavy; as one canvas that repaints only the dots that changed it is cheap.

## Install

```sh
npm install kropka
```

> Not on npm yet — until the first release, clone the repository and run `npm run build:lib`.

The package is ES modules only and ships its type declarations. It has two entry points: `kropka` is the bare display, `kropka/ui` adds layers, windows and fonts. `kropka` defines a custom element class, so it needs a browser (or a DOM shim) to load; `kropka/ui` has no such requirement.

## Using the bare display

```ts
import { DotDisplay, Theme, ColorPalette } from 'kropka'

DotDisplay.define()

const cols = 64
const rows = 32
const palette = new ColorPalette('#0e0700', ['#2a1000', '#ffb000'], 0.4)

const display = document.querySelector('dot-display') as DotDisplay
display.init(new Theme({ palette, dotSize: 6 }), cols, rows)

const buffer = new Uint8Array(cols * rows)
display.setData(buffer)

// Light one dot and repaint just that dot.
buffer[5 * cols + 10] = 1
display.forceUpdate({ x: 10, y: 5, w: 1, h: 1 })
```

The display also dispatches pointer events in grid coordinates (`dot:pointermove`, `dot:click`, …).

Sizes in a `Theme` are CSS pixels. The display converts them to whole device pixels, so dots stay sharp and equal on HiDPI screens, with fractional scaling and under browser zoom.

## Using the layer UI

```ts
import { DotDisplay, ColorPalette } from 'kropka'
import { LayerCompositor, DecoratedWindowLayer, TextLayer, WindowManager, UiTheme } from 'kropka/ui'

DotDisplay.define()

const cols = 120
const rows = 60
const palette = new ColorPalette('#0e0700', ['#2a1000', '#ffb000'], 0.4)
const theme = new UiTheme({ palette, dotSize: 6, defaultFont: '5x7' })

const display = document.querySelector('dot-display') as DotDisplay
display.init(theme, cols, rows)

// The compositor owns the buffer. attach() makes the display show it, repaint
// what the layers report as changed, and pass pointer events to the layers.
const compositor = new LayerCompositor(cols, rows, theme)
compositor.attach(display)

const win = compositor.createLayer({ x: 10, y: 8, w: 60, h: 30, LayerClass: DecoratedWindowLayer })
win.title = 'HELLO'

const label = win.createLayer({ x: win.contentX, y: win.contentY + 4, w: win.contentW, h: 7, LayerClass: TextLayer })
label.text = 'dot by dot'

// Press on a window to focus it and bring it to the front; drag to move it.
const windows = new WindowManager()
windows.register(win)
windows.subscribeCompositor(compositor)

// Any number of listeners can watch the same events.
compositor.on('click', event => console.log(event.displayX, event.displayY, event.layer))
```

## Layout

| Directory | Contents |
|---|---|
| `src/display/` | The bare display: `DotDisplay`, `Theme`, `ColorPalette`. Depends on nothing else. |
| `src/ui/` | Layers, the compositor, the window manager, bitmap fonts and `UiTheme`. Depends on `display/`. |
| `wasm/bfs/` | The Rust engine behind the WebAssembly demo, with its compiled module in `pkg/`. Rebuild with `npm run wasm:build` (needs `wasm-pack`). |
| `test/` | Unit tests (Vitest). Run with `npm test`. |
| `demo/` | The operator console demo, a Game of Life that writes straight into the buffer, the WebAssembly demo, and the "how it works" page the pictures above come from. |

## Running the demos

```sh
npm install
npm run dev
```

Then open the address Vite prints. `/` is the operator console of a simulated pump station: click the buttons or use `P` `V` `H` `A` `+` `-`, drag windows with the mouse, switch focus with Tab, move the focused window with the arrow keys. `/explain.html` shows the three scenes above live — you can click dots in the first one. `/life.html` runs Conway's Game of Life straight in a layer's buffer, with a window composited on top and a second display showing the same memory. `/bfs.html` shows a breadth-first search written in Rust: the display reads the module's memory directly.

## Status

Early. The package is prepared but not published on npm yet, and the API may change.

## License

MIT
