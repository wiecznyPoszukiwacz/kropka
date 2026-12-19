import { describe, expect, it, vi } from 'vitest'
import { DOT_EVENT } from '../src/display/types.mjs'
import type { Rect } from '../src/display/types.mjs'
import { Layer, LayerCompositor } from '../src/ui/LayerCompositor/index.mjs'
import type { LayerPointerEvent, LayerWheelEvent } from '../src/ui/LayerCompositor/index.mjs'
import { DrawLayer } from '../src/ui/layers/index.mjs'
import { at, firePointer, pointerDetail } from './helpers.mjs'

/** Layer that records the pointer-down events delivered to it. */
class ProbeLayer extends DrawLayer {
	public readonly seen: { localX: number; localY: number }[] = []
	public stop: boolean = false

	/** Records the local coordinates and optionally stops bubbling. */
	public onPointerDown(event: LayerPointerEvent): void {
		this.seen.push({ localX: event.localX, localY: event.localY })
		if (this.stop) event.stopPropagation()
	}
}

/** Layer that records wheel deltas delivered to it. */
class WheelLayer extends DrawLayer {
	public readonly deltas: number[] = []

	/** Records the vertical delta. */
	public onWheel(event: LayerWheelEvent): void {
		this.deltas.push(event.detail.deltaY)
	}
}

describe('compositing', () => {
	it('starts with an all-zero buffer of w × h bytes', () => {
		const compositor = new LayerCompositor(8, 4)
		expect(compositor.getData()).toHaveLength(32)
		expect([...compositor.getData()].every(v => v === 0)).toBe(true)
	})

	it('places a layer at its offset and leaves transparent pixels untouched', () => {
		const compositor = new LayerCompositor(8, 4)
		const base = compositor.createLayer({ LayerClass: DrawLayer })
		base.fill(2)
		const top = compositor.createLayer({ x: 2, y: 1, w: 3, h: 2, LayerClass: DrawLayer })
		top.setPixel(0, 0, 1)
		compositor.composite()

		const data = compositor.getData()
		expect(at(data, 8, 2, 1)).toBe(1)
		expect(at(data, 8, 3, 1)).toBe(2)
		expect(at(data, 8, 0, 0)).toBe(2)
	})

	it('draws higher z-index over lower, whatever the creation order', () => {
		const compositor = new LayerCompositor(4, 1)
		const first = compositor.createLayer({ zIndex: 5, LayerClass: DrawLayer })
		const second = compositor.createLayer({ zIndex: 1, LayerClass: DrawLayer })
		first.fill(3)
		second.fill(4)
		compositor.composite()
		expect(compositor.getData()[0]).toBe(3)
	})

	it('assigns auto z-indices in creation order', () => {
		const compositor = new LayerCompositor(4, 1)
		const a = compositor.createLayer({ LayerClass: DrawLayer })
		const b = compositor.createLayer({ LayerClass: DrawLayer })
		expect(a.zIndex).toBe(0)
		expect(b.zIndex).toBe(1)
	})

	it('bringToFront raises a layer above its siblings and recomposites', () => {
		const compositor = new LayerCompositor(4, 1)
		const a = compositor.createLayer({ LayerClass: DrawLayer })
		const b = compositor.createLayer({ LayerClass: DrawLayer })
		a.fill(3)
		b.fill(4)
		compositor.bringToFront(a)
		expect(a.zIndex).toBeGreaterThan(b.zIndex)
		expect(compositor.getData()[0]).toBe(3)
	})

	it('INVERT flips the pixel underneath between 0 and 1', () => {
		const compositor = new LayerCompositor(2, 1)
		const base = compositor.createLayer({ LayerClass: DrawLayer })
		base.setPixel(0, 0, 0)
		base.setPixel(1, 0, 1)
		const cursor = compositor.createLayer({ LayerClass: DrawLayer })
		cursor.fill(Layer.INVERT)
		compositor.composite()
		expect([...compositor.getData()]).toEqual([1, 0])
	})

	it('draws an overlay layer above non-overlay layers with a higher z-index', () => {
		const compositor = new LayerCompositor(2, 1)
		const overlay = compositor.createLayer({ zIndex: 0, LayerClass: DrawLayer })
		overlay.overlay = true
		overlay.fill(3)
		const normal = compositor.createLayer({ zIndex: 10, LayerClass: DrawLayer })
		normal.fill(4)
		compositor.composite()
		expect(compositor.getData()[0]).toBe(3)
	})

	it('composites nested layers relative to their parent', () => {
		const compositor = new LayerCompositor(10, 10)
		const parent = compositor.createLayer({ x: 3, y: 2, w: 5, h: 5, LayerClass: DrawLayer })
		const child = parent.createLayer({ x: 1, y: 2, w: 2, h: 2, LayerClass: DrawLayer })
		child.setPixel(1, 1, 1)
		compositor.composite()
		expect(at(compositor.getData(), 10, 5, 5)).toBe(1)
	})

	it('stops drawing a removed layer', () => {
		const compositor = new LayerCompositor(2, 1)
		const layer = compositor.createLayer({ LayerClass: DrawLayer })
		layer.fill(1)
		compositor.removeLayer(layer)
		compositor.composite()
		expect(compositor.getData()[0]).toBe(0)
	})
})

