import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ColorPalette } from '../src/display/ColorPalette.mjs'
import { DotDisplay } from '../src/display/DotDisplay.mjs'
import { Theme } from '../src/display/Theme.mjs'
import { DOT_EVENT } from '../src/display/types.mjs'
import type { DisplayPointerEventDetail } from '../src/display/types.mjs'
import { createDisplay, firePixelRatioChange, mediaListenerCount, setPixelRatio, stubMatchMedia } from './helpers.mjs'

const COLS = 8
const ROWS = 4
const DOT = 4
const BACKGROUND = '#000000'
const OFF = '#111111'
const ON = '#ffffff'

/** Theme without soft gap: every dot is exactly one fillRect. */
function plainTheme(): Theme {
	return new Theme({ palette: new ColorPalette(BACKGROUND, [OFF, ON]), dotSize: DOT })
}

beforeEach(() => {
	setPixelRatio(1)
	stubMatchMedia()
})

afterEach(() => {
	document.body.replaceChildren()
	setPixelRatio(1)
})

describe('DotDisplay painting', () => {
	it('paints the background once and every dot on the first render', () => {
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		display.setData(new Uint8Array(COLS * ROWS))
		flushFrames()

		const background = context.calls.filter(call => call.style === BACKGROUND)
		const dots = context.calls.filter(call => call.style === OFF)
		expect(background).toEqual([{ style: BACKGROUND, x: 0, y: 0, w: COLS * DOT, h: ROWS * DOT }])
		expect(dots).toHaveLength(COLS * ROWS)
	})

	it('paints nothing when nothing changed', () => {
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		display.forceUpdate()
		flushFrames()
		expect(context.calls).toHaveLength(0)
	})

	it('repaints only the dots whose value changed', () => {
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		const buffer = new Uint8Array(COLS * ROWS)
		display.setData(buffer)
		flushFrames()
		context.calls.length = 0

		buffer[1 * COLS + 2] = 1
		buffer[1 * COLS + 3] = 1
		buffer[3 * COLS + 7] = 1
		display.forceUpdate()
		flushFrames()

		// Two adjacent dots share one background run; the third dot has its own.
		expect(context.calls.filter(call => call.style === BACKGROUND)).toEqual([
			{ style: BACKGROUND, x: 2 * DOT, y: 1 * DOT, w: 2 * DOT, h: DOT },
			{ style: BACKGROUND, x: 7 * DOT, y: 3 * DOT, w: DOT, h: DOT },
		])
		expect(context.calls.filter(call => call.style === ON)).toEqual([
			{ style: ON, x: 2 * DOT, y: 1 * DOT, w: DOT, h: DOT },
			{ style: ON, x: 3 * DOT, y: 1 * DOT, w: DOT, h: DOT },
			{ style: ON, x: 7 * DOT, y: 3 * DOT, w: DOT, h: DOT },
		])
		expect(context.calls).toHaveLength(5)
	})

	it('checks only the given rect and picks up the rest on a later full update', () => {
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		const buffer = new Uint8Array(COLS * ROWS)
		display.setData(buffer)
		flushFrames()
		context.calls.length = 0

		buffer[0] = 1
		buffer[2 * COLS + 5] = 1
		display.forceUpdate({ x: 4, y: 1, w: 3, h: 2 })
		flushFrames()
		expect(context.calls.filter(call => call.style === ON)).toEqual([
			{ style: ON, x: 5 * DOT, y: 2 * DOT, w: DOT, h: DOT },
		])

		context.calls.length = 0
		display.forceUpdate()
		flushFrames()
		expect(context.calls.filter(call => call.style === ON)).toEqual([
			{ style: ON, x: 0, y: 0, w: DOT, h: DOT },
		])
	})

	it('merges several updates in one frame into a single render', () => {
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		const buffer = new Uint8Array(COLS * ROWS)
		display.setData(buffer)
		flushFrames()
		context.calls.length = 0

		buffer[0] = 1
		buffer[COLS * ROWS - 1] = 1
		display.forceUpdate({ x: 0, y: 0, w: 1, h: 1 })
		display.forceUpdate({ x: COLS - 1, y: ROWS - 1, w: 1, h: 1 })
		flushFrames()
		expect(context.calls.filter(call => call.style === ON)).toHaveLength(2)
	})

	it('paints everything again after setData, even with a rect requested', () => {
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		const buffer = new Uint8Array(COLS * ROWS).fill(1)
		display.setData(buffer)
		display.forceUpdate({ x: 0, y: 0, w: 1, h: 1 })
		flushFrames()
		expect(context.calls.filter(call => call.style === ON)).toHaveLength(COLS * ROWS)
	})

	it('draws each dot in two passes when the palette has a soft gap', () => {
		const palette = new ColorPalette(BACKGROUND, [OFF, ON], 0.5)
		const theme = new Theme({ palette, dotSize: DOT })
		const { display, context, flushFrames } = createDisplay(theme, COLS, ROWS)
		const buffer = new Uint8Array(COLS * ROWS)
		display.setData(buffer)
		flushFrames()
		context.calls.length = 0

		buffer[COLS + 1] = 1
		display.forceUpdate()
		flushFrames()
		expect(context.calls).toEqual([
			{ style: BACKGROUND, x: DOT, y: DOT, w: DOT, h: DOT },
			{ style: palette.getBorderColor(1), x: DOT, y: DOT, w: DOT, h: DOT },
			{ style: ON, x: DOT + 1, y: DOT + 1, w: DOT - 2, h: DOT - 2 },
		])
	})

	it('rejects a buffer of the wrong size', () => {
		const { display } = createDisplay(plainTheme(), COLS, ROWS)
		expect(() => display.setData(new Uint8Array(3))).toThrow(/Buffer size mismatch/)
	})
})

