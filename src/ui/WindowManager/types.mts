import type { Layer } from '../LayerCompositor/Layer.mjs'

/** Interface implemented by layers that participate in window management.
 *  Provides focus and active state; WindowManager is the only entity
 *  that should call the mutating methods. */
export interface Window {
	/** True when this window currently holds keyboard focus. */
	readonly focus: boolean
	/** True when this window is visually active (highlighted title bar, etc.). */
	readonly active: boolean
	/** Called by WindowManager to transfer keyboard focus to/from this window. */
	setFocus(value: boolean): void
	/** Called by WindowManager to apply/remove the active (visual) state. */
	setActive(value: boolean): void
}

/** A layer that also participates in window management. */
export type ManagedWindow = Layer & Window

/** Options for WindowManager. */
export interface WindowManagerOptions {
	/** When true (default), pressing on a window and moving the pointer drags the window. */
	draggable?: boolean
	/** When true (default), a dragged window is kept fully inside its parent container. */
	clampToParent?: boolean
}
