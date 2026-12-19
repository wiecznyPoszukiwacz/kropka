import type { LayerCompositor } from '../src/ui/LayerCompositor/index.mjs'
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
}
