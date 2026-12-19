import './explain.css'
import './nav.css'
import { DotDisplay, ColorPalette, DOT_EVENT, unionRect } from '../src/display/index.mjs'
import type { DisplayPointerEventDetail, Rect } from '../src/display/index.mjs'
import { Layer, LayerCompositor } from '../src/ui/LayerCompositor/index.mjs'
import { DrawLayer, TextLayer, DecoratedWindowLayer } from '../src/ui/layers/index.mjs'
import { FontRegistry } from '../src/ui/FontRegistry.mjs'
import { UiTheme } from '../src/ui/UiTheme.mjs'
import { amberPhosphor, atariBlue, greenPhosphor } from './themes.mjs'
import type { LayerName, SceneName } from './types.mjs'

DotDisplay.define()

/** Every text role resolved to the compact 5×7 bitmap font. */
const fontRoles: Record<string, string> = {
	[FontRegistry.TEXT]: '5x7',
	[FontRegistry.TITLE]: '5x7',
	[FontRegistry.SYSTEM]: '5x7',
}

/** Returns the distance between neighbouring dots of a display in CSS pixels.
 *  The display sizes its dots in whole device pixels, so on a fractional devicePixelRatio this
 *  differs slightly from dotSize + gap; overlays positioned over the canvas must use this value.
 *  Read from the canvas style rather than its layout box, so it works while the scene is hidden. */
function cssPitch(display: DotDisplay): number {
	const canvas = display.shadowRoot?.querySelector('canvas')
	if (!canvas) throw new Error('display has no canvas')
	return parseFloat(canvas.style.width) / display.cols
}

/** Returns the element with the given id, or throws when the markup is out of sync with this script. */
function byId<T extends HTMLElement>(id: string): T {
	const element = document.getElementById(id)
	if (!element) throw new Error(`explain: element #${id} not found`)
	return element as T
}

// ── Scene 1: a display is a buffer ───────────────────────────────────────────

/** Builds the buffer scene: a small display next to the same bytes written out as numbers.
 *  Clicking a dot flips its byte; hovering a dot outlines its number. */
function initBufferScene(): void {
	const cols = 19
	const rows = 11
	const dotSize = 24
	const gap = 4
	const theme = new UiTheme({ palette: amberPhosphor, dotSize, gap, softGapWidth: 2, fontRoles })

	const display = byId<DotDisplay>('buffer-display')
	display.init(theme, cols, rows)

	const compositor = new LayerCompositor(cols, rows, theme)
	const text = compositor.createLayer({ x: 1, y: 1, w: 17, h: 7, LayerClass: TextLayer })
	text.align = 'left'
	text.text = 'dot'
	const underline = compositor.createLayer({ x: 1, y: 9, w: 17, h: 1, LayerClass: DrawLayer })
	underline.fill(ColorPalette.SECONDARY)
	compositor.composite()

	const buffer = compositor.getData()
	display.setData(buffer)

	const pitch = cssPitch(display)
	const numbers = byId<HTMLDivElement>('buffer-numbers')
	numbers.style.gridTemplateColumns = `repeat(${cols}, ${pitch}px)`
	numbers.style.gridAutoRows = `${pitch}px`

	const cells: HTMLSpanElement[] = []
	/** Writes the current byte of dot `index` into its number cell. */
	const paintCell = (index: number): void => {
		const value = buffer[index]
		const cell = cells[index]
		cell.textContent = String(value)
		cell.classList.toggle('set', value !== ColorPalette.OFF)
		cell.style.color = value === ColorPalette.OFF ? '' : amberPhosphor.getColor(value)
	}
	for (let index = 0; index < buffer.length; index++) {
		const cell = document.createElement('span')
		numbers.appendChild(cell)
		cells.push(cell)
		paintCell(index)
	}

	byId('buffer-type').textContent = `Uint8Array(${buffer.length})  —  ${cols} × ${rows} dots, one byte each`

	const legend = byId('buffer-legend')
	const names: Record<number, string> = {
		[ColorPalette.OFF]: 'off',
		[ColorPalette.ON]: 'on',
		[ColorPalette.SECONDARY]: 'accent',
	}
	for (const value of [ColorPalette.OFF, ColorPalette.ON, ColorPalette.SECONDARY]) {
		const item = document.createElement('span')
		const swatch = document.createElement('i')
		swatch.style.background = amberPhosphor.getColor(value)
		item.append(`${value} →`, swatch, names[value])
		legend.appendChild(item)
	}

	let hot: HTMLSpanElement | null = null
	display.addEventListener(DOT_EVENT.POINTER_MOVE, (event: Event) => {
		const detail = (event as CustomEvent<DisplayPointerEventDetail>).detail
		hot?.classList.remove('hot')
		hot = detail.outside ? null : cells[detail.y * cols + detail.x]
		hot?.classList.add('hot')
	})
	display.addEventListener(DOT_EVENT.CLICK, (event: Event) => {
		const detail = (event as CustomEvent<DisplayPointerEventDetail>).detail
		const index = detail.y * cols + detail.x
		buffer[index] = buffer[index] === ColorPalette.OFF ? ColorPalette.ON : ColorPalette.OFF
		paintCell(index)
		display.forceUpdate({ x: detail.x, y: detail.y, w: 1, h: 1 })
	})
}

