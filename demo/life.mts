import './explain.css'
import './life.css'
import { DotDisplay, ColorPalette } from '../src/display/index.mjs'
import type { Rect } from '../src/display/index.mjs'
import { LayerCompositor } from '../src/ui/LayerCompositor/index.mjs'
import { DrawLayer, TextLayer, DecoratedWindowLayer } from '../src/ui/layers/index.mjs'
import { WindowManager } from '../src/ui/WindowManager/index.mjs'
import { FontRegistry } from '../src/ui/FontRegistry.mjs'
import { UiTheme } from '../src/ui/UiTheme.mjs'
import { amberPhosphor, greenPhosphor } from './themes.mjs'

customElements.define('dot-display', DotDisplay)

/** Grid size shared by both displays. */
const COLS = 160
const ROWS = 100

/** Cell states, stored directly as palette indices in the layer buffer. */
const DEAD = ColorPalette.OFF
const ALIVE = ColorPalette.ON
/** A cell that died in the last generation; drawn dim for one step, counts as dead. */
const TRAIL = ColorPalette.SHADOW
/** A cell born in the last generation; drawn bright for one step, counts as alive. */
const BORN = ColorPalette.HIGHLIGHT

/** Milliseconds between generations. */
const STEP_MS = 90

/** Every text role resolved to the compact 5×7 bitmap font. */
const fontRoles: Record<string, string> = {
	[FontRegistry.TEXT]: '5x7',
	[FontRegistry.TITLE]: '5x7',
	[FontRegistry.SYSTEM]: '5x7',
}

/** Returns the element with the given id, or throws when the markup is out of sync with this script. */
function byId<T extends HTMLElement>(id: string): T {
	const element = document.getElementById(id)
	if (!element) throw new Error(`life: element #${id} not found`)
	return element as T
}

/** True for the two states that count as a living cell. */
function isAlive(value: number): boolean {
	return value === ALIVE || value === BORN
}

/** Computes the next generation of `cells` into `next` on a wrapping grid and returns the live-cell count. */
function nextGeneration(cells: Uint8Array, next: Uint8Array): number {
	let population = 0
	for (let y = 0; y < ROWS; y++) {
		const up = ((y + ROWS - 1) % ROWS) * COLS
		const row = y * COLS
		const down = ((y + 1) % ROWS) * COLS
		for (let x = 0; x < COLS; x++) {
			const left = (x + COLS - 1) % COLS
			const right = (x + 1) % COLS
			let neighbours = 0
			if (isAlive(cells[up + left])) neighbours++
			if (isAlive(cells[up + x])) neighbours++
			if (isAlive(cells[up + right])) neighbours++
			if (isAlive(cells[row + left])) neighbours++
			if (isAlive(cells[row + right])) neighbours++
			if (isAlive(cells[down + left])) neighbours++
			if (isAlive(cells[down + x])) neighbours++
			if (isAlive(cells[down + right])) neighbours++

			let state: number
			if (isAlive(cells[row + x])) {
				state = neighbours === 2 || neighbours === 3 ? ALIVE : TRAIL
			} else {
				state = neighbours === 3 ? BORN : DEAD
			}
			next[row + x] = state
			if (state !== DEAD && state !== TRAIL) population++
		}
	}
	return population
}

/** Fills `cells` with random living cells at roughly the given density (0–1). */
function randomize(cells: Uint8Array, density: number): void {
	for (let index = 0; index < cells.length; index++) {
		cells[index] = Math.random() < density ? ALIVE : DEAD
	}
}

