import { DOT_EVENT } from '../../display/types.mjs'
import type { DisplayPointerEventDetail } from '../../display/index.mjs'
import type { UiTheme } from '../UiTheme.mjs'
import { LayerContainer } from './LayerContainer.mjs'
import { Layer } from './Layer.mjs'
import type { CompositorDisplay, CompositorEventMap, CompositorEventName, CompositorPointerEventName, LayerEventHandlers, LayerHandlerName, LayerHit, LayerPointerCallback, LayerPointerEvent } from './types.mjs'

/** Internal implementation of LayerPointerEvent / LayerWheelEvent.
 *  For a wheel event `detail` holds the DisplayWheelEventDetail it was dispatched with.
 *  localX / localY are writable internally to support coordinate re-mapping during bubbling. */
class LayerEventImpl implements LayerPointerEvent {
	public readonly displayX: number
	public readonly displayY: number
	/** Local X — updated at each bubbling level; readonly from outside via the interface. */
	public localX: number
	/** Local Y — updated at each bubbling level; readonly from outside via the interface. */
	public localY: number
	public readonly layer: Layer | null
	public readonly detail: DisplayPointerEventDetail
	private prevented:   boolean = false
	private stopped: boolean = false

	public constructor(hit: LayerHit | null, detail: DisplayPointerEventDetail) {
		this.displayX = detail.x
		this.displayY = detail.y
		this.layer    = hit?.layer  ?? null
		this.localX   = hit?.localX ?? detail.x
		this.localY   = hit?.localY ?? detail.y
		this.detail   = detail
	}

	public preventDefault(): void   { this.prevented   = true }
	public stopPropagation(): void  { this.stopped = true }
	public get defaultPrevented():   boolean { return this.prevented   }
	public get propagationStopped(): boolean { return this.stopped }
}

/** Manages top-level layers and composites the full scene onto a flat display buffer. */
export class LayerCompositor extends LayerContainer {

	public override readonly w: number
	public override readonly h: number

	private readonly buf: Uint8Array
	private activeTheme: UiTheme | null = null

	/** Listeners per event name, called in the order they were added. */
	private readonly listeners: { [K in CompositorEventName]: Set<CompositorEventMap[K]> } = {
		pointermove: new Set(),
		pointerdown: new Set(),
		pointerup:   new Set(),
		click:       new Set(),
		wheel:       new Set(),
		refresh:     new Set(),
	}

	public constructor(w: number, h: number, theme?: UiTheme) {
		super()
		this.w = w
		this.h = h
		this.buf = new Uint8Array(w * h)
		this.activeTheme = theme ?? null
	}

	/** Returns the Theme associated with this compositor, or null if not set. */
	public override get theme(): UiTheme | null { return this.activeTheme }

	/** Sets or replaces the active Theme.
	 *  Layers resolve font names from this theme on the next redraw. */
	public setTheme(theme: UiTheme): void { this.activeTheme = theme }

	/** Returns a reference to the internal flat display buffer (zero-copy). */
	public getData(): Uint8Array {
		return this.buf
	}

	/** Adds a listener for a compositor event and returns a function that removes it.
	 *  Any number of listeners may be added per event; they run in the order they were added.
	 *  Pointer and wheel listeners run before the layer handlers: if any of them calls
	 *  event.preventDefault(), the hit layer's handler method (onPointerDown() etc.) is skipped.
	 *  'refresh' listeners receive the dirty region after the scene has been re-composited.
	 *  @param name      Event name: 'pointermove', 'pointerdown', 'pointerup', 'click', 'wheel' or 'refresh'.
	 *  @param callback  Listener to add. Adding the same function twice has no effect. */
	public on<K extends CompositorEventName>(name: K, callback: CompositorEventMap[K]): () => void {
		const set: Set<CompositorEventMap[K]> = this.listeners[name]
		set.add(callback)
		return (): void => { set.delete(callback) }
	}