describe('DotDisplay pointer events', () => {
	it('re-dispatches mouse events with grid coordinates', () => {
		const { display } = createDisplay(plainTheme(), COLS, ROWS)
		const canvas = display.shadowRoot?.querySelector('canvas') as HTMLCanvasElement
		canvas.getBoundingClientRect = (): DOMRect => new DOMRect(10, 20, COLS * DOT, ROWS * DOT)

		const listener = vi.fn()
		display.addEventListener(DOT_EVENT.POINTER_DOWN, listener)
		canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: 10 + 3 * DOT + 1, clientY: 20 + 2 * DOT + 1 }))

		const detail = (listener.mock.calls[0][0] as CustomEvent<DisplayPointerEventDetail>).detail
		expect(detail.x).toBe(3)
		expect(detail.y).toBe(2)
		expect(detail.outside).toBe(false)
	})

	it('emits pointermove only when the pointer enters another dot', () => {
		const { display } = createDisplay(plainTheme(), COLS, ROWS)
		const canvas = display.shadowRoot?.querySelector('canvas') as HTMLCanvasElement
		canvas.getBoundingClientRect = (): DOMRect => new DOMRect(0, 0, COLS * DOT, ROWS * DOT)

		const listener = vi.fn()
		display.addEventListener(DOT_EVENT.POINTER_MOVE, listener)
		canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: 1, clientY: 1 }))
		canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: 2, clientY: 2 }))
		canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: DOT + 1, clientY: 1 }))
		expect(listener).toHaveBeenCalledTimes(2)
	})
})

describe('DotDisplay.define', () => {
	it('registers the element under the default tag and can be called again', () => {
		DotDisplay.define()
		DotDisplay.define()
		expect(customElements.get('dot-display')).toBe(DotDisplay)
		expect(document.createElement('dot-display')).toBeInstanceOf(DotDisplay)
	})

	it('leaves an already registered tag alone', () => {
		class Other extends HTMLElement {}
		customElements.define('taken-tag', Other)
		expect(() => DotDisplay.define('taken-tag')).not.toThrow()
		expect(customElements.get('taken-tag')).toBe(Other)
	})
})

