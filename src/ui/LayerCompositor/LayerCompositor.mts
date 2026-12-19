import { DOT_EVENT } from '../../display/index.mjs'
import type { DisplayPointerEventDetail, DisplayWheelEventDetail } from '../../display/index.mjs'
import type { RefreshCallback } from '../types.mjs'
import type { UiTheme } from '../UiTheme.mjs'
import { LayerContainer } from './LayerContainer.mjs'
import { Layer } from './Layer.mjs'
import type { LayerPointerCallback, LayerPointerEvent, LayerWheelCallback } from './types.mjs'

/** Internal implementation of LayerPointerEvent / LayerWheelEvent.
 *  Generic over the detail type so wheel events expose DisplayWheelEventDetail directly.
 *  localX / localY are writable internally to support coordinate re-mapping during bubbling. */
class LayerEventImpl<D extends DisplayPointerEventDetail> implements LayerPointerEvent {
	public readonly displayX: number
	public readonly displayY: number
	/** Local X — updated at each bubbling level; readonly from outside via the interface. */
	public localX: number
	/** Local Y — updated at each bubbling level; readonly from outside via the interface. */
	public localY: number
	public readonly layer: Layer | null
	public readonly detail: D
	private _defaultPrevented:   boolean = false
	private _propagationStopped: boolean = false

	public constructor(hit: { layer: Layer; localX: number; localY: number } | null, detail: D) {
		this.displayX = detail.x
		this.displayY = detail.y
		this.layer    = hit?.layer  ?? null
		this.localX   = hit?.localX ?? detail.x
		this.localY   = hit?.localY ?? detail.y
		this.detail   = detail
	}

	public preventDefault(): void   { this._defaultPrevented   = true }
	public stopPropagation(): void  { this._propagationStopped = true }
	public get defaultPrevented():   boolean { return this._defaultPrevented   }
	public get propagationStopped(): boolean { return this._propagationStopped }
}

/** Manages top-level layers and composites the full scene onto a flat display buffer. */
export class LayerCompositor extends LayerContainer {

	public override readonly w: number
	public override readonly h: number

	private readonly buf: Uint8Array
	private onRefresh: RefreshCallback | undefined = undefined
	private _theme: UiTheme | null = null

	private pointerMoveCallback: LayerPointerCallback | undefined = undefined
	private pointerDownCallback: LayerPointerCallback | undefined = undefined
	private pointerUpCallback:   LayerPointerCallback | undefined = undefined
	private clickCallback:       LayerPointerCallback | undefined = undefined
	private wheelCallback:       LayerWheelCallback   | undefined = undefined

	public constructor(w: number, h: number, theme?: UiTheme) {
		super()
		this.w = w
		this.h = h
		this.buf = new Uint8Array(w * h)
		this._theme = theme ?? null
	}

	/** Returns the Theme associated with this compositor, or null if not set. */
	public override get theme(): UiTheme | null { return this._theme }

	/** Sets or replaces the active Theme.
	 *  Layers resolve font names from this theme on the next redraw. */
	public setTheme(theme: UiTheme): void { this._theme = theme }

	/** Returns a reference to the internal flat display buffer (zero-copy). */
	public getData(): Uint8Array {
		return this.buf
	}

	/** Registers a callback invoked whenever any layer marks a region as dirty. */
	public setOnRefresh(cb: RefreshCallback): void {
		this.onRefresh = cb
	}

	/** Registers a callback for dot:pointermove events. Fired before the layer handler.
	 *  Call event.preventDefault() to prevent the layer's onPointerMove() from being called. */
	public setOnPointerMove(cb: LayerPointerCallback): void { this.pointerMoveCallback = cb }

	/** Registers a callback for dot:pointerdown events. Fired before the layer handler.
	 *  Call event.preventDefault() to prevent the layer's onPointerDown() from being called. */
	public setOnPointerDown(cb: LayerPointerCallback): void { this.pointerDownCallback = cb }

	/** Registers a callback for dot:pointerup events. Fired before the layer handler.
	 *  Call event.preventDefault() to prevent the layer's onPointerUp() from being called. */
	public setOnPointerUp(cb: LayerPointerCallback): void { this.pointerUpCallback = cb }