	/** Connects this compositor to a display in one step: the display shows the compositor's
	 *  buffer (zero-copy), repaints the regions layers report as dirty, and feeds its pointer
	 *  and wheel events to the layers.
	 *  Throws if the display's grid size differs from the compositor's.
	 *  @returns A function that undoes the connection (the display keeps the buffer it was given). */
	public attach(display: CompositorDisplay): () => void {
		if (display.cols !== this.w || display.rows !== this.h) {
			throw new Error(`LayerCompositor: display is ${display.cols} × ${display.rows}, compositor is ${this.w} × ${this.h}`)
		}
		this.composite()
		display.setData(this.buf)
		const offRefresh = this.on('refresh', rect => display.forceUpdate(rect))
		const offEvents  = this.subscribeEvents(display)
		return (): void => {
			offRefresh()
			offEvents()
		}
	}

	/** Subscribes to all dot:pointer* and dot:wheel events from the given EventTarget (typically a DotDisplay).
	 *  For each event: calls the compositor listeners first, then — unless preventDefault() was called —
	 *  invokes the matching optional method on the hit layer with local coordinates.
	 *  @returns A function that removes the subscriptions. */
	public subscribeEvents(source: EventTarget): () => void {
		const routes: [string, CompositorPointerEventName | 'wheel', LayerHandlerName][] = [
			[DOT_EVENT.POINTER_MOVE, 'pointermove', 'onPointerMove'],
			[DOT_EVENT.POINTER_DOWN, 'pointerdown', 'onPointerDown'],
			[DOT_EVENT.POINTER_UP,   'pointerup',   'onPointerUp'],
			[DOT_EVENT.CLICK,        'click',       'onClick'],
			[DOT_EVENT.WHEEL,        'wheel',       'onWheel'],
		]
		const controller = new AbortController()
		for (const [domName, name, method] of routes) {
			source.addEventListener(domName, (e: Event) => {
				const detail = (e as CustomEvent<DisplayPointerEventDetail>).detail
				this.dispatchPointer(detail, name, method)
			}, { signal: controller.signal })
		}
		return (): void => controller.abort()
	}

	/** Performs hit-testing, calls the compositor listeners, then bubbles the event up the layer
	 *  parent chain — stopping when stopPropagation() is called or the root is reached.
	 *  preventDefault() prevents all layer method calls entirely.
	 *  @param detail  Parsed display event detail (pointer or wheel).
	 *  @param name    Compositor event whose listeners are called first.
	 *  @param method  Name of the optional method to call on each layer during bubbling. */
	private dispatchPointer(
		detail: DisplayPointerEventDetail,
		name: CompositorPointerEventName | 'wheel',
		method: LayerHandlerName
	): void {
		const hit   = this.hitTest(detail.x, detail.y)
		const event = new LayerEventImpl(hit, detail)
		// A wheel event carries a wheel detail, so the pointer-typed event object is valid for both.
		const listeners = this.listeners[name] as Set<LayerPointerCallback>
		for (const listener of listeners) listener(event)
		if (event.defaultPrevented || !hit) return

		// Bubble from the deepest hit layer up through Layer parents.
		// localX / localY are re-mapped at each level into that layer's local space.
		let layer:  Layer  = hit.layer
		event.localX = hit.localX
		event.localY = hit.localY

		while (true) {
			const handlers: LayerEventHandlers = layer as Layer & LayerEventHandlers
			handlers[method]?.(event)
			if (event.propagationStopped) break
			if (!(layer.parent instanceof Layer)) break
			event.localX += layer.x
			event.localY += layer.y
			layer = layer.parent
		}
	}

	/** Re-composites the scene and calls the refresh listeners with the dirty region. */
	public override refresh(x: number, y: number, w: number, h: number): void {
		this.composite()
		for (const listener of this.listeners.refresh) listener({ x, y, w, h })
	}

	/** Clears the internal buffer and composites all top-level layers onto it. */
	public composite(): void {
		this.buf.fill(0)
		this.compositeChildren(this.buf, this.w, 0, 0)
	}
}
