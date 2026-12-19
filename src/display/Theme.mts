import type { SoftGapEdges, ThemeParams } from './types.mjs'
import { ColorPalette } from './ColorPalette.mjs'

/** Immutable descriptor for the visual appearance of a DotDisplay.
 *  Bundles rendering parameters (dot size, gap, soft-gap geometry) together with
 *  a ColorPalette.  Pass an instance to DotDisplay.init() to apply. */
export class Theme {

	/** Physical size of each dot in canvas pixels. */
	public readonly dotSize: number

	/** Gap between dots in canvas pixels. */
	public readonly gap: number

	/** Soft-gap blend strength [0.0–1.0] — read from the palette.
	 *  Edge pixels of each virtual pixel are blended toward the background color
	 *  by this factor, simulating a physical gap. */
	public get softGap(): number { return this.palette.softGap }

	/** Thickness of the soft-gap blended border in physical pixels. */
	public readonly softGapWidth: number

	/** Which edges of a virtual pixel receive the soft-gap blend. */
	public readonly softGapEdges: SoftGapEdges

	/** Color palette with background, pixel colors, soft-gap blend strength,
	 *  and semantic index constants (OFF, ON, SHADOW, SECONDARY, HIGHLIGHT). */
	public readonly palette: ColorPalette

	public constructor(params: ThemeParams) {
		this.dotSize      = params.dotSize      ?? 4
		this.gap          = params.gap          ?? 0
		this.softGapWidth = params.softGapWidth ?? 1
		this.softGapEdges = params.softGapEdges ?? 'all'
		this.palette      = params.palette
	}
}
