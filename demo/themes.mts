import { ColorPalette } from '../src/display/index.mjs'
import { FontRegistry } from '../src/ui/FontRegistry.mjs'
import { UiTheme } from '../src/ui/UiTheme.mjs'

/** Shared font role assignments used by all themes.
 *  All text roles resolved to the compact 5×7 bitmap font. */
const fontRoles5x7 = {
	[FontRegistry.TEXT]: '5x7',
	[FontRegistry.TITLE]: '5x7',
	[FontRegistry.SYSTEM]: '5x7',
}

// ── Palettes ──────────────────────────────────────────────────────────────────

/** Blue/teal Atari-style palette with soft-gap enabled. */
export const atariBlue = new ColorPalette(
	'#a8c4d8',
	['#90b8cc', '#1a2840'],
	0.5,
)

/** Classic amber phosphor CRT monitor — warm dark background, amber glow. */
export const amberPhosphor = new ColorPalette(
	'#0e0700',
	['#2a1000', '#ffb000', '#cc7700', '#ff6600', '#ffe066'],
	0.4,
)

/** Classic green phosphor CRT monitor — deep green background, bright green pixels. */
export const greenPhosphor = new ColorPalette(
	'#001200',
	['#002200', '#00ee44', '#009933', '#00ff88', '#aaffcc'],
	0.4,
)

/** High-contrast monochrome palette — no soft gap, crisp edges for 1:1 pixel view. */
export const monoCrisp = new ColorPalette(
	'#111111',
	['#222222', '#e8e8e8', '#aaaaaa', '#888888', '#ffffff'],
	0,
)

/** CGA-inspired 4-color palette (black background, cyan / magenta / white). */
export const cgaMagenta = new ColorPalette(
	'#000000',
	['#000000', '#ffffff', '#55ffff', '#ff55ff'],
	0,
)

/** Palette of the operator console demo: the Atari blue pair plus process colors.
 *  Indices: 0 off, 1 on, 2 water, 3 deep water / dim lines, 4 hot, 5 the inverse of hot.
 *  Layer.INVERT flips the lowest bit, so the pairs (2, 3) and (4, 5) are what the cursor
 *  turns into each other. */
export const consoleBlue = new ColorPalette(
	'#a8c4d8',
	['#90b8cc', '#1a2840', '#5d93b8', '#34668f', '#c8402c', '#f4dcb0'],
	0.5,
)

/** The console palette without soft gap and at full contrast, for the 1:1 pixel view. */
export const consoleMono = new ColorPalette(
	'#111111',
	['#222222', '#e8e8e8', '#5d93b8', '#8fb8d6', '#ff6a4d', '#ffe9c2'],
	0,
)

// ── Themes ────────────────────────────────────────────────────────────────────

/** Atari look: 4×4 dots, no gap, soft-gap blend on right-bottom edges. */
export const atari4x = new UiTheme({
	palette: atariBlue,
	dotSize: 4,
	gap: 0,
	softGapEdges: 'right-bottom',
	fontRoles: fontRoles5x7,
})

/** Amber phosphor CRT: 4×4 dots, soft-gap on right-bottom edges. */
export const amber4x = new UiTheme({
	palette: amberPhosphor,
	dotSize: 4,
	gap: 0,
	softGapEdges: 'right-bottom',
	fontRoles: fontRoles5x7,
})

/** Green phosphor CRT: 4×4 dots, soft-gap on right-bottom edges. */
export const green4x = new UiTheme({
	palette: greenPhosphor,
	dotSize: 4,
	gap: 0,
	softGapEdges: 'right-bottom',
	fontRoles: fontRoles5x7,
})

/** CGA-style: 4×4 dots, no gap, no soft-gap — hard pixel edges. */
export const cga4x = new UiTheme({
	palette: cgaMagenta,
	dotSize: 4,
	gap: 0,
	fontRoles: fontRoles5x7,
})

/** Pixel-perfect 1:1 view: dotSize=1, gap=0, no soft-gap.
 *  Produces a canvas exactly as wide and tall as the logical grid. */
export const pixel1x = new UiTheme({
	palette: monoCrisp,
	dotSize: 1,
	gap: 0,
	fontRoles: fontRoles5x7,
})

/** Operator console: 4×4 dots with the soft-gap blend on right-bottom edges. */
export const console4x = new UiTheme({
	palette: consoleBlue,
	dotSize: 4,
	gap: 0,
	softGapEdges: 'right-bottom',
	fontRoles: fontRoles5x7,
})

/** Operator console at one device-independent pixel per dot, for the 1:1 view. */
export const console1x = new UiTheme({
	palette: consoleMono,
	dotSize: 1,
	gap: 0,
	fontRoles: fontRoles5x7,
})