describe('DotDisplay on a scaled screen', () => {
	/** Returns the canvas inside a display. */
	function canvasOf(display: DotDisplay): HTMLCanvasElement {
		return display.shadowRoot?.querySelector('canvas') as HTMLCanvasElement
	}

	it('keeps canvas and CSS size equal at ratio 1', () => {
		const { display } = createDisplay(plainTheme(), COLS, ROWS)
		const canvas = canvasOf(display)
		expect([canvas.width, canvas.height]).toEqual([COLS * DOT, ROWS * DOT])
		expect([canvas.style.width, canvas.style.height]).toEqual([`${COLS * DOT}px`, `${ROWS * DOT}px`])
	})

	it('doubles the canvas resolution at ratio 2 and keeps the CSS size', () => {
		setPixelRatio(2)
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		const canvas = canvasOf(display)
		expect([canvas.width, canvas.height]).toEqual([COLS * DOT * 2, ROWS * DOT * 2])
		expect([canvas.style.width, canvas.style.height]).toEqual([`${COLS * DOT}px`, `${ROWS * DOT}px`])

		const buffer = new Uint8Array(COLS * ROWS)
		display.setData(buffer)
		flushFrames()
		context.calls.length = 0
		buffer[COLS + 3] = 1
		display.forceUpdate()
		flushFrames()
		expect(context.calls.filter(call => call.style === ON)).toEqual([
			{ style: ON, x: 3 * DOT * 2, y: DOT * 2, w: DOT * 2, h: DOT * 2 },
		])
	})

	it('scales the soft-gap border with the ratio', () => {
		setPixelRatio(2)
		const theme = new Theme({ palette: new ColorPalette(BACKGROUND, [OFF, ON], 0.5), dotSize: DOT })
		const { display, context, flushFrames } = createDisplay(theme, COLS, ROWS)
		const buffer = new Uint8Array(COLS * ROWS)
		display.setData(buffer)
		flushFrames()
		context.calls.length = 0
		buffer[0] = 1
		display.forceUpdate()
		flushFrames()
		expect(context.calls.at(-1)).toEqual({ style: ON, x: 2, y: 2, w: DOT * 2 - 4, h: DOT * 2 - 4 })
	})

	it('rounds dot and gap to whole device pixels at a fractional ratio', () => {
		setPixelRatio(1.5)
		// dotSize 3 → 4.5 → 5 device pixels; gap 1 → 1.5 → 2; pitch 7.
		const theme = new Theme({ palette: new ColorPalette(BACKGROUND, [OFF, ON]), dotSize: 3, gap: 1 })
		const { display, context, flushFrames } = createDisplay(theme, COLS, ROWS)
		const canvas = canvasOf(display)
		expect(canvas.width).toBe(COLS * 7)
		expect(parseFloat(canvas.style.width)).toBeCloseTo(COLS * 7 / 1.5)

		const buffer = new Uint8Array(COLS * ROWS)
		display.setData(buffer)
		flushFrames()
		context.calls.length = 0
		buffer[2 * COLS + 5] = 1
		display.forceUpdate()
		flushFrames()
		expect(context.calls.filter(call => call.style === ON)).toEqual([{ style: ON, x: 35, y: 14, w: 5, h: 5 }])
		for (const call of context.calls) {
			expect([call.x, call.y, call.w, call.h].every(Number.isInteger)).toBe(true)
		}
	})

	it('never shrinks a dot, a gap or a soft-gap border to zero', () => {
		setPixelRatio(0.25)
		const theme = new Theme({ palette: new ColorPalette(BACKGROUND, [OFF, ON], 0.5), dotSize: 1, gap: 1 })
		const { display } = createDisplay(theme, COLS, ROWS)
		expect(canvasOf(display).width).toBe(COLS * 2)
	})

	it('reports grid coordinates independently of the ratio', () => {
		for (const ratio of [1, 1.5, 2]) {
			setPixelRatio(ratio)
			const { display } = createDisplay(plainTheme(), COLS, ROWS)
			const canvas = canvasOf(display)
			const width = parseFloat(canvas.style.width)
			const height = parseFloat(canvas.style.height)
			canvas.getBoundingClientRect = (): DOMRect => new DOMRect(10, 20, width, height)

			const listener = vi.fn()
			display.addEventListener(DOT_EVENT.CLICK, listener)
			canvas.dispatchEvent(new MouseEvent('click', {
				clientX: 10 + (5 + 0.5) * width / COLS,
				clientY: 20 + (3 + 0.5) * height / ROWS,
			}))
			const detail = (listener.mock.calls[0][0] as CustomEvent<DisplayPointerEventDetail>).detail
			expect([ratio, detail.x, detail.y]).toEqual([ratio, 5, 3])
		}
	})

	it('resizes the canvas and repaints everything when the ratio changes', () => {
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		const buffer = new Uint8Array(COLS * ROWS).fill(1)
		display.setData(buffer)
		flushFrames()
		context.calls.length = 0

		firePixelRatioChange(2)
		flushFrames()
		const canvas = canvasOf(display)
		expect(canvas.width).toBe(COLS * DOT * 2)
		expect(canvas.style.width).toBe(`${COLS * DOT}px`)
		expect(context.calls[0]).toEqual({ style: BACKGROUND, x: 0, y: 0, w: COLS * DOT * 2, h: ROWS * DOT * 2 })
		expect(context.calls.filter(call => call.style === ON && call.w === DOT * 2)).toHaveLength(COLS * ROWS)

		// The watcher is re-armed, so a second change is handled too.
		firePixelRatioChange(1)
		flushFrames()
		expect(canvas.width).toBe(COLS * DOT)
	})

	it('picks up a new ratio on the next repaint even without a change event', () => {
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		const buffer = new Uint8Array(COLS * ROWS)
		display.setData(buffer)
		flushFrames()
		context.calls.length = 0

		setPixelRatio(2)
		buffer[0] = 1
		display.forceUpdate({ x: 0, y: 0, w: 1, h: 1 })
		flushFrames()
		expect(canvasOf(display).width).toBe(COLS * DOT * 2)
		expect(context.calls[0]).toEqual({ style: BACKGROUND, x: 0, y: 0, w: COLS * DOT * 2, h: ROWS * DOT * 2 })
		expect(context.calls.filter(call => call.w === DOT * 2)).toHaveLength(COLS * ROWS)
	})

	it('watches the ratio only while connected to the document', () => {
		const { display, context, flushFrames } = createDisplay(plainTheme(), COLS, ROWS)
		expect(mediaListenerCount()).toBe(1)
		display.remove()
		expect(mediaListenerCount()).toBe(0)

		firePixelRatioChange(2)
		flushFrames()
		expect(canvasOf(display).width).toBe(COLS * DOT)
		expect(context.calls).toHaveLength(0)

		// Reconnecting catches up with the change that was missed.
		document.body.appendChild(display)
		flushFrames()
		expect(mediaListenerCount()).toBe(1)
		expect(canvasOf(display).width).toBe(COLS * DOT * 2)
		expect(context.calls.length).toBeGreaterThan(COLS * ROWS)
	})
})