// ── Scene 2: layers are composited into the buffer ───────────────────────────

/** Grid size of the layers scene. */
const LAYERS_COLS = 64
const LAYERS_ROWS = 36

/** Label and one-line description of each layer, bottom to top. */
const LAYER_INFO: Record<LayerName, [string, string]> = {
	background: ['background', 'DrawLayer, opaque'],
	text: ['text', 'TextLayer, transparent around glyphs'],
	window: ['window', 'DecoratedWindowLayer with a child'],
	cursor: ['cursor', 'DrawLayer, inverts what is below'],
}

/** Builds a compositor holding the layers scene.
 *  With `only` set, just that one layer is added — used to show each layer on its own. */
function buildLayerScene(theme: UiTheme, only?: LayerName): LayerCompositor {
	const compositor = new LayerCompositor(LAYERS_COLS, LAYERS_ROWS, theme)
	/** True when the given layer belongs in this compositor. */
	const wanted = (name: LayerName): boolean => only === undefined || only === name

	if (wanted('background')) {
		const background = compositor.createLayer({ LayerClass: DrawLayer })
		background.fill(ColorPalette.OFF)
		background.drawRect(0, 0, LAYERS_COLS, LAYERS_ROWS, ColorPalette.ON)
		for (let y = 13; y < LAYERS_ROWS - 2; y += 3) {
			for (let x = 3; x < LAYERS_COLS - 2; x += 3) background.setPixel(x, y, ColorPalette.ON)
		}
	}

	if (wanted('text')) {
		const text = compositor.createLayer({ x: 2, y: 3, w: LAYERS_COLS - 4, h: 7, LayerClass: TextLayer })
		text.align = 'center'
		text.text = 'KROPKA'
	}

	if (wanted('window')) {
		const win = compositor.createLayer({ x: 12, y: 14, w: 40, h: 19, LayerClass: DecoratedWindowLayer })
		win.title = 'WINDOW'
		win.setActive(true)
		const content = win.createLayer({
			x: win.contentX, y: win.contentY, w: win.contentW, h: win.contentH, LayerClass: TextLayer,
		})
		content.align = 'center'
		content.text = 'hello'
	}

	if (wanted('cursor')) {
		const cursor = compositor.createLayer({ x: 40, y: 12, w: 6, h: 9, LayerClass: DrawLayer })
		cursor.overlay = true
		const arrow: [number, number][] = [
			[0, 0],
			[0, 1], [1, 1],
			[0, 2], [1, 2], [2, 2],
			[0, 3], [1, 3], [2, 3], [3, 3],
			[0, 4], [1, 4], [2, 4], [3, 4], [4, 4],
			[0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5],
			[0, 6], [1, 6], [2, 6],
			[0, 7], [1, 7],
			[0, 8],
		]
		for (const [x, y] of arrow) cursor.setPixel(x, y, Layer.INVERT)
	}

	compositor.composite()
	return compositor
}

/** Builds the layers scene: every layer on its own tilted display, plus the composited result. */
function initLayersScene(): void {
	const theme = new UiTheme({ palette: atariBlue, dotSize: 6, gap: 0, softGapEdges: 'right-bottom', fontRoles })

	const stack = byId<HTMLDivElement>('layer-stack')
	const topToBottom: LayerName[] = ['cursor', 'window', 'text', 'background']
	for (const name of topToBottom) {
		const row = document.createElement('div')
		row.className = 'layer-row'

		const label = document.createElement('div')
		label.className = 'layer-label'
		const title = document.createElement('b')
		title.textContent = LAYER_INFO[name][0]
		label.append(title, LAYER_INFO[name][1])

		const tile = document.createElement('div')
		tile.className = 'layer-tile'
		const display = document.createElement('dot-display') as DotDisplay
		tile.appendChild(display)

		row.append(label, tile)
		stack.appendChild(row)

		display.init(theme, LAYERS_COLS, LAYERS_ROWS)
		display.setData(buildLayerScene(theme, name).getData())
	}

	const result = byId<DotDisplay>('layers-result')
	result.init(theme, LAYERS_COLS, LAYERS_ROWS)
	result.setData(buildLayerScene(theme).getData())
}