	/** Registers a callback for dot:click events. Fired before the layer handler.
	 *  Call event.preventDefault() to prevent the layer's onClick() from being called. */
	public setOnClick(cb: LayerPointerCallback): void { this.clickCallback = cb }

	/** Registers a callback for dot:wheel events. Fired before the layer handler.
	 *  Call event.preventDefault() to prevent the layer's onWheel() from being called. */
	public setOnWheel(cb: LayerWheelCallback): void { this.wheelCallback = cb }

	/** Subscribes to all dot:pointer* and dot:wheel events from the given EventTarget (typically a DotDisplay).
	 *  For each event: fires the compositor callback first, then — unless preventDefault() was called —
	 *  invokes the matching optional method on the hit layer with local coordinates. */
	public subscribeEvents(source: EventTarget): void {
		source.addEventListener(DOT_EVENT.POINTER_MOVE, (e: Event) => {
			const detail = (e as CustomEvent<DisplayPointerEventDetail>).detail
			this.dispatchPointer(detail, this.pointerMoveCallback, 'onPointerMove')
		})
		source.addEventListener(DOT_EVENT.POINTER_DOWN, (e: Event) => {
			const detail = (e as CustomEvent<DisplayPointerEventDetail>).detail
			this.dispatchPointer(detail, this.pointerDownCallback, 'onPointerDown')
		})
		source.addEventListener(DOT_EVENT.POINTER_UP, (e: Event) => {
			const detail = (e as CustomEvent<DisplayPointerEventDetail>).detail
			this.dispatchPointer(detail, this.pointerUpCallback, 'onPointerUp')
		})
		source.addEventListener(DOT_EVENT.CLICK, (e: Event) => {
			const detail = (e as CustomEvent<DisplayPointerEventDetail>).detail
			this.dispatchPointer(detail, this.clickCallback, 'onClick')
		})
		source.addEventListener(DOT_EVENT.WHEEL, (e: Event) => {
			const detail = (e as CustomEvent<DisplayWheelEventDetail>).detail
			this.dispatchPointerImpl<DisplayWheelEventDetail>(
				detail, this.wheelCallback as LayerPointerCallback | undefined, 'onWheel'
			)
		})
	}

	/** Performs hit-testing, fires the compositor callback, then bubbles the event up the layer
	 *  parent chain — stopping when stopPropagation() is called or the root is reached.
	 *  preventDefault() prevents all layer method calls entirely.
	 *  @param detail  Parsed display event detail (pointer or wheel).
	 *  @param cb      Compositor-level callback fired first (may be undefined).
	 *  @param method  Name of the optional method to call on each layer during bubbling. */
	private dispatchPointerImpl<D extends DisplayPointerEventDetail>(
		detail: D,
		cb: LayerPointerCallback | undefined,
		method: string
	): void {
		const hit   = this.hitTest(detail.x, detail.y)
		const event = new LayerEventImpl<D>(hit, detail)
		cb?.(event)
		if (event.defaultPrevented || !hit) return

		// Bubble from the deepest hit layer up through Layer parents.
		// localX / localY are re-mapped at each level into that layer's local space.
		let layer:  Layer  = hit.layer
		event.localX = hit.localX
		event.localY = hit.localY

		while (true) {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			;(layer as any)[method]?.(event)
			if (event.propagationStopped) break
			if (!(layer.parent instanceof Layer)) break
			event.localX += layer.x
			event.localY += layer.y
			layer = layer.parent
		}
	}

	/** Convenience wrapper for pointer events with the standard detail type. */
	private dispatchPointer(
		detail: DisplayPointerEventDetail,
		cb: LayerPointerCallback | undefined,
		method: string
	): void {
		this.dispatchPointerImpl<DisplayPointerEventDetail>(detail, cb, method)
	}

	/** Re-composites the scene and fires the refresh callback with the dirty region. */
	public override refresh(x: number, y: number, w: number, h: number): void {
		this.composite()
		this.onRefresh?.({ x, y, w, h })
	}

	/** Clears the internal buffer and composites all top-level layers onto it. */
	public composite(): void {
		this.buf.fill(0)
		this.compositeChildren(this.buf, this.w, 0, 0)
	}
}
