import { DotDisplay } from '../src/display/DotDisplay.mjs'
import type { Theme } from '../src/display/Theme.mjs'
import type { DisplayPointerEventDetail, DotEventName } from '../src/display/types.mjs'
import type { DisplayHarness, StubContext } from './types.mjs'

/** Builds a pointer event detail at the given grid position with no buttons or modifiers. */
export function pointerDetail(x: number, y: number): DisplayPointerEventDetail {
	return { x, y, outside: false, buttons: 0, button: 0, altKey: false, ctrlKey: false, shiftKey: false, metaKey: false }
}

/** Dispatches a DotDisplay-style pointer event on the given target. */
export function firePointer(target: EventTarget, name: DotEventName, x: number, y: number): void {
	target.dispatchEvent(new CustomEvent<DisplayPointerEventDetail>(name, { detail: pointerDetail(x, y) }))
}

/** Returns the value at grid position (x, y) of a flat buffer that is `cols` wide. */
export function at(buffer: Uint8Array, cols: number, x: number, y: number): number {
	return buffer[y * cols + x]
}

/** Creates a canvas context stand-in that records every fillRect call with its fillStyle. */
export function createStubContext(): StubContext {
	const context: StubContext = {
		fillStyle: '',
		font: '',
		textAlign: '',
		textBaseline: '',
		strokeStyle: '',
		lineWidth: 1,
		save(): void {},
		restore(): void {},
		fillText(): void {},
		strokeRect(): void {},
		calls: [],
		fillRect(x: number, y: number, w: number, h: number): void {
			context.calls.push({ style: context.fillStyle, x, y, w, h })
		},
	}
	return context
}

/** Listeners currently registered through the stubbed window.matchMedia. */
const mediaListeners: Set<() => void> = new Set()

/** Sets window.devicePixelRatio for the displays created afterwards. */
export function setPixelRatio(ratio: number): void {
	Object.defineProperty(window, 'devicePixelRatio', { value: ratio, configurable: true, writable: true })
}

/** Replaces window.matchMedia with a stub whose change listeners firePixelRatioChange() can call. */
export function stubMatchMedia(): void {
	mediaListeners.clear()
	window.matchMedia = ((): MediaQueryList => ({
		addEventListener: (_type: string, listener: () => void): void => { mediaListeners.add(listener) },
		removeEventListener: (_type: string, listener: () => void): void => { mediaListeners.delete(listener) },
	}) as unknown as MediaQueryList) as typeof window.matchMedia
}

/** Changes window.devicePixelRatio and notifies the listeners watching for it, as a browser zoom would. */
export function firePixelRatioChange(ratio: number): void {
	setPixelRatio(ratio)
	// Copied first: a listener re-arms itself by registering a new one, which must not run in this round.
	for (const listener of Array.from(mediaListeners)) listener()
}

/** Number of media-query listeners currently registered. */
export function mediaListenerCount(): number {
	return mediaListeners.size
}

/** Creates an initialised DotDisplay whose canvas context is a recording stub and whose
 *  animation frames run only when flushFrames() is called. The initial full paint is
 *  already flushed and cleared from the call log.
 *  Replaces HTMLCanvasElement.prototype.getContext and requestAnimationFrame for the test file. */
export function createDisplay(theme: Theme, cols: number, rows: number): DisplayHarness<DotDisplay> {
	const context = createStubContext()
	const frames: FrameRequestCallback[] = []

	HTMLCanvasElement.prototype.getContext = ((): StubContext => context) as unknown as HTMLCanvasElement['getContext']
	globalThis.requestAnimationFrame = (callback: FrameRequestCallback): number => frames.push(callback)

	DotDisplay.define()
	const display = document.createElement('dot-display') as DotDisplay
	document.body.appendChild(display)

	/** Runs the queued frame callbacks, including any queued while running. */
	const flushFrames = (): void => {
		while (frames.length > 0) frames.shift()?.(0)
	}

	display.init(theme, cols, rows)
	flushFrames()
	context.calls.length = 0

	return { display, context, flushFrames }
}
