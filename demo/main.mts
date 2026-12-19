import './style.css'
import './nav.css'
import { ColorPalette, DotDisplay } from '../src/display/index.mjs'
import { Layer, LayerCompositor } from '../src/ui/LayerCompositor/index.mjs'
import { DrawLayer } from '../src/ui/layers/index.mjs'
import { WindowManager } from '../src/ui/WindowManager/index.mjs'
import type { ManagedWindow } from '../src/ui/WindowManager/index.mjs'
import { PumpStation } from './console/simulation.mjs'
import type { DeviceName, OperatorCommands, TrendSample } from './console/types.mjs'
import { createLabel, setText } from './console/widgets.mjs'
import { EVENT_LINES, TREND_LENGTH, createControlWindow, createEventsWindow, createTankWindow, createTrendWindow } from './console/windows.mjs'
import { console1x, console4x } from './themes.mjs'

/** Grid size of the console. */
const COLS = 300
const ROWS = 200
/** Simulation step, animation frame and trend sampling periods, in seconds. */
const SIM_STEP = 0.1
const ANIMATION_STEP = 0.15
const TREND_STEP = 0.5

/** Formats a time of day as HH:MM:SS. */
function formatTime(time: Date): string {
	const pad = (value: number): string => String(value).padStart(2, '0')
	return `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`
}

/** Returns the element with the given id as a DotDisplay, or throws. */
function displayById(id: string): DotDisplay {
	const element = document.getElementById(id)
	if (!(element instanceof DotDisplay)) throw new Error(`dot-display #${id} not found`)
	return element
}

/** Builds the operator console of a simulated pump station and starts it.
 *  Everything on the display — windows, buttons, the process picture, the chart, the cursor —
 *  is layers composited into one byte buffer; the small display shows the same buffer 1:1. */