/** Sets up the displays, the compositor, the simulation loop and the controls. */
function main(): void {
	const theme = new UiTheme({ palette: amberPhosphor, dotSize: 6, gap: 0, softGapEdges: 'right-bottom', fontRoles })
	const miniTheme = new UiTheme({ palette: greenPhosphor, dotSize: 2, gap: 0, fontRoles })

	const display = byId<DotDisplay>('life-display')
	const mini = byId<DotDisplay>('life-mini')
	display.init(theme, COLS, ROWS)
	mini.init(miniTheme, COLS, ROWS)

	const compositor = new LayerCompositor(COLS, ROWS, theme)

	// The simulation owns this layer's buffer: it writes cell states into `life.data` directly.
	const life = compositor.createLayer({ LayerClass: DrawLayer })
	const cells = life.data
	const scratch = new Uint8Array(cells.length)
	randomize(cells, 0.22)

	const win = compositor.createLayer({ x: 8, y: 8, w: 72, h: 28, LayerClass: DecoratedWindowLayer })
	win.title = 'LIFE'
	const generationText = win.createLayer({
		x: win.contentX, y: win.contentY + 1, w: win.contentW, h: 7, LayerClass: TextLayer,
	})
	const populationText = win.createLayer({
		x: win.contentX, y: win.contentY + 10, w: win.contentW, h: 7, LayerClass: TextLayer,
	})
	generationText.align = 'center'
	populationText.align = 'center'

	const windows = new WindowManager()
	windows.register(win)
	windows.setFocus(win)
	windows.subscribeCompositor(compositor)
	compositor.subscribeEvents(display)

	compositor.composite()
	const buffer = compositor.getData()
	display.setData(buffer)
	mini.setData(buffer)
	compositor.setOnRefresh((rect: Rect) => {
		display.forceUpdate(rect)
		mini.forceUpdate(rect)
	})

	let generation = 0
	/** Writes the generation number and the live-cell count into the window. */
	const showStats = (population: number): void => {
		generationText.text = `GEN ${String(generation).padStart(6, '0')}`
		populationText.text = `ALIVE ${String(population).padStart(5, '0')}`
	}
	/** Counts living cells in the current buffer. */
	const countAlive = (): number => {
		let population = 0
		for (let index = 0; index < cells.length; index++) if (isAlive(cells[index])) population++
		return population
	}
	/** Tells the compositor that the whole life layer changed. */
	const lifeChanged = (): void => { life.refresh(0, 0, COLS, ROWS) }

	/** Advances the simulation by one generation and repaints. */
	const step = (): void => {
		const population = nextGeneration(cells, scratch)
		cells.set(scratch)
		generation++
		lifeChanged()
		showStats(population)
	}

	/** Brings a small plus-shaped group of cells to life around (x, y). */
	const paint = (x: number, y: number): void => {
		const offsets: [number, number][] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
		for (const [dx, dy] of offsets) {
			const cx = (x + dx + COLS) % COLS
			const cy = (y + dy + ROWS) % ROWS
			cells[cy * COLS + cx] = ALIVE
		}
		life.refresh(Math.max(0, x - 1), Math.max(0, y - 1), 3, 3)
		showStats(countAlive())
	}

	compositor.setOnPointerMove(event => {
		const dragged = windows.dragging
		if (dragged) {
			dragged.x = Math.max(0, Math.min(COLS - dragged.w, event.displayX - windows.dragOffX))
			dragged.y = Math.max(0, Math.min(ROWS - dragged.h, event.displayY - windows.dragOffY))
			return
		}
		if ((event.detail.buttons & 1) && event.layer === life && !event.detail.outside) {
			paint(event.displayX, event.displayY)
		}
	})
	compositor.setOnClick(event => {
		if (event.layer === life) paint(event.displayX, event.displayY)
	})

	let timer: number | null = null
	const pauseButton = byId<HTMLButtonElement>('life-pause')
	/** Starts or stops the generation timer and updates the button label. */
	const setRunning = (running: boolean): void => {
		if (running && timer === null) timer = window.setInterval(step, STEP_MS)
		if (!running && timer !== null) {
			window.clearInterval(timer)
			timer = null
		}
		pauseButton.textContent = running ? 'Pause' : 'Resume'
	}

	pauseButton.addEventListener('click', () => { setRunning(timer === null) })
	byId<HTMLButtonElement>('life-random').addEventListener('click', () => {
		randomize(cells, 0.22)
		generation = 0
		lifeChanged()
		showStats(countAlive())
	})
	byId<HTMLButtonElement>('life-clear').addEventListener('click', () => {
		cells.fill(DEAD)
		generation = 0
		lifeChanged()
		showStats(0)
	})
	window.addEventListener('keydown', (event: KeyboardEvent) => {
		if (event.key !== ' ') return
		// Keep Space from scrolling the page or re-pressing a focused button.
		event.preventDefault()
		setRunning(timer === null)
	})

	showStats(countAlive())
	// `?frames=N` runs N generations and stops, for reproducible screenshots.
	const frames = new URLSearchParams(location.search).get('frames')
	if (frames !== null) {
		for (let index = 0; index < Number(frames); index++) step()
		setRunning(false)
		return
	}
	setRunning(true)
}

main()
