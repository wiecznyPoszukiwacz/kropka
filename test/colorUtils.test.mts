import { describe, expect, it } from 'vitest'
import { blendColors, parseHex, toHex, unionRect } from '../src/display/colorUtils.mjs'

describe('parseHex / toHex', () => {
	it('parses a hex color into components', () => {
		expect(parseHex('#ffb000')).toEqual([255, 176, 0])
	})

	it('formats components with zero padding', () => {
		expect(toHex(0, 10, 255)).toBe('#000aff')
	})

	it('round-trips', () => {
		expect(toHex(...parseHex('#2a1000'))).toBe('#2a1000')
	})
})

describe('blendColors', () => {
	it('returns the first color at t = 0 and the second at t = 1', () => {
		expect(blendColors('#102030', '#405060', 0)).toBe('#102030')
		expect(blendColors('#102030', '#405060', 1)).toBe('#405060')
	})

	it('interpolates each channel linearly and rounds', () => {
		expect(blendColors('#000000', '#ffffff', 0.5)).toBe('#808080')
		expect(blendColors('#ff0000', '#0000ff', 0.25)).toBe('#bf0040')
	})
})

describe('unionRect', () => {
	it('returns the smallest rect containing both', () => {
		expect(unionRect({ x: 2, y: 3, w: 4, h: 5 }, { x: 5, y: 1, w: 10, h: 3 })).toEqual({ x: 2, y: 1, w: 13, h: 7 })
	})

	it('returns the outer rect when one contains the other', () => {
		expect(unionRect({ x: 0, y: 0, w: 10, h: 10 }, { x: 2, y: 2, w: 3, h: 3 })).toEqual({ x: 0, y: 0, w: 10, h: 10 })
	})
})
