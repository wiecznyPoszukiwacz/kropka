import { describe, expect, it } from 'vitest'
import { ColorPalette } from '../src/display/ColorPalette.mjs'

describe('ColorPalette', () => {
	it('exposes colors by index and counts them without the background', () => {
		const palette = new ColorPalette('#000000', ['#111111', '#ffffff'])
		expect(palette.count).toBe(2)
		expect(palette.getColor(ColorPalette.OFF)).toBe('#111111')
		expect(palette.getColor(ColorPalette.ON)).toBe('#ffffff')
		expect(palette.background).toBe('#000000')
	})

	it('copies the color array it is given', () => {
		const colors = ['#111111']
		const palette = new ColorPalette('#000000', colors)
		colors[0] = '#222222'
		expect(palette.getColor(0)).toBe('#111111')
	})

	it('uses the plain color as border color when softGap is 0', () => {
		const palette = new ColorPalette('#000000', ['#808080'])
		expect(palette.getBorderColor(0)).toBe('#808080')
	})

	it('blends border colors toward the background by softGap', () => {
		const palette = new ColorPalette('#000000', ['#ffffff'], 0.5)
		expect(palette.getBorderColor(0)).toBe('#808080')
	})

	it('recomputes border colors when softGap, background or colors change', () => {
		const palette = new ColorPalette('#000000', ['#ffffff'], 0.5)

		palette.softGap = 1
		expect(palette.softGap).toBe(1)
		expect(palette.getBorderColor(0)).toBe('#000000')

		palette.background = '#ff0000'
		expect(palette.getBorderColor(0)).toBe('#ff0000')

		palette.softGap = 0.5
		palette.setColors(['#0000ff', '#00ff00'])
		expect(palette.count).toBe(2)
		expect(palette.getBorderColor(0)).toBe('#800080')
		expect(palette.getBorderColor(1)).toBe('#808000')
	})
})