describe('dirty rectangles', () => {
	/** Builds a compositor whose refresh callback collects the reported rects. */
	function tracked(): { compositor: LayerCompositor; rects: Rect[] } {
		const compositor = new LayerCompositor(20, 20)
		const rects: Rect[] = []
		compositor.setOnRefresh(rect => rects.push(rect))
		return { compositor, rects }
	}

	it('translates a nested layer refresh into display coordinates', () => {
		const { compositor, rects } = tracked()
		const parent = compositor.createLayer({ x: 5, y: 3, w: 10, h: 10, LayerClass: DrawLayer })
		const child = parent.createLayer({ x: 2, y: 1, w: 4, h: 4, LayerClass: DrawLayer })
		child.refresh(1, 1, 2, 3)
		expect(rects).toEqual([{ x: 8, y: 5, w: 2, h: 3 }])
	})

	it('recomposites before reporting, so the buffer is current in the callback', () => {
		const compositor = new LayerCompositor(4, 1)
		const layer = compositor.createLayer({ LayerClass: DrawLayer })
		let seen = -1
		compositor.setOnRefresh(() => { seen = compositor.getData()[0] })
		layer.setPixel(0, 0, 1)
		layer.refresh(0, 0, 1, 1)
		expect(seen).toBe(1)
	})

	it('reports the union of the old and new position when a layer moves', () => {
		const { compositor, rects } = tracked()
		const layer = compositor.createLayer({ x: 2, y: 4, w: 3, h: 2, LayerClass: DrawLayer })
		layer.x = 6
		layer.y = 1
		expect(rects).toEqual([
			{ x: 2, y: 4, w: 7, h: 2 },
			{ x: 6, y: 1, w: 3, h: 5 },
		])
	})

	it('resizing reallocates a transparent buffer', () => {
		const { compositor, rects } = tracked()
		const layer = compositor.createLayer({ x: 1, y: 1, w: 2, h: 2, LayerClass: DrawLayer })
		layer.fill(1)
		layer.w = 4
		expect(layer.data).toHaveLength(8)
		expect([...layer.data].every(v => v === Layer.TRANSPARENT)).toBe(true)
		expect(rects).toEqual([{ x: 1, y: 1, w: 4, h: 2 }])
	})
})

