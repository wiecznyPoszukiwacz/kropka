import { DOT_EVENT } from './types.mjs'
import type { Rect, DisplayPointerEventDetail, DisplayWheelEventDetail } from './types.mjs'
import { unionRect } from './colorUtils.mjs'
import type { Theme } from './Theme.mjs'

export class DotDisplay extends HTMLElement {

	protected canva: HTMLCanvasElement
	protected ctx: CanvasRenderingContext2D

	public rows: number = 0
	public cols: number = 0

	protected data: Uint8Array | null = null

	/** Copy of the values last painted on the canvas, one byte per dot. Null until init() is called. */
	private painted: Uint8Array | null = null
	/** False when the canvas no longer matches `painted` (after init or setData); the next render paints everything. */
	private paintedValid: boolean = false
	/** Scratch list of buffer indices to paint in the current render; allocated on init. */
	private changed: Int32Array | null = null

	protected renderPending: boolean = false
	/** Accumulated dirty region for the pending RAF; null means full render. */
	private pendingRect: Rect | null = null
	/** Debug flag stored for the pending RAF — true triggers the red border overlay. */
	private pendingDebug: boolean = false

	/** When true, a red 1px border is drawn around each partial render rect for ~800 ms. */
	protected debug: boolean = false
	/** True while the debug fps label is on the canvas; it is painted over once debug is off. */
	private debugLabelDrawn: boolean = false

	/** Grid column of the last emitted dot:pointermove; -1 before any event. */
	private lastGridX: number = -1
	/** Grid row of the last emitted dot:pointermove; -1 before any event. */
	private lastGridY: number = -1
	/** True after attachPointerListeners() has run; prevents double-binding on re-init. */
	private listenersAttached: boolean = false

	/** Active theme applied via init(). Null until init() is called. */
	protected theme: Theme | null = null

	/** Device pixels per CSS pixel the canvas was last sized for (window.devicePixelRatio). */
	protected pixelRatio: number = 1
	/** Side of one dot in device pixels: the theme's dotSize scaled by pixelRatio and rounded. */
	protected dotPixels: number = 0
	/** Distance between the origins of neighbouring dots in device pixels (dot + gap). */
	protected fullDotSize: number = 0

	/** True when theme.softGap > 0; cached on init. */
	protected hasSoftGap: boolean = false
	/** Inner rect size for soft-gap pass 2, in device pixels. */
	protected softGapInnerSize: number = 0
	/** Inner rect X offset for soft-gap pass 2, in device pixels. */
	protected softGapInnerOffsetX: number = 0
	/** Inner rect Y offset for soft-gap pass 2, in device pixels. */
	protected softGapInnerOffsetY: number = 0

	/** Stops watching for a devicePixelRatio change; null while the element is not connected. */
	private stopWatchingPixelRatio: (() => void) | null = null

	public constructor() {
		super()

		this.attachShadow({ mode: 'open' })

		const template = document.createElement('template')
		template.innerHTML = `<canvas id='cnv'></canvas>`

		if (!this.shadowRoot) {
			throw new Error('no shadow root')
		}

		this.shadowRoot.appendChild(template.content.cloneNode(true))

		const canva = this.shadowRoot.getElementById('cnv') as HTMLCanvasElement
		if (!canva) {
			throw new Error('no canvas element in shadow DOM')
		}
		this.canva = canva

		const ctx = canva.getContext('2d')
		if (!ctx) {
			throw new Error('no 2D context')
		}
		this.ctx = ctx
	}

	/** Registers this class as a custom element, unless the tag is already registered.
	 *  Safe to call more than once.
	 *  @param tag  Element name to register (default 'dot-display'). */
	public static define(tag: string = 'dot-display'): void {
		if (!customElements.get(tag)) customElements.define(tag, this)
	}

