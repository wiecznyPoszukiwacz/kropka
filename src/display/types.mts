import type { ColorPalette } from './ColorPalette.mjs'

/** A rectangular region in grid coordinates (column/row units, not pixels). */
export interface Rect {
	x: number
	y: number
	w: number
	h: number
}

/** Which edges of a virtual pixel receive the soft-gap color blend.
 *  - 'all'          — 1-pixel border on all four sides (symmetric, centered dot)
 *  - 'right-bottom' — border only on the right and bottom edges (inner rect anchored top-left) */
export type SoftGapEdges = 'all' | 'right-bottom'

/** Constructor parameters for Theme. Only `palette` is required. */
export interface ThemeParams {
	/** Color palette defining the background, pixel colors, and soft-gap blend strength.
	 *  Create with `new ColorPalette(background, colors, softGap?)`.
	 *  Soft-gap blend strength is read from `palette.softGap`. */
	palette: ColorPalette
	/** Physical size of each dot in canvas pixels (default 4). */
	dotSize?: number
	/** Gap between dots in canvas pixels (default 0). */
	gap?: number
	/** Thickness of the soft-gap blend border in physical pixels (default 1). */
	softGapWidth?: number
	/** Which edges receive the soft-gap blend (default 'all'). */
	softGapEdges?: SoftGapEdges
}

/** Lookup object mapping semantic names to DotDisplay custom event name strings. */
export const DOT_EVENT = {
	POINTER_MOVE: 'dot:pointermove',
	POINTER_DOWN: 'dot:pointerdown',
	POINTER_UP:   'dot:pointerup',
	CLICK:        'dot:click',
	WHEEL:        'dot:wheel',
} as const

/** Union type of all custom event name strings dispatched by DotDisplay. */
export type DotEventName = typeof DOT_EVENT[keyof typeof DOT_EVENT]

/** Detail payload for pointer events dispatched by DotDisplay.
 *  Coordinates are in virtual-pixel (grid) space, clamped to [0, cols-1] / [0, rows-1]. */
export interface DisplayPointerEventDetail {
	/** Grid column (0-based, clamped to display bounds). */
	readonly x: number
	/** Grid row (0-based, clamped to display bounds). */
	readonly y: number
	/** True when the physical pointer was outside the canvas bounds before clamping. */
	readonly outside: boolean
	/** Bitmask of currently pressed mouse buttons — same semantics as MouseEvent.buttons. */
	readonly buttons: number
	/** Index of the primary button — same semantics as MouseEvent.button. */
	readonly button: number
	/** True when the Alt key was held. */
	readonly altKey: boolean
	/** True when the Ctrl key was held. */
	readonly ctrlKey: boolean
	/** True when the Shift key was held. */
	readonly shiftKey: boolean
	/** True when the Meta key was held. */
	readonly metaKey: boolean
}

/** Detail payload for wheel events dispatched by DotDisplay.
 *  Extends DisplayPointerEventDetail with scroll delta fields. */
export interface DisplayWheelEventDetail extends DisplayPointerEventDetail {
	/** Horizontal scroll delta. */
	readonly deltaX: number
	/** Vertical scroll delta. */
	readonly deltaY: number
	/** Depth scroll delta. */
	readonly deltaZ: number
	/** Delta measurement unit — same as WheelEvent.deltaMode (0=pixel, 1=line, 2=page). */
	readonly deltaMode: number
}
