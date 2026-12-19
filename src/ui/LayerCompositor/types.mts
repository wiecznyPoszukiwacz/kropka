import type { Layer } from './Layer.mjs'
import type { LayerContainer } from './LayerContainer.mjs'
import type { DisplayPointerEventDetail, DisplayWheelEventDetail, Rect } from '../../display/index.mjs'
import type { RefreshCallback } from '../types.mjs'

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

/** Result of a hit test: the layer under a point and the point in that layer's local space. */
export interface LayerHit {
	/** The deepest layer containing the point. */
	layer: Layer
	/** X coordinate of the point in the hit layer's local space. */
	localX: number
	/** Y coordinate of the point in the hit layer's local space. */
	localY: number
}

/** Names of the optional event handler methods a layer may define. */
export type LayerHandlerName = 'onPointerMove' | 'onPointerDown' | 'onPointerUp' | 'onClick' | 'onWheel'

/** Optional event handler methods looked up on a layer while an event bubbles.
 *  A layer subclass opts in simply by defining a method with one of these names. */
export type LayerEventHandlers = Partial<Record<LayerHandlerName, LayerPointerCallback>>

/** Names of the compositor events that carry a LayerPointerEvent. */
export type CompositorPointerEventName = 'pointermove' | 'pointerdown' | 'pointerup' | 'click'

/** Maps each compositor event name to the listener type LayerCompositor.on() accepts for it. */
export interface CompositorEventMap {
	pointermove: LayerPointerCallback
	pointerdown: LayerPointerCallback
	pointerup: LayerPointerCallback
	click: LayerPointerCallback
	wheel: LayerWheelCallback
	/** Called with the dirty region after the scene has been re-composited. */
	refresh: RefreshCallback
}

/** Name of an event LayerCompositor.on() can listen to. */
export type CompositorEventName = keyof CompositorEventMap

/** What LayerCompositor.attach() needs from a display. DotDisplay satisfies it. */
export interface CompositorDisplay extends EventTarget {
	/** Number of grid columns. */
	readonly cols: number
	/** Number of grid rows. */
	readonly rows: number
	/** Attaches the buffer the display should show. */
	setData(buffer: Uint8Array): void
	/** Requests a repaint of the given region. */
	forceUpdate(rect?: Rect): void
}
