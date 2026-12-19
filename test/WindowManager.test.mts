import { describe, expect, it } from 'vitest'
import { DOT_EVENT } from '../src/display/types.mjs'
import { LayerCompositor } from '../src/ui/LayerCompositor/index.mjs'
import { DrawLayer, WindowLayer } from '../src/ui/layers/index.mjs'
import { WindowManager } from '../src/ui/WindowManager/index.mjs'
import type { WindowManagerOptions } from '../src/ui/WindowManager/index.mjs'
import { firePointer } from './helpers.mjs'
import type { WindowScene } from './types.mjs'

/** Builds a compositor with two registered windows and an event source. */
function scene(options: WindowManagerOptions = {}): WindowScene {
	const compositor = new LayerCompositor(40, 30)
	const source = new EventTarget()
	compositor.subscribeEvents(source)
	const first = compositor.createLayer({ x: 2, y: 3, w: 10, h: 10, LayerClass: WindowLayer })
	const second = compositor.createLayer({ x: 20, y: 5, w: 10, h: 10, LayerClass: WindowLayer })
	const manager = new WindowManager(options)
	manager.register(first)
	manager.register(second)
	const unsubscribe = manager.subscribeCompositor(compositor)
	return { compositor, source, first, second, manager, unsubscribe }
}

describe('WindowManager', () => {
	it('moves focus and active state from one window to another', () => {
		const { first, second, manager } = scene()
		manager.setFocus(first)
		expect(manager.focused).toBe(first)
		expect(first.focus).toBe(true)
		expect(first.active).toBe(true)

		manager.setFocus(second)
		expect(first.focus).toBe(false)
		expect(first.active).toBe(false)
		expect(second.focus).toBe(true)
	})

	it('brings the focused window to the front', () => {
		const { first, second, manager } = scene()
		expect(first.zIndex).toBeLessThan(second.zIndex)
		manager.setFocus(first)
		expect(first.zIndex).toBeGreaterThan(second.zIndex)
	})

	it('blur removes focus without focusing another window', () => {
		const { first, manager } = scene()
		manager.setFocus(first)
		manager.blur()
		expect(manager.focused).toBeNull()
		expect(first.focus).toBe(false)
	})

	it('pointer down on a window focuses it and starts a drag', () => {
		const { source, first, manager } = scene()
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		expect(manager.focused).toBe(first)
		expect(manager.dragging).toBe(first)
	})

	it('moves the dragged window so the grabbed point follows the pointer', () => {
		const { source, first } = scene()
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		firePointer(source, DOT_EVENT.POINTER_MOVE, 11, 10)
		expect(first.x).toBe(7)
		expect(first.y).toBe(5)

		firePointer(source, DOT_EVENT.POINTER_UP, 11, 10)
		firePointer(source, DOT_EVENT.POINTER_MOVE, 20, 20)
		expect(first.x).toBe(7)
		expect(first.y).toBe(5)
	})

	it('does not move a window when the pointer moves without a press', () => {
		const { source, first } = scene()
		firePointer(source, DOT_EVENT.POINTER_MOVE, 6, 8)
		firePointer(source, DOT_EVENT.POINTER_MOVE, 12, 12)
		expect(first.x).toBe(2)
		expect(first.y).toBe(3)
	})

	it('keeps a dragged window inside its parent by default', () => {
		const { source, first } = scene()
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		firePointer(source, DOT_EVENT.POINTER_MOVE, 0, 0)
		expect([first.x, first.y]).toEqual([0, 0])
		firePointer(source, DOT_EVENT.POINTER_MOVE, 39, 29)
		expect([first.x, first.y]).toEqual([30, 20])
	})

	it('lets a window leave its parent when clampToParent is off', () => {
		const { source, first } = scene({ clampToParent: false })
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		firePointer(source, DOT_EVENT.POINTER_MOVE, 0, 0)
		expect([first.x, first.y]).toEqual([-4, -5])
	})

	it('focuses but does not drag when draggable is off', () => {
		const { source, first, manager } = scene({ draggable: false })
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		firePointer(source, DOT_EVENT.POINTER_MOVE, 12, 12)
		expect(manager.focused).toBe(first)
		expect(manager.dragging).toBeNull()
		expect(first.x).toBe(2)
	})

	it('leaves other compositor listeners working', () => {
		const { compositor, source, manager, first } = scene()
		const seen: string[] = []
		compositor.on('pointerdown', () => { seen.push('down') })
		compositor.on('pointerup', () => { seen.push('up') })
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		firePointer(source, DOT_EVENT.POINTER_UP, 6, 8)
		expect(seen).toEqual(['down', 'up'])
		expect(manager.focused).toBe(first)
	})

	it('stops reacting after its unsubscribe function has run', () => {
		const { source, first, manager, unsubscribe } = scene()
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		unsubscribe()
		expect(manager.dragging).toBeNull()
		firePointer(source, DOT_EVENT.POINTER_MOVE, 12, 12)
		manager.blur()
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		expect(first.x).toBe(2)
		expect(manager.focused).toBeNull()
	})

	it('finds the window when a child layer of it is hit', () => {
		const { source, second, manager } = scene()
		second.createLayer({ x: 1, y: 1, w: 4, h: 4, LayerClass: DrawLayer })
		firePointer(source, DOT_EVENT.POINTER_DOWN, 22, 7)
		expect(manager.dragging).toBe(second)
	})

	it('pointer up ends the drag and keeps the focus', () => {
		const { source, first, manager } = scene()
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		firePointer(source, DOT_EVENT.POINTER_UP, 6, 8)
		expect(manager.dragging).toBeNull()
		expect(manager.focused).toBe(first)
	})

	it('ignores pointer down outside every window and on unregistered layers', () => {
		const { compositor, source, manager } = scene()
		compositor.createLayer({ x: 0, y: 20, w: 5, h: 5, LayerClass: DrawLayer })
		firePointer(source, DOT_EVENT.POINTER_DOWN, 39, 29)
		firePointer(source, DOT_EVENT.POINTER_DOWN, 1, 21)
		expect(manager.focused).toBeNull()
		expect(manager.dragging).toBeNull()
	})

	it('unregister clears focus and drag held by that window', () => {
		const { source, first, manager } = scene()
		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		manager.unregister(first)
		expect(manager.focused).toBeNull()
		expect(manager.dragging).toBeNull()
		expect(first.focus).toBe(false)

		firePointer(source, DOT_EVENT.POINTER_DOWN, 6, 8)
		expect(manager.focused).toBeNull()
	})
})
