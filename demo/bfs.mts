import './explain.css'
import './bfs.css'
import initWasm, { BfsEngine } from '../wasm/bfs/pkg/kropka_bfs.js'
import { DotDisplay, Theme, ColorPalette, DOT_EVENT } from '../src/display/index.mjs'
import type { DisplayPointerEventDetail } from '../src/display/index.mjs'

customElements.define('dot-display', DotDisplay)

/** Grid size; the engine allocates exactly this many bytes. */
const COLS = 160
const ROWS = 120

/** Cell value the engine uses for walls (see `wasm/bfs/src/lib.rs`). */
const WALL = 1

/** Milliseconds to wait after a wave finishes before starting the next one on its own. */
const RESTART_DELAY_MS = 2500

/** Palette indexed by the engine's cell values: empty, wall, two flood bands, wave front. */
const palette = new ColorPalette(
	'#060a12',
	['#0d1422', '#c9d6ea', '#17607a', '#1f86a3', '#f4feff'],
	0.35,
)

/** Legend entries: cell value and its meaning. */
const LEGEND: [number, string][] = [
	[1, 'wall'],
	[4, 'wave front (cells in the queue)'],
	[2, 'flooded, even distance band'],
	[3, 'flooded, odd distance band'],
]

/** Returns the element with the given id, or throws when the markup is out of sync with this script. */
function byId<T extends HTMLElement>(id: string): T {
	const element = document.getElementById(id)
	if (!element) throw new Error(`bfs: element #${id} not found`)
	return element as T
}

/** Loads the WebAssembly module, binds the display to its memory and runs the wave loop. */
async function main(): Promise<void> {
	const display = byId<DotDisplay>('bfs-display')
	display.init(new Theme({ palette, dotSize: 5, gap: 0, softGapEdges: 'right-bottom' }), COLS, ROWS)

	const wasm = await initWasm()
	const engine = new BfsEngine(COLS, ROWS)

	let cells = new Uint8Array(0)
	let boundBuffer: ArrayBufferLike | null = null
	/** Points the display at the engine's cells inside WebAssembly memory, without copying.
	 *  When the module's memory grows, `memory.buffer` is replaced and every existing view
	 *  is detached, so the view is rebuilt whenever the buffer object changes. */
	const bind = (): void => {
		const buffer = wasm.memory.buffer
		if (buffer === boundBuffer) return
		boundBuffer = buffer
		cells = new Uint8Array(buffer, engine.data_ptr(), COLS * ROWS)
		display.setData(cells)
	}

	const stats = byId('bfs-stats')
	const speedInput = byId<HTMLInputElement>('bfs-speed')
	const speedValue = byId('bfs-speed-value')
	/** Number of cells the engine floods per animation frame. */
	const speed = (): number => Number(speedInput.value)
	/** Shows the flood progress reported by the engine. */
	const showStats = (): void => {
		stats.textContent = `flooded ${engine.flooded()} of ${engine.free_cells()} cells`
	}
	/** Shows the current speed next to the slider. */
	const showSpeed = (): void => { speedValue.textContent = speedInput.value }
	speedInput.addEventListener('input', showSpeed)
	showSpeed()

	const legend = byId('bfs-legend')
	for (const [value, label] of LEGEND) {
		const item = document.createElement('span')
		const swatch = document.createElement('i')
		swatch.style.background = palette.getColor(value)
		item.append(swatch, `${value} — ${label}`)
		legend.appendChild(item)
	}

	let running = false
	let restartTimer: number | null = null

	/** Starts a wave at a random cell that is not a wall. */
	const startAtRandom = (): void => {
		for (;;) {
			const x = Math.floor(Math.random() * COLS)
			const y = Math.floor(Math.random() * ROWS)
			if (cells[y * COLS + x] !== WALL) {
				startAt(x, y)
				return
			}
		}
	}

	/** One animation frame: the engine floods a batch of cells, the display repaints. */
	const frame = (): void => {
		running = engine.step(speed())
		bind()
		display.forceUpdate()
		showStats()
		if (running) {
			requestAnimationFrame(frame)
		} else {
			restartTimer = window.setTimeout(startAtRandom, RESTART_DELAY_MS)
		}
	}

	/** Clears the grid and starts a new wave at (x, y); does nothing on a wall. */
	const startAt = (x: number, y: number): void => {
		if (cells[y * COLS + x] === WALL) return
		if (restartTimer !== null) {
			window.clearTimeout(restartTimer)
			restartTimer = null
		}
		engine.start(x, y)
		bind()
		display.forceUpdate()
		showStats()
		if (!running) {
			running = true
			requestAnimationFrame(frame)
		}
	}

	display.addEventListener(DOT_EVENT.CLICK, (event: Event) => {
		const detail = (event as CustomEvent<DisplayPointerEventDetail>).detail
		startAt(detail.x, detail.y)
	})

	bind()

	// `?frames=N` floods N frames' worth of cells at once and stops, for reproducible screenshots.
	const frames = new URLSearchParams(location.search).get('frames')
	if (frames !== null) {
		engine.start(COLS >> 1, (ROWS >> 1) + 8)
		engine.step(Number(frames) * speed())
		bind()
		display.forceUpdate()
		showStats()
		return
	}

	startAt(COLS >> 1, (ROWS >> 1) + 8)
}

void main()
