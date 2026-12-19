import { Layer } from '../LayerCompositor/Layer.mjs'
import type { LayerCompositor } from '../LayerCompositor/LayerCompositor.mjs'
import type { LayerPointerEvent } from '../LayerCompositor/types.mjs'
import type { Window } from './Window.mjs'

/** A layer that also participates in window management. */
export type ManagedWindow = Layer & Window

/** Manages focus and drag-move interactions among a set of registered windows.
 *  Exactly one window can be focused at a time; gaining focus also brings the
 *  window to the top of its parent's z-order.
 *  Call register() for each window, then subscribeCompositor() to enable
 *  mouse-click focus transfer and drag-to-move automatically. */
export class WindowManager {

	private _focused: ManagedWindow | null = null
	private readonly _windows: Set<ManagedWindow> = new Set()

	private _dragging: ManagedWindow | null = null
	/** Cursor X offset relative to the dragged window's origin at drag start. */
	private _dragOffX: number = 0
	/** Cursor Y offset relative to the dragged window's origin at drag start. */
	private _dragOffY: number = 0

	/** Returns the currently focused window, or null if none. */
	public get focused(): ManagedWindow | null {
		return this._focused
	}

	/** Returns the window currently being dragged, or null if no drag is in progress. */
	public get dragging(): ManagedWindow | null {
		return this._dragging
	}

	/** X offset from the dragged window's origin to the pointer position at drag start. */
	public get dragOffX(): number {
		return this._dragOffX
	}

	/** Y offset from the dragged window's origin to the pointer position at drag start. */
	public get dragOffY(): number {
		return this._dragOffY
	}

	/** Registers a window so it can receive focus via pointer events and setFocus(). */
	public register(win: ManagedWindow): void {
		this._windows.add(win)
	}

	/** Unregisters a window from this manager.
	 *  If the window was focused or being dragged, those states are cleared. */
	public unregister(win: ManagedWindow): void {
		this._windows.delete(win)
		if (this._dragging === win) this.stopDrag()
		if (this._focused === win) this.blur()
	}

	/** Subscribes to compositor pointer events so that:
	 *  - clicking on a registered window transfers focus to it;
	 *  - pressing on a registered window starts a drag-move gesture.
	 *  Drag position updates must be applied externally using the `dragging`,
	 *  `dragOffX`, and `dragOffY` properties in a setOnPointerMove callback.
	 *  Replaces any previously set compositor onPointerDown and onPointerUp callbacks. */
	public subscribeCompositor(compositor: LayerCompositor): void {
		compositor.setOnPointerDown((event: LayerPointerEvent) => {
			this._handlePointerDown(event)
		})
		compositor.setOnPointerUp(() => {
			this.stopDrag()
		})
	}

	/** Transfers focus to the given window, deactivating the previously focused one. */
	public setFocus(win: ManagedWindow): void {
		if (this._focused === win) return
		if (this._focused) {
			this._focused.setFocus(false)
			this._focused.setActive(false)
		}
		this._focused = win
		win.setFocus(true)
		win.setActive(true)
		win.parent?.bringToFront(win)
	}

	/** Removes focus from the currently focused window without focusing another. */
	public blur(): void {
		if (!this._focused) return
		this._focused.setFocus(false)
		this._focused.setActive(false)
		this._focused = null
	}

	/** Ends the current drag gesture without moving the window. */
	public stopDrag(): void {
		this._dragging = null
	}

	/** Routes a compositor pointer-down event: transfers focus and begins a drag gesture. */
	private _handlePointerDown(event: LayerPointerEvent): void {
		if (!event.layer) return
		const win = this._findWindow(event.layer)
		if (!win) return
		this.setFocus(win)
		this._dragging = win
		this._dragOffX = event.displayX - win.x
		this._dragOffY = event.displayY - win.y
	}

	/** Walks the parent chain of the given layer (inclusive) and returns the first
	 *  layer that is registered as a ManagedWindow, or null if none is found. */
	private _findWindow(layer: Layer): ManagedWindow | null {
		let current: Layer | null = layer
		while (current !== null) {
			if (this._windows.has(current as ManagedWindow)) {
				return current as ManagedWindow
			}
			const parent: unknown = current.parent
			current = parent instanceof Layer ? parent : null
		}
		return null
	}
}
