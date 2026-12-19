import { blendColors } from './colorUtils.mjs'

/** Manages a display color palette: background, indexed pixel colors, and
 *  pre-computed soft-gap blend colors.
 *
 *  Index 0 is always the first palette entry (typically the "off" dot color).
 *  Border colors are recomputed automatically whenever background, colors, or
 *  softGap change.
 *
 *  Semantic index constants let layers refer to well-known palette roles by name
 *  instead of hard-coding numeric indices:
 *    OFF / BACKGROUND  — index 0, the dark/unlit pixel (visual background of the grid)
 *    ON                — index 1, the bright/active pixel (primary drawing color)
 *    SHADOW            — index 2, mid-tone / shadow
 *    SECONDARY         — index 3, secondary accent color
 *    HIGHLIGHT         — index 4, highlight / brightest accent */
export class ColorPalette {

	/** Conventional index for the off/dark pixel — the visual background of the dot grid. */
	public static readonly OFF: number = 0

	/** Alias for OFF — emphasises the "background fill" role of index 0. */
	public static readonly BACKGROUND: number = 0

	/** Conventional index for the on/lit pixel — the primary drawing color. */
	public static readonly ON: number = 1

	/** Conventional index for a shadow / mid-tone third color. */
	public static readonly SHADOW: number = 2

	/** Conventional index for a secondary accent color. */
	public static readonly SECONDARY: number = 3

	/** Conventional index for a highlight / brightest accent color. */
	public static readonly HIGHLIGHT: number = 4

	private _background: string
	private _colors: string[]
	private _softGap: number
	private _borderColors: string[]

	public constructor(background: string, colors: string[], softGap: number = 0) {
		this._background = background
		this._colors = [...colors]
		this._softGap = softGap
		this._borderColors = []
		this.recomputeBorderColors()
	}

	/** Background color as a #rrggbb hex string. Changing it recomputes border colors. */
	public get background(): string { return this._background }
	public set background(value: string) {
		this._background = value
		this.recomputeBorderColors()
	}

	/** Number of entries in the palette (excluding background). */
	public get count(): number { return this._colors.length }

	/** Soft-gap blend strength [0.0–1.0]. Changing it recomputes border colors. */
	public get softGap(): number { return this._softGap }
	public set softGap(value: number) {
		this._softGap = value
		this.recomputeBorderColors()
	}

	/** Returns the full pixel color for palette index i as a #rrggbb hex string. */
	public getColor(index: number): string {
		return this._colors[index]
	}

	/** Returns the soft-gap edge color for palette index i (blended toward background).
	 *  Identical to getColor when softGap is 0. */
	public getBorderColor(index: number): string {
		return this._borderColors[index]
	}

	/** Replaces the palette colors and recomputes border colors. */
	public setColors(colors: string[]): void {
		this._colors = [...colors]
		this.recomputeBorderColors()
	}

	/** Recomputes border colors by blending each palette color toward the background. */
	private recomputeBorderColors(): void {
		this._borderColors = this._colors.map(c => blendColors(c, this._background, this._softGap))
	}
}