function main(): void {
	DotDisplay.define()
	const display = displayById('dd')
	const mini = displayById('dd2')
	display.init(console4x, COLS, ROWS)
	mini.init(console1x, COLS, ROWS)

	const compositor = new LayerCompositor(COLS, ROWS, console4x)
	const station = new PumpStation()

	// Screen frame, header and status bar.
	const frame = compositor.createLayer({ LayerClass: DrawLayer })
	frame.drawRect(0, 0, COLS, ROWS, ColorPalette.ON)
	frame.drawLine(0, 11, COLS - 1, 11, ColorPalette.ON)
	frame.drawLine(0, ROWS - 12, COLS - 1, ROWS - 12, ColorPalette.ON)
	createLabel(compositor, 2, 2, COLS - 4, 'KROPKA WATERWORKS - PUMP STATION 7', 'center')
	const clock = createLabel(compositor, 4, ROWS - 9, 60, '')
	const modeText = createLabel(compositor, 100, ROWS - 9, 100, '', 'center')
	const alarmText = createLabel(compositor, COLS - 112, ROWS - 9, 108, '', 'center')

	// Event log: the newest EVENT_LINES lines are shown.
	const log: string[] = []
	/** Appends messages to the event log, stamped with the given time (now by default). */
	const report = (messages: string[], at: Date = new Date()): void => {
		if (messages.length === 0) return
		const stamp = formatTime(at)
		for (const message of messages) log.push(`${stamp} ${message}`)
		log.splice(0, Math.max(0, log.length - EVENT_LINES))
		events.update(log)
		control.update(station.state)
	}

	const commands: OperatorCommands = {
		toggle: (device: DeviceName): void => report(station.toggle(device)),
		toggleMode: (): void => report(station.setAuto(!station.state.auto)),
		adjustSetpoint: (delta: number): void => report(station.adjustSetpoint(delta)),
	}

	// Windows. The manager focuses a window on press and drags it, kept inside the screen.
	const windows = new WindowManager()
	const tank = createTankWindow(compositor, 6, 14)
	const events = createEventsWindow(compositor, 6, 128)
	const trend = createTrendWindow(compositor, 150, 96)
	// A press on a button must not drag the window underneath it.
	const control = createControlWindow(compositor, 150, 14, commands, () => windows.stopDrag())
	const order: ManagedWindow[] = [control.window, tank.window, trend.window, events.window]
	for (const window of order) windows.register(window)
	windows.subscribeCompositor(compositor)
	windows.setFocus(control.window)
	compositor.on('pointerup', () => { for (const button of control.buttons) button.release() })

	// Cursor: an arrow of INVERT dots on an overlay layer, so it shows on any background.
	// It stays empty until the pointer first moves over the display.
	display.style.cursor = 'none'
	const cursor = compositor.createLayer({ x: 0, y: 0, w: 6, h: 9, LayerClass: DrawLayer })
	cursor.overlay = true
	let cursorDrawn = false
	compositor.on('pointermove', event => {
		if (!cursorDrawn) {
			cursorDrawn = true
			for (let row = 0; row < 6; row++) {
				for (let col = 0; col <= row; col++) cursor.setPixel(col, row, Layer.INVERT)
			}
			for (const [x, y] of [[0, 6], [1, 6], [2, 6], [0, 7], [1, 7], [0, 8]]) cursor.setPixel(x, y, Layer.INVERT)
		}
		cursor.x = Math.min(COLS - cursor.w, event.displayX)
		cursor.y = Math.min(ROWS - cursor.h, event.displayY)
	})

	// Keyboard. Only the console's own keys are taken, and never together with Ctrl, Alt or Meta,
	// so reload, the address bar and every other browser shortcut keep working.
	const deviceKeys: Record<string, DeviceName> = { p: 'pump', v: 'valve', h: 'heater' }
	const moveKeys: Record<string, [number, number]> = {
		ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
	}
	window.addEventListener('keydown', (event: KeyboardEvent) => {
		if (event.ctrlKey || event.altKey || event.metaKey) return
		const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
		const focused = windows.focused
		if (key === 'Tab') {
			const current = focused ? order.indexOf(focused) : -1
			const step = event.shiftKey ? order.length - 1 : 1
			windows.setFocus(order[(current + step + order.length) % order.length])
		} else if (key in moveKeys) {
			if (!focused) return
			const [dx, dy] = moveKeys[key]
			focused.x = Math.max(0, Math.min(COLS - focused.w, focused.x + dx * 2))
			focused.y = Math.max(0, Math.min(ROWS - focused.h, focused.y + dy * 2))
		} else if (key in deviceKeys) {
			commands.toggle(deviceKeys[key])
		} else if (key === 'a') {
			commands.toggleMode()
		} else if (key === '+' || key === '=') {
			commands.adjustSetpoint(5)
		} else if (key === '-') {
			commands.adjustSetpoint(-5)
		} else {
			return
		}
		event.preventDefault()
	})

	// Both displays show the compositor's buffer; only the big one takes input.
	compositor.attach(display)
	mini.setData(compositor.getData())
	compositor.on('refresh', rect => mini.forceUpdate(rect))

	// Main loop: the simulation runs in fixed steps, the picture animates and the chart samples
	// at their own slower rates, all driven by the time that actually passed.
	const samples: TrendSample[] = []
	let last: number | null = null
	let simDebt = 0
	let animationDebt = ANIMATION_STEP
	let trendDebt = TREND_STEP
	let phase = 0

	/** Refreshes the status bar from the current state. */
	const showStatus = (): void => {
		const state = station.state
		setText(clock, formatTime(new Date()))
		setText(modeText, state.auto ? 'MODE: AUTO' : 'MODE: MANUAL')
		setText(alarmText, state.alarm === 'none' ? 'ALL NORMAL' : `ALARM: ${state.alarm.toUpperCase()} LEVEL`)
		// A raised alarm blinks by inverting its text every other animation frame pair.
		const blink = state.alarm !== 'none' && (phase >> 1) % 2 === 0
		if (alarmText.invert !== blink) alarmText.invert = blink
	}

	/** Advances the console by `elapsed` seconds: simulation steps, animation and trend sampling.
	 *  @param at  Time of day to stamp the resulting log lines with. */
	const advance = (elapsed: number, at: Date): void => {
		simDebt += elapsed
		while (simDebt >= SIM_STEP) {
			simDebt -= SIM_STEP
			report(station.step(SIM_STEP), at)
		}

		animationDebt += elapsed
		if (animationDebt >= ANIMATION_STEP) {
			animationDebt %= ANIMATION_STEP
			phase++
			tank.update(station.state, phase)
			showStatus()
		}

		trendDebt += elapsed
		if (trendDebt >= TREND_STEP) {
			trendDebt %= TREND_STEP
			const { level, temperature, setpoint } = station.state
			samples.push({ level, temperature, setpoint })
			if (samples.length > TREND_LENGTH) samples.shift()
			trend.update(samples)
		}
	}

	/** One animation frame of the browser. */
	const frameStep = (now: number): void => {
		// A background tab pauses frames; do not replay minutes of simulation on return.
		advance(last === null ? 0 : Math.min(1, (now - last) / 1000), new Date())
		last = now
		requestAnimationFrame(frameStep)
	}

	// `?warmup=N` runs N seconds of simulation before the first frame, so the page opens with
	// a filled chart and log (used for the README screenshot).
	const warmup = Number(new URLSearchParams(location.search).get('warmup') ?? 0)
	const start = Date.now()
	report(['CONSOLE READY'], new Date(start - warmup * 1000))
	for (let done = 0; done < warmup; done += SIM_STEP) {
		advance(SIM_STEP, new Date(start - (warmup - done) * 1000))
	}
	requestAnimationFrame(frameStep)
}

main()
