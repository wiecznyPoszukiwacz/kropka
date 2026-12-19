import { describe, expect, it } from 'vitest'
import { ColorPalette } from '../src/display/ColorPalette.mjs'
import { Layer, LayerCompositor } from '../src/ui/LayerCompositor/index.mjs'
import { DecoratedWindowLayer, DrawLayer, TextLayer } from '../src/ui/layers/index.mjs'
import { FONT_5X7 } from '../src/ui/fonts/font5x7.mjs'
import { UiTheme } from '../src/ui/UiTheme.mjs'

/** Counts the pixels of a layer that hold the given value. */
function count(layer: Layer, value: number): number {
	return layer.data.reduce((total, pixel) => total + (pixel === value ? 1 : 0), 0)
}

describe('DrawLayer', () => {
	it('ignores writes outside its bounds and reads them as transparent', () => {
		const layer = new DrawLayer(0, 0, 3, 3)
		layer.setPixel(-1, 0, 1)
		layer.setPixel(3, 0, 1)
		layer.setPixel(0, 3, 1)
		expect(count(layer, 1)).toBe(0)
		expect(layer.getPixel(5, 5)).toBe(Layer.TRANSPARENT)
	})

	it('draws a hollow rectangle', () => {
		const layer = new DrawLayer(0, 0, 5, 4)
		layer.drawRect(0, 0, 5, 4, 1)
		expect(count(layer, 1)).toBe(14)
		expect(layer.getPixel(1, 1)).toBe(Layer.TRANSPARENT)
	})

	it('fills a rectangle, clipped to the layer', () => {
		const layer = new DrawLayer(0, 0, 4, 4)
		layer.fillRect(2, 2, 5, 5, 1)
		expect(count(layer, 1)).toBe(4)
	})

	it('draws a line including both end points', () => {
		const layer = new DrawLayer(0, 0, 5, 5)
		layer.drawLine(0, 0, 4, 4, 1)
		expect(count(layer, 1)).toBe(5)
		expect(layer.getPixel(2, 2)).toBe(1)
	})

	it('clear resets every pixel to transparent', () => {
		const layer = new DrawLayer(0, 0, 2, 2)
		layer.fill(1)
		layer.clear()
		expect(count(layer, Layer.TRANSPARENT)).toBe(4)
	})
})

describe('TextLayer', () => {
	it('measures text as glyph widths plus one-pixel spacing', () => {
		const layer = new TextLayer(0, 0, 40, 7)
		layer.font = FONT_5X7
		expect(layer.measureText('')).toBe(0)
		expect(layer.measureText('A')).toBe(FONT_5X7.charW)
		expect(layer.measureText('ABC')).toBe(3 * FONT_5X7.charW + 2)
	})

	it('throws a descriptive error when drawing without a font', () => {
		const layer = new TextLayer(0, 0, 40, 7)
		expect(() => layer.measureText('A')).toThrow(/font not set/)
	})

	it('draws lit pixels for text and none for an empty string', () => {
		const layer = new TextLayer(0, 0, 40, 7)
		layer.font = FONT_5X7
		layer.text = 'HI'
		expect(count(layer, ColorPalette.ON)).toBeGreaterThan(0)
		layer.text = ''
		expect(count(layer, ColorPalette.ON)).toBe(0)
	})

	it('autoSize fits the layer to the text', () => {
		const layer = new TextLayer(0, 0, 40, 20)
		layer.font = FONT_5X7
		layer.text = 'AB'
		layer.autoSize = true
		expect(layer.w).toBe(2 * FONT_5X7.charW + 1)
		expect(layer.h).toBe(FONT_5X7.charH)
	})

	it('invert swaps text and background colors', () => {
		const layer = new TextLayer(0, 0, 12, 7)
		layer.font = FONT_5X7
		layer.text = 'A'
		const lit = count(layer, ColorPalette.ON)
		layer.invert = true
		expect(count(layer, Layer.CLEAR)).toBe(lit)
		expect(count(layer, ColorPalette.ON)).toBe(12 * 7 - lit)
	})

	it('resolves a font by name through the compositor theme', () => {
		const theme = new UiTheme({ palette: new ColorPalette('#000000', ['#111111', '#ffffff']) })
		const compositor = new LayerCompositor(40, 10, theme)
		const layer = compositor.createLayer({ w: 40, h: 7, LayerClass: TextLayer })
		layer.font = '5x7'
		expect(layer.measureText('A')).toBe(FONT_5X7.charW)
	})
})

describe('DecoratedWindowLayer', () => {
	it('insets the content area by the border when there is no title font', () => {
		const window = new DecoratedWindowLayer(0, 0, 20, 10)
		expect(window.contentX).toBe(1)
		expect(window.contentY).toBe(1)
		expect(window.contentW).toBe(18)
		expect(window.contentH).toBe(8)

		window.borderStyle = 'double'
		expect(window.borderWidth).toBe(2)
		expect(window.contentW).toBe(16)
	})

	it('reserves a title bar and separator when a font is set', () => {
		const window = new DecoratedWindowLayer(0, 0, 30, 20)
		window.font = FONT_5X7
		window.title = 'Hi'
		expect(window.title).toBe('Hi')
		expect(window.contentY).toBe(1 + FONT_5X7.charH + 1)
		expect(window.contentH).toBe(20 - window.contentY - 1)
	})
})