// ── Scene 3: only the changed dots are repainted ── ───────────────────────────

/** Builds the refresh scene and returns its step function.
 *  Each call advances the scene by one change (a window moves or a counter ticks),
 *  asks the display to check the reported dirty rectangle, outlines that rectangle in red
 *  and counts the dots in it that actually changed, which are the ones the display repaints. */
function initRefreshScene(): (step: number) => void {
	const cols = 80
	const rows = 40
	const dotSize = 7
	const gap = 0
	const theme = new UiTheme({ palette: greenPhosphor, dotSize, gap, softGapEdges: 'right-bottom', fontRoles })

	const display = byId<DotDisplay>('refresh-display')
	display.init(theme, cols, rows)

	const compositor = new LayerCompositor(cols, rows, theme)
	const background = compositor.createLayer({ LayerClass: DrawLayer })
	background.fill(ColorPalette.OFF)
	background.drawRect(0, 0, cols, rows, ColorPalette.ON)

	const counterWindow = compositor.createLayer({ x: 4, y: 4, w: 48, h: 17, LayerClass: DecoratedWindowLayer })
	counterWindow.title = 'COUNTER'
	const counter = counterWindow.createLayer({
		x: counterWindow.contentX, y: counterWindow.contentY,
		w: counterWindow.contentW, h: counterWindow.contentH, LayerClass: TextLayer,
	})
	counter.align = 'center'
	counter.text = '0000'

	const moverW = 38
	const moverMinX = 4
	const moverRange = cols - moverW - 2 * moverMinX
	const mover = compositor.createLayer({ x: moverMinX, y: 21, w: moverW, h: 15, LayerClass: DecoratedWindowLayer })
	mover.title = 'MOVER'
	mover.setActive(true)

	compositor.composite()
	const data = compositor.getData()
	display.setData(data)
	/** The buffer as it was after the previous step, to count the dots that changed since. */
	const previous = data.slice()

	let dirty: Rect | null = null
	compositor.on('refresh', (rect: Rect) => {
		dirty = dirty ? unionRect(dirty, rect) : rect
	})

	const box = byId<HTMLDivElement>('refresh-box')
	const stats = byId('refresh-stats')
	const total = cols * rows

	return (step: number): void => {
		dirty = null
		if (step % 4 === 3) {
			counter.text = String(step).padStart(4, '0')
		} else {
			// Moves happen on three of every four steps; count only those to keep the motion even.
			const moves = step - Math.floor((step + 1) / 4)
			const phase = (moves * 2) % (2 * moverRange)
			mover.x = moverMinX + (phase <= moverRange ? phase : 2 * moverRange - phase)
		}
		// TypeScript cannot see the assignment made inside the refresh callback.
		const rect = dirty as Rect | null
		if (!rect) return

		display.forceUpdate(rect)
		// Measured on each step: the pitch changes with the browser zoom.
		const pitch = cssPitch(display)
		box.style.display = 'block'
		box.style.left = `${rect.x * pitch}px`
		box.style.top = `${rect.y * pitch}px`
		box.style.width = `${rect.w * pitch}px`
		box.style.height = `${rect.h * pitch}px`

		let repainted = 0
		for (let y = Math.max(0, rect.y); y < Math.min(rows, rect.y + rect.h); y++) {
			for (let x = Math.max(0, rect.x); x < Math.min(cols, rect.x + rect.w); x++) {
				const index = y * cols + x
				if (data[index] !== previous[index]) repainted++
				previous[index] = data[index]
			}
		}
		const share = (repainted / total * 100).toFixed(1)
		stats.textContent = `step ${String(step).padStart(3, '0')}  —  checked ${rect.w} × ${rect.h}, repainted ${repainted} of ${total} dots (${share}%)`
	}
}

// ── Page setup ───────────────────────────────────────────────────────────────

/** Initialises all scenes and applies the URL parameters:
 *  `?scene=buffer|layers|refresh` shows a single scene without prose (for screenshots),
 *  `?frame=N` freezes the refresh scene after N steps instead of animating it. */
function main(): void {
	const params = new URLSearchParams(location.search)

	initBufferScene()
	initLayersScene()
	const stepRefresh = initRefreshScene()

	const scene = params.get('scene') as SceneName | null
	if (scene) {
		document.documentElement.classList.add('shot')
		document.body.classList.add('shot')
		byId(scene).classList.add('active')
	}

	const frame = params.get('frame')
	if (frame !== null) {
		const last = Number(frame)
		for (let step = 0; step <= last; step++) stepRefresh(step)
		return
	}

	let step = 0
	setInterval(() => { stepRefresh(step++) }, 300)
}

main()