	/** Applies a theme and dimensions to the display, resizes the canvas, and triggers a full render.
	 *  Must be called before setData / forceUpdate produce visible output.
	 *  @param theme   Visual parameters and color palette.
	 *  @param cols    Number of virtual pixel columns.
	 *  @param rows    Number of virtual pixel rows.
	 *  @param debug   When true, draws a red border around each partial render rect for ~800 ms. */
	public init(theme: Theme, cols: number, rows: number, debug: boolean = false): void {
		this.theme = theme
		this.cols = cols
		this.rows = rows
		this.debug = debug

		this.data = new Uint8Array(rows * cols)
		this.painted = new Uint8Array(rows * cols)
		this.changed = new Int32Array(rows * cols)
		this.applyGeometry()

		if (!this.listenersAttached) {
			this.attachPointerListeners()
			this.listenersAttached = true
		}
	}

	/** Sizes the canvas for the current devicePixelRatio and schedules a full repaint. */
	private applyGeometry(): void {
		this.sizeCanvas()
		this.requestUpdate()
	}

	/** Sizes the canvas for the current theme, grid and devicePixelRatio; the next render paints everything.
	 *  All drawing sizes are whole device pixels, so every dot is the same size and has hard edges
	 *  at any scale; the CSS size follows from them and may differ slightly from
	 *  cols × (dotSize + gap) when the ratio is fractional. */
	private sizeCanvas(): void {
		if (!this.theme) return
		const theme = this.theme
		const ratio = window.devicePixelRatio || 1
		this.pixelRatio = ratio

		this.dotPixels   = DotDisplay.toDevicePixels(theme.dotSize, ratio)
		this.fullDotSize = this.dotPixels + DotDisplay.toDevicePixels(theme.gap, ratio)

		this.hasSoftGap = theme.softGap > 0
		const border = DotDisplay.toDevicePixels(theme.softGapWidth, ratio)
		const allEdges = theme.softGapEdges === 'all'
		this.softGapInnerSize    = allEdges ? this.dotPixels - 2 * border : this.dotPixels - border
		this.softGapInnerOffsetX = allEdges ? border : 0
		this.softGapInnerOffsetY = allEdges ? border : 0

		// Setting the size clears the canvas, so the next render has to paint everything.
		this.canva.width  = this.fullDotSize * this.cols
		this.canva.height = this.fullDotSize * this.rows
		this.canva.style.width  = `${this.canva.width / ratio}px`
		this.canva.style.height = `${this.canva.height / ratio}px`

		this.paintedValid = false
	}

	/** Converts a length in CSS pixels to whole device pixels; a non-zero length never becomes 0. */
	private static toDevicePixels(cssPixels: number, ratio: number): number {
		if (cssPixels <= 0) return 0
		return Math.max(1, Math.round(cssPixels * ratio))
	}

	/** Starts watching for devicePixelRatio changes (browser zoom, moving to another screen)
	 *  and catches up with a change that happened while the element was not connected. */
	public connectedCallback(): void {
		this.watchPixelRatio()
		if (this.theme && (window.devicePixelRatio || 1) !== this.pixelRatio) this.applyGeometry()
	}

	/** Stops watching for devicePixelRatio changes. */
	public disconnectedCallback(): void {
		this.stopWatchingPixelRatio?.()
		this.stopWatchingPixelRatio = null
	}

	/** Waits for devicePixelRatio to leave its current value, then resizes the canvas and waits again.
	 *  This covers a display that is not being repainted; render() checks the ratio as well.
	 *  A resolution media query only reports leaving one value, so it is re-armed after each change. */
	private watchPixelRatio(): void {
		this.stopWatchingPixelRatio?.()
		const query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
		/** Handles the ratio leaving the watched value. */
		const onChange = (): void => {
			this.watchPixelRatio()
			if ((window.devicePixelRatio || 1) !== this.pixelRatio) this.applyGeometry()
		}
		query.addEventListener('change', onChange)
		this.stopWatchingPixelRatio = (): void => query.removeEventListener('change', onChange)
	}

	/** Schedules a render on the next animation frame, accumulating the dirty rect.
	 *  Omitting rect requests a full render. */
	protected requestUpdate(rect?: Rect, debug: boolean = false): void {
		if (this.renderPending) {
			if (rect && this.pendingRect) {
				this.pendingRect = unionRect(this.pendingRect, rect)
			} else {
				this.pendingRect = null
			}
			if (debug) this.pendingDebug = true
			return
		}

		this.pendingRect = rect ?? null
		this.pendingDebug = debug
		this.renderPending = true

		requestAnimationFrame(() => {
			this.render(this.pendingRect ?? undefined, this.pendingDebug)
			this.renderPending = false
			this.pendingRect = null
			this.pendingDebug = false
		})
	}

