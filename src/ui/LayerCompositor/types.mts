import type { Layer } from './Layer.mjs'
import type { LayerContainer } from './LayerContainer.mjs'
import type { DisplayPointerEventDetail, DisplayWheelEventDetail } from '../../display/index.mjs'

/** Constructor signature shared by all Layer subclasses. */
export type LayerConstructor<T extends Layer> = new (x: number, y: number, w: number, h: number, zIndex: number, parent: LayerContainer) => T

/** Event object passed to compositor pointer callbacks and layer handler methods.
 *  The compositor callback fires first; calling preventDefault() skips the layer method call. */
export interface LayerPointerEvent {
	/** X coordinate in display grid space. */
	readonly displayX: number
	/** Y coordinate in display grid space. */
	readonly displayY: number
	/** X coordinate in the hit layer's local space; equals displayX when no layer was hit. */
	readonly localX: number
	/** Y coordinate in the hit layer's local space; equals displayY when no layer was hit. */
	readonly localY: number
	/** The topmost layer at (displayX, displayY), or null if no layer was hit. */
	readonly layer: Layer | null
	/** Original display event detail. */
	readonly detail: DisplayPointerEventDetail
	/** Prevents the layer handler method from being called. */
	preventDefault(): void
	/** True if preventDefault() was called. */
	readonly defaultPrevented: boolean
	/** Stops bubbling — the event will not be delivered to parent layers above the current one. */
	stopPropagation(): void
	/** True if stopPropagation() was called. */
	readonly propagationStopped: boolean
}

/** Extends LayerPointerEvent with scroll delta information for wheel events. */
export interface LayerWheelEvent extends LayerPointerEvent {
	/** Original wheel event detail (includes deltaX, deltaY, deltaZ, deltaMode). */
	readonly detail: DisplayWheelEventDetail
}

/** Callback type for compositor-level pointer event handlers. */
export type LayerPointerCallback = (event: LayerPointerEvent) => void

/** Callback type for compositor-level wheel event handlers. */
export type LayerWheelCallback = (event: LayerWheelEvent) => void

/** Options for createLayer. All fields are optional; omitted values use smart defaults. */
export interface CreateLayerOptions<T extends Layer = Layer> {
	/** X offset within the parent (default: 0). */
	x?: number
	/** Y offset within the parent (default: 0). */
	y?: number
	/** Width of the layer (default: parent width). */
	w?: number
	/** Height of the layer (default: parent height). */
	h?: number
	/** Z-index (default: one above the highest existing child). */
	zIndex?: number
	/** Layer subclass to instantiate. */
	LayerClass?: LayerConstructor<T>
}
