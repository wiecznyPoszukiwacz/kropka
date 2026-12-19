import { Layer, LayerContainer } from '../LayerCompositor/index.mjs'
import type { Window } from '../WindowManager/types.mjs'

/** Plain window layer: manages focus and active state, exposes content area geometry.
 *  Has no visual decoration — extend with DecoratedWindowLayer for a bordered frame.
 *  All content child layers should be positioned within contentX/Y/W/H. */
export class WindowLayer extends Layer implements Window {

	private hasFocus: boolean = false
	private isActive: boolean = false

	public constructor(x: number, y: number, w: number, h: number, zIndex: number = 0, parent?: LayerContainer) {
		super(x, y, w, h, zIndex, parent)
	}

	/** True when this window currently holds keyboard focus. */
	public get focus(): boolean { return this.hasFocus }

	/** True when this window is visually active (highlighted decoration). */
	public get active(): boolean { return this.isActive }

	/** Called by WindowManager to transfer keyboard focus to/from this window. */
	public setFocus(value: boolean): void {
		this.hasFocus = value
	}

	/** Called by WindowManager to apply or remove the active state. */
	public setActive(value: boolean): void {
		this.isActive = value
	}

	/** X offset of the content area; 0 for undecorated windows. */
	public get contentX(): number { return 0 }

	/** Y offset of the content area; 0 for undecorated windows. */
	public get contentY(): number { return 0 }

	/** Width of the content area; equals the window width for undecorated windows. */
	public get contentW(): number { return this.w }

	/** Height of the content area; equals the window height for undecorated windows. */
	public get contentH(): number { return this.h }
}
