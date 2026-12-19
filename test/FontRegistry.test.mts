import { describe, expect, it } from 'vitest'
import { BUILTIN_FONT_NAMES, FontRegistry } from '../src/ui/FontRegistry.mjs'
import { UiTheme } from '../src/ui/UiTheme.mjs'
import { ColorPalette } from '../src/display/ColorPalette.mjs'
import type { BitmapFont } from '../src/ui/types.mjs'

const CUSTOM_FONT: BitmapFont = { charW: 3, charH: 4, data: new Uint8Array(95 * 4) }

describe('FontRegistry', () => {
	it('registers the built-in fonts', () => {
		const registry = new FontRegistry()
		for (const name of Object.values(BUILTIN_FONT_NAMES)) {
			expect(registry.has(name)).toBe(true)
		}
	})

	it('get throws for an unknown name, tryGet returns undefined', () => {
		const registry = new FontRegistry()
		expect(() => registry.get('nope')).toThrow(/unknown font 'nope'/)
		expect(registry.tryGet('nope')).toBeUndefined()
	})

	it('has no default font until one is set', () => {
		const registry = new FontRegistry()
		expect(registry.getDefault()).toBeNull()
		expect(registry.getDefaultName()).toBeNull()

		registry.setDefault(BUILTIN_FONT_NAMES.FONT_5X7)
		expect(registry.getDefaultName()).toBe('5x7')
		expect(registry.getDefault()).toBe(registry.get('5x7'))
	})

	it('register can mark the new font as default', () => {
		const registry = new FontRegistry().register('custom', CUSTOM_FONT, true)
		expect(registry.getDefault()).toBe(CUSTOM_FONT)
	})

	it('refuses an unknown font as default or for a role', () => {
		const registry = new FontRegistry()
		expect(() => registry.setDefault('nope')).toThrow()
		expect(() => registry.setRole(FontRegistry.TITLE, 'nope')).toThrow()
	})

	it('resolves roles in priority order and falls back to the default', () => {
		const registry = new FontRegistry()
		expect(registry.resolveForRoles(FontRegistry.TITLE, FontRegistry.TEXT)).toBeNull()

		registry.setDefault(BUILTIN_FONT_NAMES.ATARI_8X8)
		expect(registry.resolveForRoles(FontRegistry.TITLE, FontRegistry.TEXT)).toBe(registry.get('atari8x8'))

		registry.setRole(FontRegistry.TEXT, BUILTIN_FONT_NAMES.FONT_5X7)
		expect(registry.resolveForRoles(FontRegistry.TITLE, FontRegistry.TEXT)).toBe(registry.get('5x7'))

		registry.setRole(FontRegistry.TITLE, BUILTIN_FONT_NAMES.ATARI_PROP)
		expect(registry.resolveForRoles(FontRegistry.TITLE, FontRegistry.TEXT)).toBe(registry.get('atariProp'))
		expect(registry.getByRole(FontRegistry.MONO)).toBeNull()
	})
})

describe('UiTheme', () => {
	it('fills its registry from the font params', () => {
		const theme = new UiTheme({
			palette: new ColorPalette('#000000', ['#111111', '#ffffff']),
			fonts: { custom: CUSTOM_FONT },
			defaultFont: 'custom',
			fontRoles: { [FontRegistry.TITLE]: '5x7' },
		})
		expect(theme.fontRegistry.getDefault()).toBe(CUSTOM_FONT)
		expect(theme.fontRegistry.getByRole(FontRegistry.TITLE)).toBe(theme.fontRegistry.get('5x7'))
		expect(theme.dotSize).toBe(4)
	})
})
