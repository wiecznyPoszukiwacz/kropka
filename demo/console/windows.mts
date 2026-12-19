import { ColorPalette } from '../../src/display/index.mjs'
import { Layer, LayerCompositor } from '../../src/ui/LayerCompositor/index.mjs'
import { DecoratedWindowLayer, DrawLayer, TextLayer } from '../../src/ui/layers/index.mjs'
import { HIGH_ALARM, LOW_ALARM } from './simulation.mjs'
import type { ConsoleWindow, OperatorCommands, StationState, TrendSample } from './types.mjs'
import { ButtonLayer, LINE_HEIGHT, createLabel, setText } from './widgets.mjs'

/** Palette indices used by the console beyond OFF and ON (see consoleBlue in themes.mts). */
const WATER = 2
const DEEP = 3
const HOT = 4

/** Creates a decorated window and a drawing layer covering its content area. */
function createWindow(compositor: LayerCompositor, title: string, x: number, y: number, w: number, h: number): { window: DecoratedWindowLayer; content: DrawLayer } {
	const window = compositor.createLayer({ x, y, w, h, LayerClass: DecoratedWindowLayer })
	window.title = title
	const content = window.createLayer({
		x: window.contentX, y: window.contentY, w: window.contentW, h: window.contentH, LayerClass: DrawLayer,
	})
	return { window, content }
}

// ── TANK ──────────────────────────────────────────────────────────────────────

/** Geometry of the tank drawing, in dots of the window's content layer. */
const TANK = { left: 46, top: 16, w: 42, h: 72 }
/** Height of the tank interior: a level of 100 % fills this many rows. */
const TANK_ROWS = TANK.h - 2
const PUMP = { x: 16, y: 34, r: 8 }
const OUTLET_Y = 80
const VALVE_X = 100

/** Path of the pipe from the pump to the spout above the tank, as corner points. */
const FEED_PIPE: [number, number][] = [[PUMP.x + PUMP.r + 1, PUMP.y], [34, PUMP.y], [34, 8], [58, 8], [58, TANK.top - 1]]

/** Draws a one-dot-wide pipe along corner points. While `flowing`, every fourth dot is left out
 *  and the gaps move with `phase`, which reads as liquid moving through the pipe. */
function drawPipe(layer: DrawLayer, corners: [number, number][], flowing: boolean, phase: number, color: number = ColorPalette.ON): void {
	let index = 0
	for (let corner = 0; corner < corners.length - 1; corner++) {
		let [x, y] = corners[corner]
		const [endX, endY] = corners[corner + 1]
		const stepX = Math.sign(endX - x)
		const stepY = Math.sign(endY - y)
		while (x !== endX || y !== endY) {
			if (!flowing || (index - phase) % 4 !== 0) layer.setPixel(x, y, color)
			x += stepX
			y += stepY
			index++
		}
	}
	const [lastX, lastY] = corners[corners.length - 1]
	layer.setPixel(lastX, lastY, color)
}

/** Row of the tank interior that corresponds to a level in percent. */
function levelRow(level: number): number {
	return TANK.top + TANK.h - 1 - Math.round(level / 100 * TANK_ROWS)
}