	/** Schedules a repaint of the dots that changed since they were last painted.
	 *  With a rect only that region is checked; without one the whole buffer is. */
	public forceUpdate(rect?: Rect): void {
		this.requestUpdate(rect, this.debug)
	}

	/** Converts physical client coordinates to grid (virtual-pixel) coordinates.
	 *  Result is clamped to [0, cols-1] / [0, rows-1].
	 *  @param clientX  Physical X coordinate from a MouseEvent.
	 *  @param clientY  Physical Y coordinate from a MouseEvent.
	 *  @returns Grid position and whether the pointer was outside canvas bounds. */
	private clientToGrid(clientX: number, clientY: number): { x: number; y: number; outside: boolean } {
		const bounds = this.canva.getBoundingClientRect()
		const rawX = (clientX - bounds.left) / bounds.width  * this.cols
		const rawY = (clientY - bounds.top)  / bounds.height * this.rows
		const outside = rawX < 0 || rawX >= this.cols || rawY < 0 || rawY >= this.rows
		const x = Math.max(0, Math.min(this.cols - 1, Math.floor(rawX)))
		const y = Math.max(0, Math.min(this.rows - 1, Math.floor(rawY)))
		return { x, y, outside }
	}

	/** Builds a DisplayPointerEventDetail from a MouseEvent and pre-computed grid position.
	 *  @param e   Source MouseEvent.
	 *  @param pos Pre-computed grid coordinates from clientToGrid(). */
	private buildPointerDetail(
		e: MouseEvent,
		pos: { x: number; y: number; outside: boolean }
	): DisplayPointerEventDetail {
		return {
			x:        pos.x,
			y:        pos.y,
			outside:  pos.outside,
			buttons:  e.buttons,
			button:   e.button,
			altKey:   e.altKey,
			ctrlKey:  e.ctrlKey,
			shiftKey: e.shiftKey,
			metaKey:  e.metaKey,
		}
	}

	/** Registers mouse and wheel listeners on the internal canvas and re-dispatches
	 *  simplified CustomEvents on the host element with grid-space coordinates.
	 *  For mousemove: skips dispatch when the pointer stays within the same virtual pixel.
	 *  Called once from init() after dimensions are known. */
	private attachPointerListeners(): void {
		this.canva.addEventListener('mousemove', (e: MouseEvent) => {
			const pos = this.clientToGrid(e.clientX, e.clientY)
			if (pos.x === this.lastGridX && pos.y === this.lastGridY) return
			this.lastGridX = pos.x
			this.lastGridY = pos.y
			this.dispatchEvent(new CustomEvent<DisplayPointerEventDetail>(
				DOT_EVENT.POINTER_MOVE,
				{ detail: this.buildPointerDetail(e, pos), bubbles: true, composed: true }
			))
		})

		this.canva.addEventListener('mousedown', (e: MouseEvent) => {
			const pos = this.clientToGrid(e.clientX, e.clientY)
			this.dispatchEvent(new CustomEvent<DisplayPointerEventDetail>(
				DOT_EVENT.POINTER_DOWN,
				{ detail: this.buildPointerDetail(e, pos), bubbles: true, composed: true }
			))
		})

		this.canva.addEventListener('mouseup', (e: MouseEvent) => {
			const pos = this.clientToGrid(e.clientX, e.clientY)
			this.dispatchEvent(new CustomEvent<DisplayPointerEventDetail>(
				DOT_EVENT.POINTER_UP,
				{ detail: this.buildPointerDetail(e, pos), bubbles: true, composed: true }
			))
		})

		this.canva.addEventListener('click', (e: MouseEvent) => {
			const pos = this.clientToGrid(e.clientX, e.clientY)
			this.dispatchEvent(new CustomEvent<DisplayPointerEventDetail>(
				DOT_EVENT.CLICK,
				{ detail: this.buildPointerDetail(e, pos), bubbles: true, composed: true }
			))
		})

		this.canva.addEventListener('contextmenu', (e: MouseEvent) => {
			e.preventDefault()
		})

		this.canva.addEventListener('wheel', (e: WheelEvent) => {
			e.preventDefault()
			const pos = this.clientToGrid(e.clientX, e.clientY)
			const detail: DisplayWheelEventDetail = {
				...this.buildPointerDetail(e, pos),
				deltaX:    e.deltaX,
				deltaY:    e.deltaY,
				deltaZ:    e.deltaZ,
				deltaMode: e.deltaMode,
			}
			this.dispatchEvent(new CustomEvent<DisplayWheelEventDetail>(
				DOT_EVENT.WHEEL,
				{ detail, bubbles: true, composed: true }
			))
		}, { passive: false })
	}

