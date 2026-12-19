import type { Rect } from '../src/display/types.mjs'
import type { CompositorDisplay, LayerCompositor } from '../src/ui/LayerCompositor/index.mjs'
import type { WindowLayer } from '../src/ui/layers/index.mjs'
import type { WindowManager } from '../src/ui/WindowManager/index.mjs'

/** One recorded fillRect call on the stub canvas context. */
export interface FillCall {
	/** fillStyle in effect when the rectangle was filled. */
	style: string
	x: number
	y: number
	w: number
	h: number
}

/** The subset of CanvasRenderingContext2D that DotDisplay uses outside debug mode, plus the call log. */
export interface StubContext {
	fillStyle: string
	fillRect(x: number, y: number, w: number, h: number): void
	/** Drawing state and text methods used only by the debug overlay; they do nothing here. */
	font: string
	textAlign: string
	textBaseline: string
	strokeStyle: string
	lineWidth: number
	save(): void
	restore(): void
	fillText(text: string, x: number, y: number): void
	strokeRect(x: number, y: number, w: number, h: number): void
	/** Every fillRect call since the log was last cleared. */
	calls: FillCall[]
}

/** A display under test together with the handles needed to drive and observe it. */
export interface DisplayHarness<T> {
	display: T
	context: StubContext
	/** Runs every pending animation-frame callback. */
	flushFrames(): void
}

/** Two registered windows on a compositor, with the event source that drives them. */
export interface WindowScene {
	compositor: LayerCompositor
	source: EventTarget
	first: WindowLayer
	second: WindowLayer
	manager: WindowManager
	/** Removes the manager's compositor listeners. */
	unsubscribe: () => void
}

/** A writable stand-in for a display, recording what LayerCompositor.attach() does to it. */
export interface FakeDisplay extends CompositorDisplay {
	cols: number
	rows: number
	/** The buffer last passed to setData, or null. */
	buffer: Uint8Array | null
	/** Every rect passed to forceUpdate. */
	updates: (Rect | undefined)[]
}
