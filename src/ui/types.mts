import type { Rect, ThemeParams } from '../display/index.mjs'

/** Callback invoked when a rectangular region of the display needs to be refreshed.
 *  Coordinates are absolute (relative to the display origin). */
export type RefreshCallback = (rect: Rect) => void

/** Horizontal text alignment within a TextLayer.
 *  - 'left'   — text starts at x = 0
 *  - 'center' — text is centered within the layer width
 *  - 'right'  — text ends at x = layer width */
export type TextAlign = 'left' | 'center' | 'right'

/** Border style for WindowLayer: 'single' = 1px frame, 'double' = 2px frame. */
export type BorderStyle = 'single' | 'double'

/** Constructor parameters for UiTheme: display ThemeParams plus font configuration. */
export interface UiThemeParams extends ThemeParams {
	/** Additional named fonts to register beyond the three built-in ones
	 *  ('atari8x8', 'atariProp', '5x7'). */
	fonts?: Record<string, BitmapFont>
	/** Name of the font that layers should use when no explicit font is set.
	 *  Must be one of the built-in names or a key from `fonts`. */
	defaultFont?: string
	/** Maps semantic font roles to registered font names.
	 *  Use FontRegistry role constants as keys (TEXT, TITLE, SYSTEM, LABEL, MONO)
	 *  or any custom role string.  Layers resolve their font via these roles automatically. */
	fontRoles?: Record<string, string>
}

/** Describes a bitmap font used by TextLayer for pixel-grid rendering.
 *  Fixed-width: provide only charW and data.
 *  Proportional: additionally provide charWidths and charOffsets. */
export interface BitmapFont {
	/** Glyph height in pixels (same for all characters). */
	readonly charH: number
	/** Default glyph width — used as fallback when charWidths is absent. */
	readonly charW: number
	/** Raw bitmap data: one byte per row, FONT_H bytes per glyph, MSB = leftmost pixel.
	 *  Index 0 = char 32 (space); each glyph occupies charH consecutive bytes. */
	readonly data: Uint8Array
	/** Per-character render widths (index 0 = char 32). Enables proportional spacing. */
	readonly charWidths?: Uint8Array
	/** Per-character left bit offset (0-7): how many leading bits to skip before rendering.
	 *  Allows trimming empty left columns without modifying the bitmap data. */
	readonly charOffsets?: Uint8Array
}