/** Draws the whole process picture for the given state and animation phase. */
function drawProcess(layer: DrawLayer, state: StationState, phase: number): void {
	layer.fill(Layer.CLEAR)
	const right = TANK.left + TANK.w - 1
	const bottom = TANK.top + TANK.h - 1

	// Water, with a surface line that ripples.
	const surface = levelRow(state.level)
	if (surface < bottom) {
		layer.fillRect(TANK.left + 1, surface, TANK.w - 2, bottom - surface, WATER)
		for (let x = TANK.left + 1; x < right; x++) {
			if (((x + phase) >> 1) & 1) layer.setPixel(x, surface, DEEP)
		}
	}

	// Heater coil near the bottom: dim when off, glowing and flickering when on.
	for (let x = TANK.left + 4; x <= right - 4; x++) {
		const wave = Math.abs(((x - TANK.left) % 6) - 3)
		const color = state.heater ? ((x + phase) % 3 === 0 ? ColorPalette.ON : HOT) : DEEP
		layer.setPixel(x, bottom - 2 - wave, color)
	}

	// Tank: open at the top, with alarm marks on the left and the setpoint pointer on the right.
	layer.drawLine(TANK.left, TANK.top, TANK.left, bottom, ColorPalette.ON)
	layer.drawLine(right, TANK.top, right, bottom, ColorPalette.ON)
	layer.drawLine(TANK.left, bottom, right, bottom, ColorPalette.ON)
	for (const mark of [HIGH_ALARM, LOW_ALARM]) {
		layer.drawLine(TANK.left - 3, levelRow(mark), TANK.left - 1, levelRow(mark), ColorPalette.ON)
	}
	const pointer = levelRow(state.setpoint)
	layer.setPixel(right + 2, pointer, ColorPalette.ON)
	layer.drawLine(right + 3, pointer - 1, right + 3, pointer + 1, ColorPalette.ON)
	layer.drawLine(right + 4, pointer - 2, right + 4, pointer + 2, ColorPalette.ON)

	// Pump: a circle whose impeller turns while it runs, fed from the left edge.
	layer.drawCircle(PUMP.x, PUMP.y, PUMP.r, ColorPalette.ON)
	const blades: [number, number][] = [[0, 5], [4, 4], [5, 0], [4, -4]]
	const [bladeX, bladeY] = blades[state.pump ? phase % 4 : 0]
	layer.drawLine(PUMP.x - bladeX, PUMP.y - bladeY, PUMP.x + bladeX, PUMP.y + bladeY, ColorPalette.ON)
	drawPipe(layer, [[0, PUMP.y], [PUMP.x - PUMP.r - 1, PUMP.y]], state.pump, phase)
	drawPipe(layer, FEED_PIPE, state.pump, phase)
	if (state.pump && surface > TANK.top + 1) {
		drawPipe(layer, [[58, TANK.top], [58, surface - 1]], true, phase, WATER)
	}

	// Outlet with the valve: a bow-tie, solid when shut and hollow when open.
	const draining = state.valve && state.level > 0
	drawPipe(layer, [[right + 1, OUTLET_Y], [VALVE_X - 1, OUTLET_Y]], draining, phase)
	drawPipe(layer, [[VALVE_X + 11, OUTLET_Y], [layer.w - 1, OUTLET_Y]], draining, phase)
	for (let dx = 0; dx <= 5; dx++) {
		const half = 5 - dx
		for (const x of [VALVE_X + dx, VALVE_X + 10 - dx]) {
			if (state.valve) {
				layer.setPixel(x, OUTLET_Y - half, ColorPalette.ON)
				layer.setPixel(x, OUTLET_Y + half, ColorPalette.ON)
			} else {
				layer.drawLine(x, OUTLET_Y - half, x, OUTLET_Y + half, ColorPalette.ON)
			}
		}
	}
	if (state.valve) {
		layer.drawLine(VALVE_X, OUTLET_Y - 5, VALVE_X, OUTLET_Y + 5, ColorPalette.ON)
		layer.drawLine(VALVE_X + 10, OUTLET_Y - 5, VALVE_X + 10, OUTLET_Y + 5, ColorPalette.ON)
	}
}

/** Builds the TANK window: the animated process picture with its readouts.
 *  update(state, phase) redraws the picture; call it whenever the state or the phase changes. */
export function createTankWindow(compositor: LayerCompositor, x: number, y: number): ConsoleWindow<[StationState, number]> {
	const { window, content } = createWindow(compositor, 'TANK T-1', x, y, 136, 112)
	createLabel(content, 1, 46, 31, 'PUMP', 'center')
	const pumpState = createLabel(content, 1, 55, 31, '', 'center')
	createLabel(content, 94, 14, 40, 'LEVEL', 'center')
	const level = createLabel(content, 94, 23, 40, '', 'center')
	createLabel(content, 94, 38, 40, 'TEMP', 'center')
	const temperature = createLabel(content, 94, 47, 40, '', 'center')
	const valveState = createLabel(content, 90, 90, 32, '', 'center')

	return {
		window,
		update(state: StationState, phase: number): void {
			drawProcess(content, state, phase)
			content.refresh(0, 0, content.w, content.h)
			setText(pumpState, state.pump ? 'ON' : 'OFF')
			setText(level, `${Math.round(state.level)}%`)
			setText(temperature, `${Math.round(state.temperature)}C`)
			setText(valveState, state.valve ? 'OPEN' : 'SHUT')
		},
	}
}

// ── CONTROL ───────────────────────────────────────────────────────────────────

/** Builds the CONTROL window: one button per device, the mode switch and the setpoint buttons.
 *  update(state) makes the buttons show the current state.
 *  @param commands  What the buttons do.
 *  @param onPress   Called when any button is pressed; the console uses it to keep a press
 *                   from also starting a window drag.
 *  @returns The window, its update function and the buttons (to release them on pointer-up). */
