import type { Layer } from './Layer.mjs'
import type { LayerConstructor, CreateLayerOptions } from './types.mjs'
import type { UiTheme } from '../UiTheme.mjs'

/** Base class providing child layer management and compositing.
 *  Holds a tree of child layers; responsible only for z-ordering and buffer compositing. */
export abstract class LayerContainer {

	private readonly children: Layer[] = []

	/** Width of this container — used as the default layer width in createLayer. */
	public abstract readonly w: number

	/** Height of this container — used as the default layer height in createLayer. */
	public abstract readonly h: number

	/** Returns the Theme associated with the root LayerCompositor, or null if not set.
	 *  Base implementation returns null; overridden by Layer (traverses parent)
	 *  and LayerCompositor (returns its own stored theme). */
	public get theme(): UiTheme | null { return null }

	/** Returns the next auto zIndex: one above the current maximum child zIndex, or 0 if no children. */
	private nextAutoZIndex(): number {
		if (this.children.length === 0) return 0
		return Math.max(...this.children.map(c => c.zIndex)) + 1
	}

	/** Raises layer to the top of the z-order among non-overlay siblings. No-op if already on top. */
	public bringToFront(layer: Layer): void {
		const nonOverlay = this.children.filter(c => !c.overlay)
		if (nonOverlay.length <= 1) return
		const maxZ = Math.max(...nonOverlay.map(c => c.zIndex))
		if (layer.zIndex < maxZ) {
			layer.zIndex = maxZ + 1
		}
	}

	/** Creates, registers, and returns a new child Layer of the given LayerClass with the given options. */
	public createLayer<T extends Layer>(options: CreateLayerOptions<T> & { LayerClass: LayerConstructor<T> }): T {
		const { x = 0, y = 0, w = this.w, h = this.h, zIndex = this.nextAutoZIndex(), LayerClass } = options
		const layer = new LayerClass(x, y, w, h, zIndex, this)
		this.children.push(layer)
		return layer
	}

	/** Adds an existing layer as a child and returns it for chaining. */
	public addLayer(layer: Layer): Layer {
		this.children.push(layer)
		return layer
	}

	/** Removes a previously added child layer. */
	public removeLayer(layer: Layer): void {
		const idx = this.children.indexOf(layer)
		if (idx !== -1) this.children.splice(idx, 1)
	}

	/** Finds the topmost child layer at position (x, y) in this container's local coordinate space.
	 *  Overlay children are checked first (they render above all non-overlays), then non-overlay
	 *  children, both in descending z-index order. Recursively walks each candidate's subtree
	 *  so that the deepest (leaf) layer wins.
	 *  @returns The hit layer with its local coordinates, or null if no child contains the point. */
	protected hitTest(x: number, y: number): { layer: Layer; localX: number; localY: number } | null {
		const sorted = [...this.children].sort((a, b) => b.zIndex - a.zIndex)
		const ordered = [...sorted.filter(c => c.overlay), ...sorted.filter(c => !c.overlay)]
		for (const child of ordered) {
			if (child.ignorePointer) continue
			if (x < child.x || x >= child.x + child.w || y < child.y || y >= child.y + child.h) continue
			const localX = x - child.x
			const localY = y - child.y
			if (!child.hitTestAt(localX, localY)) continue
			const deeper = child.hitTest(localX, localY)
			if (deeper) return deeper
			return { layer: child, localX, localY }
		}
		return null
	}

	/** Propagates a dirty-region notification upward toward the root.
	 *  x/y are in this container's coordinate space. */
	public abstract refresh(x: number, y: number, w: number, h: number): void

	/** Composites all children onto target: non-overlay layers first (z-index order),
	 *  then overlay layers (z-index order) always on top. */
	protected compositeChildren(target: Uint8Array, displayW: number, absX: number, absY: number): void {
		const sorted = [...this.children].sort((a, b) => a.zIndex - b.zIndex)
		for (const child of sorted) {
			if (!child.overlay) child.compositeInto(target, displayW, absX + child.x, absY + child.y)
		}
		for (const child of sorted) {
			if (child.overlay) child.compositeInto(target, displayW, absX + child.x, absY + child.y)
		}
	}
}