describe('pointer events', () => {
	it('delivers an event to the topmost layer with local coordinates', () => {
		const compositor = new LayerCompositor(20, 20)
		const source = new EventTarget()
		compositor.subscribeEvents(source)
		const below = compositor.createLayer({ x: 0, y: 0, w: 20, h: 20, LayerClass: ProbeLayer })
		const above = compositor.createLayer({ x: 4, y: 6, w: 5, h: 5, LayerClass: ProbeLayer })

		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 9)
		expect(above.seen).toEqual([{ localX: 2, localY: 3 }])
		expect(below.seen).toEqual([])
	})

	it('bubbles from the deepest layer to its parents, remapping coordinates', () => {
		const compositor = new LayerCompositor(20, 20)
		const source = new EventTarget()
		compositor.subscribeEvents(source)
		const parent = compositor.createLayer({ x: 4, y: 6, w: 10, h: 10, LayerClass: ProbeLayer })
		const child = parent.createLayer({ x: 1, y: 2, w: 5, h: 5, LayerClass: ProbeLayer })

		firePointer(source, DOT_EVENT.POINTER_DOWN, 7, 10)
		expect(child.seen).toEqual([{ localX: 2, localY: 2 }])
		expect(parent.seen).toEqual([{ localX: 3, localY: 4 }])
	})

	it('stopPropagation keeps the event from the parent', () => {
		const compositor = new LayerCompositor(20, 20)
		const source = new EventTarget()
		compositor.subscribeEvents(source)
		const parent = compositor.createLayer({ x: 0, y: 0, w: 10, h: 10, LayerClass: ProbeLayer })
		const child = parent.createLayer({ x: 0, y: 0, w: 5, h: 5, LayerClass: ProbeLayer })
		child.stop = true

		firePointer(source, DOT_EVENT.POINTER_DOWN, 1, 1)
		expect(child.seen).toHaveLength(1)
		expect(parent.seen).toHaveLength(0)
	})

	it('calls the compositor callback first; preventDefault skips the layer handlers', () => {
		const compositor = new LayerCompositor(20, 20)
		const source = new EventTarget()
		compositor.subscribeEvents(source)
		const layer = compositor.createLayer({ x: 2, y: 2, w: 5, h: 5, LayerClass: ProbeLayer })
		const callback = vi.fn((event: LayerPointerEvent) => event.preventDefault())
		compositor.setOnPointerDown(callback)

		firePointer(source, DOT_EVENT.POINTER_DOWN, 3, 4)
		expect(callback).toHaveBeenCalledOnce()
		const event = callback.mock.calls[0][0]
		expect(event.layer).toBe(layer)
		expect(event.displayX).toBe(3)
		expect(event.displayY).toBe(4)
		expect(layer.seen).toHaveLength(0)
	})

	it('reports a null layer and display coordinates when nothing is hit', () => {
		const compositor = new LayerCompositor(20, 20)
		const source = new EventTarget()
		compositor.subscribeEvents(source)
		compositor.createLayer({ x: 0, y: 0, w: 2, h: 2, LayerClass: ProbeLayer })
		const callback = vi.fn()
		compositor.setOnClick(callback)

		firePointer(source, DOT_EVENT.CLICK, 10, 11)
		const event = callback.mock.calls[0][0] as LayerPointerEvent
		expect(event.layer).toBeNull()
		expect(event.localX).toBe(10)
		expect(event.localY).toBe(11)
	})

	it('skips overlay layers in hit-testing unless ignorePointer is turned off', () => {
		const compositor = new LayerCompositor(20, 20)
		const source = new EventTarget()
		compositor.subscribeEvents(source)
		const window = compositor.createLayer({ LayerClass: ProbeLayer })
		const cursor = compositor.createLayer({ LayerClass: ProbeLayer })
		cursor.overlay = true

		firePointer(source, DOT_EVENT.POINTER_DOWN, 1, 1)
		expect(window.seen).toHaveLength(1)
		expect(cursor.seen).toHaveLength(0)

		cursor.ignorePointer = false
		firePointer(source, DOT_EVENT.POINTER_DOWN, 1, 1)
		expect(cursor.seen).toHaveLength(1)
		expect(window.seen).toHaveLength(1)
	})

	it('delivers wheel events with their deltas', () => {
		const compositor = new LayerCompositor(20, 20)
		const source = new EventTarget()
		compositor.subscribeEvents(source)
		const layer = compositor.createLayer({ LayerClass: WheelLayer })
		const callback = vi.fn()
		compositor.setOnWheel(callback)

		const detail = { ...pointerDetail(1, 1), deltaX: 0, deltaY: 120, deltaZ: 0, deltaMode: 0 }
		source.dispatchEvent(new CustomEvent(DOT_EVENT.WHEEL, { detail }))
		expect(callback).toHaveBeenCalledOnce()
		expect(layer.deltas).toEqual([120])
	})
})