describe('DotDisplay debug overlay', () => {
	/** Turns the protected debug flag on or off, as the fourth argument of init() does. */
	function setDebug(display: DotDisplay, value: boolean): void {
		(display as unknown as { debug: boolean }).debug = value
	}

	/** Paints one changed dot with debug on, which draws the fps label and the rect outline. */
	function paintWithDebug(): ReturnType<typeof createDisplay> & { buffer: Uint8Array } {
		const harness = createDisplay(plainTheme(), COLS, ROWS)
		const buffer = new Uint8Array(COLS * ROWS)
		harness.display.setData(buffer)
		harness.flushFrames()
		setDebug(harness.display, true)
		buffer[0] = 1
		harness.display.forceUpdate({ x: 0, y: 0, w: 1, h: 1 })
		harness.flushFrames()
		harness.context.calls.length = 0
		return { ...harness, buffer }
	}

	/** Number of dot-sized fillRect calls in the log, in any dot color. */
	function dotsPainted(calls: { style: string; w: number }[]): number {
		return calls.filter(call => call.style !== BACKGROUND && call.w === DOT).length
	}

	it('keeps painting only changed dots while debug stays on', () => {
		const { display, context, flushFrames, buffer } = paintWithDebug()
		buffer[1] = 1
		display.forceUpdate({ x: 1, y: 0, w: 1, h: 1 })
		flushFrames()
		expect(dotsPainted(context.calls)).toBe(1)
	})

	it('repaints everything on the first render after debug is turned off, removing the fps label', () => {
		const { display, context, flushFrames, buffer } = paintWithDebug()
		setDebug(display, false)
		buffer[1] = 1
		display.forceUpdate({ x: 1, y: 0, w: 1, h: 1 })
		flushFrames()
		expect(context.calls[0]).toEqual({ style: BACKGROUND, x: 0, y: 0, w: COLS * DOT, h: ROWS * DOT })
		expect(dotsPainted(context.calls)).toBe(COLS * ROWS)

		// Only once: the next update is partial again.
		context.calls.length = 0
		buffer[2] = 1
		display.forceUpdate({ x: 2, y: 0, w: 1, h: 1 })
		flushFrames()
		expect(dotsPainted(context.calls)).toBe(1)
	})

	it('removes the label without a further update, when the outline is cleaned up', () => {
		vi.useFakeTimers()
		try {
			const { display, context } = paintWithDebug()
			setDebug(display, false)
			vi.advanceTimersByTime(800)
			expect(dotsPainted(context.calls)).toBe(COLS * ROWS)
		} finally {
			vi.useRealTimers()
		}
	})
})
