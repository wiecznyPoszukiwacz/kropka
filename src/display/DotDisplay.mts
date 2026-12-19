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

	protected renderPending: boolean = false
	/** Accumulated dirty region for the pending RAF; null means full render. */
	private pendingRect: Rect | null = null
	/** Debug flag stored for the pending RAF — true triggers the red border overlay. */
	private pendingDebug: boolean = false

	/** When true, a red 1px border is drawn around each partial render rect for ~800 ms. */
	protected debug: boolean = false

	/** Grid column of the last emitted dot:pointermove; -1 before any event. */
	private lastGridX: number = -1
	/** Grid row of the last emitted dot:pointermove; -1 before any event. */
	private lastGridY: number = -1
	/** True after attachPointerListeners() has run; prevents double-binding on re-init. */
	private listenersAttached: boolean = false

	/** Active theme applied via init(). Null until init() is called. */
	protected theme: Theme | null = null

	/** fullDotSize = dotSize + gap; cached on init for hot-path use. */
	protected fullDotSize: number = 0

	/** True when theme.softGap > 0; cached on init. */
	protected hasSoftGap: boolean = false
	/** Inner rect size for soft-gap pass 2; cached on init. */
	protected softGapInnerSize: number = 0
	/** Inner rect X offset for soft-gap pass 2; cached on init. */
	protected softGapInnerOffsetX: number = 0
	/** Inner rect Y offset for soft-gap pass 2; cached on init. */
	protected softGapInnerOffsetY: number = 0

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

		this.fullDotSize = theme.dotSize + theme.gap

		this.hasSoftGap = theme.softGap > 0
		const W = theme.softGapWidth
		this.softGapInnerSize    = theme.softGapEdges === 'all' ? theme.dotSize - 2 * W : theme.dotSize - W
		this.softGapInnerOffsetX = theme.softGapEdges === 'all' ? W : 0
		this.softGapInnerOffsetY = theme.softGapEdges === 'all' ? W : 0

		const canvaWidth  = this.fullDotSize * cols
		const canvaHeight = this.fullDotSize * rows

		this.canva.width  = canvaWidth
		this.canva.height = canvaHeight
		this.canva.style.width  = `${canvaWidth}px`
		this.canva.style.height = `${canvaHeight}px`

		this.data = new Uint8Array(rows * cols)
		this.requestUpdate()

		if (!this.listenersAttached) {
			this.attachPointerListeners()
			this.listenersAttached = true
		}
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

	/** Schedules a re-render limited to the given region, or full render if omitted. */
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

	/** Attaches an external buffer as the display data source (zero-copy). */
	public setData(externalBuffer: Uint8Array): void {
		if (externalBuffer.length !== this.rows * this.cols) {
			throw new Error(`Buffer size mismatch: expected ${this.rows * this.cols}, got ${externalBuffer.length}`)
		}
		this.data = externalBuffer
		this.requestUpdate()
	}

	/** Renders dots grouped by color — one fillStyle change per palette entry.
	 *  When rect is provided only that region is redrawn; otherwise the full canvas is redrawn.
	 *
	 *  When softGap > 0, each virtual pixel is drawn in two passes:
	 *  1. Full dotSize×dotSize rect in the pre-blended border color.
	 *  2. Inner rect in the full palette color; its size and offset depend on softGapEdges:
	 *     - 'all':          size=(dotSize-2W)², offset=(W,W)  — border on all four sides
	 *     - 'right-bottom': size=(dotSize-W)²,  offset=(0,0)  — border only on right and bottom
	 *  where W = softGapWidth.  Has no visible effect when dotSize ≤ softGapWidth. */
	protected render(rect?: Rect, debug: boolean = false): void {
		if (!this.data || !this.theme) return

		const renderStart = performance.now()

		const { dotSize, palette } = this.theme
		const { fullDotSize, hasSoftGap, softGapInnerSize, softGapInnerOffsetX, softGapInnerOffsetY } = this

		const colStart = rect ? Math.max(0, rect.x) : 0
		const rowStart = rect ? Math.max(0, rect.y) : 0
		const colEnd   = rect ? Math.min(this.cols, rect.x + rect.w) : this.cols
		const rowEnd   = rect ? Math.min(this.rows, rect.y + rect.h) : this.rows

		const pxX = colStart * fullDotSize
		const pxY = rowStart * fullDotSize
		const pxW = (colEnd - colStart) * fullDotSize
		const pxH = (rowEnd - rowStart) * fullDotSize

		this.ctx.fillStyle = palette.background
		this.ctx.fillRect(pxX, pxY, pxW, pxH)

		// Prescan dirty rect to build a bitmask of color indices actually present.
		// Skips empty color passes — significant saving with sparse palettes.
		let usedMask = 0
		{
			let rowBase = rowStart * this.cols + colStart
			for (let row = rowStart; row < rowEnd; row++, rowBase += this.cols) {
				let bufIdx = rowBase
				for (let col = colStart; col < colEnd; col++, bufIdx++)
					usedMask |= (1 << this.data![bufIdx])
			}
		}

		for (let colorIndex = 0; colorIndex < palette.count; colorIndex++) {
			if (!(usedMask & (1 << colorIndex))) continue
			if (hasSoftGap) {
				// Pass 1: full dot rect in border (blended) color
				this.ctx.fillStyle = palette.getBorderColor(colorIndex)
				{
					let rowBase = rowStart * this.cols + colStart
					for (let row = rowStart; row < rowEnd; row++, rowBase += this.cols) {
						let bufIdx = rowBase
						for (let col = colStart; col < colEnd; col++, bufIdx++) {
							if (this.data![bufIdx] === colorIndex)
								this.ctx.fillRect(col * fullDotSize, row * fullDotSize, dotSize, dotSize)
						}
					}
				}
				// Pass 2: inner rect in full color (only when there is room beyond the border)
				if (softGapInnerSize > 0) {
					this.ctx.fillStyle = palette.getColor(colorIndex)
					let rowBase = rowStart * this.cols + colStart
					for (let row = rowStart; row < rowEnd; row++, rowBase += this.cols) {
						let bufIdx = rowBase
						for (let col = colStart; col < colEnd; col++, bufIdx++) {
							if (this.data![bufIdx] === colorIndex)
								this.ctx.fillRect(col * fullDotSize + softGapInnerOffsetX, row * fullDotSize + softGapInnerOffsetY, softGapInnerSize, softGapInnerSize)
						}
					}
				}
			} else {
				this.ctx.fillStyle = palette.getColor(colorIndex)
				let rowBase = rowStart * this.cols + colStart
				for (let row = rowStart; row < rowEnd; row++, rowBase += this.cols) {
					let bufIdx = rowBase
					for (let col = colStart; col < colEnd; col++, bufIdx++) {
						if (this.data![bufIdx] === colorIndex)
							this.ctx.fillRect(col * fullDotSize, row * fullDotSize, dotSize, dotSize)
					}
				}
			}
		}

		if (debug) {
			const elapsed = performance.now() - renderStart
			const fps = elapsed > 0 ? Math.round(1000 / elapsed) : 9999

			this.ctx.save()
			this.ctx.font = 'bold 11px monospace'
			this.ctx.textAlign = 'right'
			this.ctx.textBaseline = 'bottom'
			this.ctx.fillStyle = '#000000'
			this.ctx.fillRect(this.canva.width - 82, this.canva.height - 18, 80, 16)
			this.ctx.fillStyle = 'red'
			this.ctx.fillText(`${fps} fps`, this.canva.width - 4, this.canva.height - 3)
			this.ctx.restore()

			if (rect) {
				this.ctx.strokeStyle = 'red'
				this.ctx.lineWidth = 1
				this.ctx.strokeRect(pxX + 0.5, pxY + 0.5, pxW - 1, pxH - 1)
				setTimeout(() => this.render(rect, false), 800)
			}
		}
	}
}