export function createControlWindow(compositor: LayerCompositor, x: number, y: number, commands: OperatorCommands, onPress: () => void): ConsoleWindow<[StationState]> & { buttons: ButtonLayer[] } {
	const { window, content } = createWindow(compositor, 'CONTROL', x, y, 142, 80)
	const buttons: ButtonLayer[] = []

	/** Adds a button to the content area and wires its action. */
	const addButton = (bx: number, by: number, bw: number, action: () => void): ButtonLayer => {
		const button = content.createLayer({ x: bx, y: by, w: bw, h: 13, LayerClass: ButtonLayer })
		button.onActivate(action)
		button.onPress(onPress)
		buttons.push(button)
		return button
	}

	const pump   = addButton(2, 3, 67, () => commands.toggle('pump'))
	const valve  = addButton(71, 3, 67, () => commands.toggle('valve'))
	const heater = addButton(2, 19, 67, () => commands.toggle('heater'))
	const mode   = addButton(71, 19, 67, () => commands.toggleMode())
	addButton(2, 38, 21, () => commands.adjustSetpoint(-5)).show('-')
	addButton(117, 38, 21, () => commands.adjustSetpoint(5)).show('+')
	const setpoint = createLabel(content, 25, 41, 90, '', 'center')
	createLabel(content, 0, 58, content.w, 'KEYS  P V H A  - +', 'center')

	return {
		window,
		buttons,
		update(state: StationState): void {
			pump.show(state.pump ? 'PUMP ON' : 'PUMP OFF', state.pump)
			valve.show(state.valve ? 'VALVE OPEN' : 'VALVE SHUT', state.valve)
			heater.show(state.heater ? 'HEATER ON' : 'HEATER OFF', state.heater)
			mode.show(state.auto ? 'AUTO' : 'MANUAL', state.auto)
			setText(setpoint, `SETPOINT ${state.setpoint}%`)
		},
	}
}

// ── TREND ─────────────────────────────────────────────────────────────────────

/** Size of the plot inside the TREND window; one column per sample. */
const PLOT = { x: 20, y: 3, w: 118, h: 65 }
/** Number of samples the chart shows. */
export const TREND_LENGTH = PLOT.w - 1

/** Row of the plot for a value on the 0–100 scale. */
function plotRow(value: number): number {
	return PLOT.h - 1 - Math.round(Math.max(0, Math.min(100, value)) / 100 * (PLOT.h - 1))
}

/** Builds the TREND window: level (solid), temperature (dotted) and setpoint (dashed) over time.
 *  update(samples) redraws the chart; the newest sample is drawn at the right edge. */
export function createTrendWindow(compositor: LayerCompositor, x: number, y: number): ConsoleWindow<[TrendSample[]]> {
	const { window, content } = createWindow(compositor, 'TREND', x, y, 142, 90)
	content.fill(Layer.CLEAR)
	for (const [value, text] of [[100, '100'], [50, '50'], [0, '0']] as [number, string][]) {
		createLabel(content, 0, PLOT.y + plotRow(value) - 3, 17, text, 'right')
	}
	const plot = content.createLayer({ ...PLOT, LayerClass: DrawLayer })

	// Legend: a sample of each line style followed by its name.
	const legendY = PLOT.y + PLOT.h + 4
	content.drawLine(20, legendY + 3, 28, legendY + 3, ColorPalette.ON)
	createLabel(content, 31, legendY, 30, 'LEVEL')
	for (let lx = 66; lx <= 74; lx += 2) content.setPixel(lx, legendY + 3, DEEP)
	createLabel(content, 77, legendY, 24, 'TEMP')
	for (let lx = 106; lx <= 114; lx++) if (lx % 4 < 2) content.setPixel(lx, legendY + 3, WATER)
	createLabel(content, 117, legendY, 18, 'SET')

	return {
		window,
		update(samples: TrendSample[]): void {
			plot.fill(Layer.CLEAR)
			plot.drawLine(0, 0, 0, PLOT.h - 1, ColorPalette.ON)
			plot.drawLine(0, PLOT.h - 1, PLOT.w - 1, PLOT.h - 1, ColorPalette.ON)
			const first = PLOT.w - samples.length
			for (let index = 0; index < samples.length; index++) {
				const column = first + index
				const sample = samples[index]
				if (column % 4 < 2) plot.setPixel(column, plotRow(sample.setpoint), WATER)
				if (column % 2 === 0) plot.setPixel(column, plotRow(sample.temperature), DEEP)
				const previous = index > 0 ? samples[index - 1].level : sample.level
				plot.drawLine(Math.max(1, column - 1), plotRow(previous), column, plotRow(sample.level), ColorPalette.ON)
			}
			plot.refresh(0, 0, PLOT.w, PLOT.h)
		},
	}
}

// ── EVENTS ────────────────────────────────────────────────────────────────────

/** Number of log lines the EVENTS window shows. */
export const EVENT_LINES = 6

/** Builds the EVENTS window: the last few log lines, newest at the bottom.
 *  update(lines) shows the given lines (at most EVENT_LINES, oldest first). */
export function createEventsWindow(compositor: LayerCompositor, x: number, y: number): ConsoleWindow<[string[]]> {
	const { window, content } = createWindow(compositor, 'EVENTS', x, y, 136, 58)
	content.fill(Layer.CLEAR)
	const rows: TextLayer[] = []
	for (let row = 0; row < EVENT_LINES; row++) {
		rows.push(createLabel(content, 2, 1 + row * (LINE_HEIGHT + 1), content.w - 3, ''))
	}

	return {
		window,
		update(lines: string[]): void {
			const offset = EVENT_LINES - lines.length
			for (let row = 0; row < EVENT_LINES; row++) {
				setText(rows[row], row >= offset ? lines[row - offset] : '')
			}
		},
	}
}
