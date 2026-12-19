import { Layer } from '../LayerCompositor/Layer.mjs'
import type { LayerCompositor } from '../LayerCompositor/LayerCompositor.mjs'
import type { LayerPointerEvent } from '../LayerCompositor/types.mjs'
import type { ManagedWindow, WindowManagerOptions } from './types.mjs'

/** Manages focus and drag-move interactions among a set of registered windows.
 *  Exactly one window can be focused at a time; gaining focus also brings the
 *  window to the top of its parent's z-order.
 *  Call register() for each window, then subscribeCompositor() to enable
 *  focus transfer on pointer press and drag-to-move. */
export class WindowManager {

	private focusedWindow: ManagedWindow | null = null
	private readonly windows: Set<ManagedWindow> = new Set()

	private draggedWindow: ManagedWindow | null = null
	/** Cursor X offset relative to the dragged window's origin at drag start. */
	private dragOffsetX: number = 0
	/** Cursor Y offset relative to the dragged window's origin at drag start. */
	private dragOffsetY: number = 0

	/** When true, pressing on a window and moving the pointer drags the window. */
	public draggable: boolean
	/** When true, a dragged window is kept fully inside its parent container. */
	public clampToParent: boolean

	/** Creates a manager with no windows.
	 *  @param options  Drag behaviour; both options default to true. */
	public constructor(options: WindowManagerOptions = {}) {
		this.draggable     = options.draggable     ?? true
		this.clampToParent = options.clampToParent ?? true
	}

	/** Returns the currently focused window, or null if none. */
	public get focused(): ManagedWindow | null {
		return this.focusedWindow
	}

	/** Returns the window currently being dragged, or null if no drag is in progress. */
	public get dragging(): ManagedWindow | null {
		return this.draggedWindow
	}

	/** Registers a window so it can receive focus via pointer events and setFocus(). */
	public register(win: ManagedWindow): void {
		this.windows.add(win)
	}

	/** Unregisters a window from this manager.
	 *  If the window was focused or being dragged, those states are cleared. */
	public unregister(win: ManagedWindow): void {
		this.windows.delete(win)
		if (this.draggedWindow === win) this.stopDrag()
		if (this.focusedWindow === win) this.blur()
	}

	/** Listens to compositor pointer events so that pressing on a registered window focuses it
	 *  and, when `draggable` is set, moving the pointer with the button held moves the window.
	 *  Other listeners on the same compositor keep working.
	 *  @returns A function that removes the listeners and ends any drag in progress. */
	public subscribeCompositor(compositor: LayerCompositor): () => void {
		const offDown = compositor.on('pointerdown', event => this.handlePointerDown(event))
		const offMove = compositor.on('pointermove', event => this.handlePointerMove(event))
		const offUp   = compositor.on('pointerup', () => this.stopDrag())
		return (): void => {
			offDown()
			offMove()
			offUp()
			this.stopDrag()
		}
	}

	/** Transfers focus to the given window, deactivating the previously focused one. */
	public setFocus(win: ManagedWindow): void {
		if (this.focusedWindow === win) return
		if (this.focusedWindow) {
			this.focusedWindow.setFocus(false)
			this.focusedWindow.setActive(false)
		}
		this.focusedWindow = win
		win.setFocus(true)
		win.setActive(true)
		win.parent?.bringToFront(win)
	}

	/** Removes focus from the currently focused window without focusing another. */
	public blur(): void {
		if (!this.focusedWindow) return
		this.focusedWindow.setFocus(false)
		this.focusedWindow.setActive(false)
		this.focusedWindow = null
	}

	/** Ends the current drag gesture, leaving the window where it is. */
	public stopDrag(): void {
		this.draggedWindow = null
	}

	/** Routes a compositor pointer-down event: transfers focus and begins a drag gesture. */
	private handlePointerDown(event: LayerPointerEvent): void {
		if (!event.layer) return
		const win = this.findWindow(event.layer)
		if (!win) return
		this.setFocus(win)
		if (!this.draggable) return
		this.draggedWindow = win
		this.dragOffsetX = event.displayX - win.x
		this.dragOffsetY = event.displayY - win.y
	}

	/** Moves the dragged window so that the grabbed point stays under the pointer. */
	private handlePointerMove(event: LayerPointerEvent): void {
		const win = this.draggedWindow
		if (!win) return
		let x = event.displayX - this.dragOffsetX
		let y = event.displayY - this.dragOffsetY
		if (this.clampToParent && win.parent) {
			x = Math.max(0, Math.min(win.parent.w - win.w, x))
			y = Math.max(0, Math.min(win.parent.h - win.h, y))
		}
		if (x !== win.x) win.x = x
		if (y !== win.y) win.y = y
	}

	/** Walks the parent chain of the given layer (inclusive) and returns the first
	 *  layer that is registered as a ManagedWindow, or null if none is found. */
	private findWindow(layer: Layer): ManagedWindow | null {
		let current: Layer | null = layer
		while (current !== null) {
			if (this.windows.has(current as ManagedWindow)) {
				return current as ManagedWindow
			}
			const parent: unknown = current.parent
			current = parent instanceof Layer ? parent : null
		}
		return null
	}
}
