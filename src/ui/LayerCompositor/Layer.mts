import { LayerContainer } from './LayerContainer.mjs'
import type { UiTheme } from '../UiTheme.mjs'

/** A rectangular sub-buffer positioned within a larger display grid.
 *  Own data acts as the base; children are composited on top in z-index order.
 *  Responsible only for position, size, z-ordering, overlay flag, and buffer compositing. */
export class Layer extends LayerContainer {

	/** Color index 0 — the first palette entry (typically the ghost/off pixel color). */
	public static readonly CLEAR: number = 0

	/** Special sentinel: compositor skips this pixel, leaving the target unchanged. */
	public static readonly TRANSPARENT: number = 255

	/** Special sentinel: compositor XORs the target pixel with 1, toggling between color 0 and 1. */
	public static readonly INVERT: number = 254

	protected originX: number
	protected originY: number
	protected width: number
	protected height: number
	protected zOrder: number

	public get x(): number { return this.originX }
	public get y(): number { return this.originY }
	public override get w(): number { return this.width }
	public override get h(): number { return this.height }
	public get zIndex(): number { return this.zOrder }

	/** Moves the layer horizontally; dirties the union of the old and new position in parent coords. */
	public set x(value: number) {
		const minX = Math.min(this.originX, value)
		const maxX = Math.max(this.originX + this.width, value + this.width)
		this.originX = value
		this.parent?.refresh(minX, this.originY, maxX - minX, this.height)
	}

	/** Moves the layer vertically; dirties the union of the old and new position in parent coords. */
	public set y(value: number) {
		const minY = Math.min(this.originY, value)
		const maxY = Math.max(this.originY + this.height, value + this.height)
		this.originY = value
		this.parent?.refresh(this.originX, minY, this.width, maxY - minY)
	}

	/** Resizes the layer width; reallocates the pixel buffer and triggers a refresh. */
	public set w(value: number) {
		this.width = value
		this.buffer = new Uint8Array(value * this.height).fill(Layer.TRANSPARENT)
		this.refresh(0, 0, value, this.height)
	}

	/** Resizes the layer height; reallocates the pixel buffer and triggers a refresh. */
	public set h(value: number) {
		this.height = value
		this.buffer = new Uint8Array(this.width * value).fill(Layer.TRANSPARENT)
		this.refresh(0, 0, this.width, value)
	}

	/** Changes the z-index; triggers a refresh of this layer's region to reorder compositing. */
	public set zIndex(value: number) {
		this.zOrder = value
		this.parent?.refresh(this.originX, this.originY, this.width, this.height)
	}

	/** When true, this layer is always composited after all non-overlay layers,
	 *  regardless of z-index. bringToFront skips overlay layers. */
	public overlay: boolean = false

	/** Explicit override for ignorePointer; null means "follow overlay". */
	private ignorePointerOverride: boolean | null = null

	/** When true, this layer is invisible to hit-testing and never receives pointer events.
	 *  Defaults to the value of `overlay` — overlay layers ignore pointer events unless
	 *  explicitly set to false. */
	public get ignorePointer(): boolean { return this.ignorePointerOverride ?? this.overlay }
	public set ignorePointer(value: boolean) { this.ignorePointerOverride = value }

	/** Pixel data buffer — value is a color palette index or a special sentinel (TRANSPARENT, INVERT). */
	protected buffer: Uint8Array
	public get data(): Uint8Array { return this.buffer }

	/** Parent container for refresh propagation and z-order operations. */
	public readonly parent: LayerContainer | undefined

	public constructor(x: number, y: number, w: number, h: number, zIndex: number = 0, parent?: LayerContainer) {
		super()
		this.originX = x
		this.originY = y
		this.width = w
		this.height = h
		this.zOrder = zIndex
		this.buffer = new Uint8Array(w * h).fill(Layer.TRANSPARENT)
		this.parent = parent
	}

	/** Returns true if the given local coordinates count as a hit for pointer events.
	 *  Default implementation returns true for any point within the layer bounds (bounding-box test).
	 *  Override for pixel-perfect or custom hit shapes, e.g.:
	 *    return this.data[localY * this.w + localX] !== Layer.TRANSPARENT */
	public hitTestAt(_localX: number, _localY: number): boolean { return true }

	/** Returns the Theme from the root LayerCompositor by traversing the parent chain. */
	public override get theme(): UiTheme | null { return this.parent?.theme ?? null }

	/** Translates the dirty region into the parent's coordinate space and propagates upward. */
	public override refresh(x: number, y: number, w: number, h: number): void {
		this.parent?.refresh(this.originX + x, this.originY + y, w, h)
	}

	/** Composites this layer's data, then all children (in z-index order), onto target.
	 *  absX/absY are the absolute display coordinates of this layer's origin. */
	public compositeInto(target: Uint8Array, displayW: number, absX: number, absY: number): void {
		for (let row = 0; row < this.h; row++) {
			for (let col = 0; col < this.w; col++) {
				const val = this.data[row * this.w + col]
				if (val === Layer.TRANSPARENT) continue
				const dstIdx = (absY + row) * displayW + (absX + col)
				target[dstIdx] = val === Layer.INVERT ? target[dstIdx] ^ 1 : val
			}
		}
		this.compositeChildren(target, displayW, absX, absY)
	}
}
