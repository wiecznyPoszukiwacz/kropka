import './style.css'
import { DotDisplay } from "../src/display/index.mjs";
import { Layer, LayerCompositor } from "../src/ui/LayerCompositor/index.mjs";
import { DrawLayer, TextLayer, DecoratedWindowLayer } from "../src/ui/layers/index.mjs";
import { WindowManager } from "../src/ui/WindowManager/index.mjs";
import { atari4x, pixel1x } from "./themes.mjs";

customElements.define('dot-display', DotDisplay)

const display = document.querySelector('#dd') as DotDisplay
const display2 = document.querySelector('#dd2') as DotDisplay
if (!display || !display2) {
	throw new Error('dot-display elements not found')
}

display.init(atari4x, 300, 200, false)
display2.init(pixel1x, 300, 200, false)

// --- LayerCompositor demo ---

const compositor = new LayerCompositor(display.cols, display.rows, atari4x)

const bg = compositor.createLayer({ LayerClass: DrawLayer })

bg.drawRect(0, 0, display.cols, display.rows, 1)

// Layer 1: text "HELLO ATARI" centered near the top
const textTop = compositor.createLayer({ x: 1, y: 2, w: display.cols - 2, h: 7, LayerClass: TextLayer })
textTop.text = 'Witaj ATARI!'

// Layer 2: text "` DEMO`" at the bottom, using Atari heart (`)
const textBot = compositor.createLayer({ x: 1, y: display.rows - 7 - 2, w: display.cols - 2, h: 7, LayerClass: TextLayer })
textBot.text = '` LAYER 017 DEMO `'

// Layer 3: window with a live clock inside
/** Returns the current time formatted as HH:MM:SS. */
function currentTime(): string {
	const now = new Date()
	const pad = (n: number): string => String(n).padStart(2, '0')
	return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

// Window A: clock, centered, double border
const clockWindow = compositor.createLayer({
	x: (display.cols - 80) >> 1,
	y: (display.rows - 50) >> 1,
	w: 80,
	h: 50,
	LayerClass: DecoratedWindowLayer,
})
clockWindow.title = 'CLOCK'
clockWindow.borderStyle = 'double'

const clock = clockWindow.createLayer({
	x: clockWindow.contentX,
	y: clockWindow.contentY,
	w: clockWindow.contentW,
	h: clockWindow.contentH,
	LayerClass: TextLayer,
})
clock.align = 'center'
clock.text = currentTime()

setInterval(() => { clock.text = currentTime() }, 1000)

// Window B: left area
const winB = compositor.createLayer({
	x: 6,
	y: 25,
	w: 90,
	h: 50,
	LayerClass: DecoratedWindowLayer,
})
winB.title = 'WINDOW B'

// Window C: overlaps window B (shifted right and down)
const winC = compositor.createLayer({
	x: 50,
	y: 55,
	w: 90,
	h: 50,
	LayerClass: DecoratedWindowLayer,
})
winC.title = 'WINDOW C'

// Tab cycles focus between all three windows; hjkl move the focused window.
// Clicking on a window transfers focus; dragging moves it (handled by WindowManager via compositor).
const wm = new WindowManager()
const windows = [clockWindow, winB, winC]
wm.register(clockWindow)
wm.register(winB)
wm.register(winC)
wm.setFocus(clockWindow)
wm.subscribeCompositor(compositor)

window.addEventListener('keydown', (e: KeyboardEvent) => {
	e.preventDefault()
	if (e.key === 'Tab') {
		const cur = windows.indexOf(wm.focused as typeof clockWindow)
		wm.setFocus(windows[(cur + 1) % windows.length])
		return
	}
	const win = wm.focused
	if (!win) return
	switch (e.key) {
		case 'h': win.x = Math.max(0, win.x - 1); break
		case 'l': win.x = Math.min(display.cols - win.w, win.x + 1); break
		case 'k': win.y = Math.max(0, win.y - 1); break
		case 'j': win.y = Math.min(display.rows - win.h, win.y + 1); break
	}
})

// Cursor: arrow shape drawn with INVERT pixels, always on top (overlay).
display.style.cursor = 'none'

const cursor = compositor.createLayer({ x: 0, y: 0, w: 6, h: 8, LayerClass: DrawLayer })
cursor.overlay = true

const arrowPixels: [number, number][] = [
	[0, 0],
	[0, 1], [1, 1],
	[0, 2], [1, 2], [2, 2],
	[0, 3], [1, 3], [2, 3], [3, 3],
	[0, 4], [1, 4], [2, 4], [3, 4], [4, 4],
	[0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5],
	[0, 6], [1, 6], [2, 6],
	[0, 7], [1, 7],
	[0, 8],
]
for (const [x, y] of arrowPixels) cursor.setPixel(x, y, Layer.INVERT)

compositor.subscribeEvents(display)
compositor.setOnPointerMove(event => {
	cursor.x = Math.max(0, Math.min(display.cols - cursor.w, event.displayX))
	cursor.y = Math.max(0, Math.min(display.rows - cursor.h, event.displayY))
	const dw = wm.dragging
	if (dw) {
		dw.x = Math.max(0, Math.min(display.cols - dw.w, event.displayX - wm.dragOffX))
		dw.y = Math.max(0, Math.min(display.rows - dw.h, event.displayY - wm.dragOffY))
	}
})

// Composite all layers into the internal buffer and bind both displays (zero-copy)
compositor.composite()
const buf = compositor.getData()
display.setData(buf)
display2.setData(buf)

// On any layer change: re-composite into the shared buffer and re-render both displays
compositor.setOnRefresh(rect => {
	display.forceUpdate(rect)
	display2.forceUpdate(rect)
})