	/** Attaches an external buffer as the display data source (zero-copy).
	 *  The next render paints every dot, whatever was on the canvas before. */
	public setData(externalBuffer: Uint8Array): void {
		if (externalBuffer.length !== this.rows * this.cols) {
			throw new Error(`Buffer size mismatch: expected ${this.rows * this.cols}, got ${externalBuffer.length}`)
		}
		this.data = externalBuffer
		this.paintedValid = false
		this.requestUpdate()
	}

	/** Paints the dots whose value differs from the one last painted, grouped by color —
	 *  one fillStyle change per palette entry.
	 *  When rect is provided only that region is checked; otherwise the whole buffer is.
	 *  Every dot in the region is painted when `force` is set, and every dot of the display
	 *  on the first render after init() or setData().
	 *
	 *  All coordinates are device pixels (see applyGeometry); dotSize and W below are the theme's
	 *  dotSize and softGapWidth converted to device pixels.
	 *  When softGap > 0, each virtual pixel is drawn in two passes:
	 *  1. Full dotSize×dotSize rect in the pre-blended border color.
	 *  2. Inner rect in the full palette color; its size and offset depend on softGapEdges:
	 *     - 'all':          size=(dotSize-2W)², offset=(W,W)  — border on all four sides
	 *     - 'right-bottom': size=(dotSize-W)²,  offset=(0,0)  — border only on right and bottom
	 *  Has no visible effect when dotSize ≤ W.
	 *  @param rect   Region to check, in grid coordinates.
	 *  @param debug  When true, draws the timing label and a red border around the region.
	 *  @param force  When true, paints every dot in the region, changed or not. */
	protected render(rect?: Rect, debug: boolean = false, force: boolean = false): void {
		if (!this.data || !this.theme || !this.painted || !this.changed) return

		// Second line of defence next to the media-query watcher: a display that is being repainted
		// picks up a new devicePixelRatio even if no change event was delivered.
		if ((window.devicePixelRatio || 1) !== this.pixelRatio) this.sizeCanvas()

		// The fps label lies outside any dirty rect, so once debug is off everything is painted again.
		if (!this.debug && this.debugLabelDrawn) {
			this.debugLabelDrawn = false
			this.paintedValid = false
		}

		const renderStart = performance.now()

		const { palette } = this.theme
		const dotSize = this.dotPixels
		const { fullDotSize, hasSoftGap, softGapInnerSize, softGapInnerOffsetX, softGapInnerOffsetY, cols, data, painted, changed, ctx } = this

		// A canvas that does not match `painted` has to be painted whole, whatever region was asked for.
		const paintAll = force || !this.paintedValid
		if (!this.paintedValid) rect = undefined

		const colStart = rect ? Math.max(0, rect.x) : 0
		const rowStart = rect ? Math.max(0, rect.y) : 0
		const colEnd   = rect ? Math.min(this.cols, rect.x + rect.w) : this.cols
		const rowEnd   = rect ? Math.min(this.rows, rect.y + rect.h) : this.rows

		const pxX = colStart * fullDotSize
		const pxY = rowStart * fullDotSize
		const pxW = (colEnd - colStart) * fullDotSize
		const pxH = (rowEnd - rowStart) * fullDotSize

		ctx.fillStyle = palette.background
		if (paintAll) ctx.fillRect(pxX, pxY, pxW, pxH)

		// Collect the dots to paint, clear their cells (one fillRect per horizontal run) and build
		// a bitmask of the color indices among them, so that empty color passes are skipped.
		let changedCount = 0
		let usedMask = 0
		{
			let rowBase = rowStart * cols + colStart
			for (let row = rowStart; row < rowEnd; row++, rowBase += cols) {
				let bufIdx = rowBase
				let runStart = -1
				for (let col = colStart; col < colEnd; col++, bufIdx++) {
					const value = data[bufIdx]
					if (paintAll || painted[bufIdx] !== value) {
						painted[bufIdx] = value
						changed[changedCount++] = bufIdx
						usedMask |= (1 << value)
						if (runStart < 0) runStart = col
					} else if (runStart >= 0) {
						ctx.fillRect(runStart * fullDotSize, row * fullDotSize, (col - runStart) * fullDotSize, fullDotSize)
						runStart = -1
					}
				}
				if (runStart >= 0 && !paintAll)
					ctx.fillRect(runStart * fullDotSize, row * fullDotSize, (colEnd - runStart) * fullDotSize, fullDotSize)
			}
		}
		this.paintedValid = true

		for (let colorIndex = 0; colorIndex < palette.count; colorIndex++) {
			if (!(usedMask & (1 << colorIndex))) continue
			if (hasSoftGap) {
				// Pass 1: full dot rect in border (blended) color
				ctx.fillStyle = palette.getBorderColor(colorIndex)
				for (let index = 0; index < changedCount; index++) {
					const bufIdx = changed[index]
					if (data[bufIdx] !== colorIndex) continue
					const row = (bufIdx / cols) | 0
					ctx.fillRect((bufIdx - row * cols) * fullDotSize, row * fullDotSize, dotSize, dotSize)
				}
				// Pass 2: inner rect in full color (only when there is room beyond the border)
				if (softGapInnerSize > 0) {
					ctx.fillStyle = palette.getColor(colorIndex)
					for (let index = 0; index < changedCount; index++) {
						const bufIdx = changed[index]
						if (data[bufIdx] !== colorIndex) continue
						const row = (bufIdx / cols) | 0
						ctx.fillRect((bufIdx - row * cols) * fullDotSize + softGapInnerOffsetX, row * fullDotSize + softGapInnerOffsetY, softGapInnerSize, softGapInnerSize)
					}
				}
			} else {
				ctx.fillStyle = palette.getColor(colorIndex)
				for (let index = 0; index < changedCount; index++) {
					const bufIdx = changed[index]
					if (data[bufIdx] !== colorIndex) continue
					const row = (bufIdx / cols) | 0
					ctx.fillRect((bufIdx - row * cols) * fullDotSize, row * fullDotSize, dotSize, dotSize)
				}
			}
		}

		if (debug) {
			const elapsed = performance.now() - renderStart
			const fps = elapsed > 0 ? Math.round(1000 / elapsed) : 9999

			// The overlay is laid out in CSS pixels and scaled to device pixels.
			const ratio = this.pixelRatio
			this.ctx.save()
			this.ctx.font = `bold ${11 * ratio}px monospace`
			this.ctx.textAlign = 'right'
			this.ctx.textBaseline = 'bottom'
			this.ctx.fillStyle = '#000000'
			this.ctx.fillRect(this.canva.width - 82 * ratio, this.canva.height - 18 * ratio, 80 * ratio, 16 * ratio)
			this.ctx.fillStyle = 'red'
			this.ctx.fillText(`${fps} fps`, this.canva.width - 4 * ratio, this.canva.height - 3 * ratio)
			this.ctx.restore()
			this.debugLabelDrawn = true

			if (rect) {
				const line = Math.max(1, Math.round(ratio))
				this.ctx.strokeStyle = 'red'
				this.ctx.lineWidth = line
				this.ctx.strokeRect(pxX + line / 2, pxY + line / 2, pxW - line, pxH - line)
				// Removes the outline; if debug was turned off meanwhile, this render removes the label too.
				setTimeout(() => this.render(rect, false, true), 800)
			}
		}
	}
}
