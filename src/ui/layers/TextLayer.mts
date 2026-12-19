import { Layer, LayerContainer } from '../LayerCompositor/index.mjs'
import { ColorPalette } from '../../display/ColorPalette.mjs'
import { FontRegistry } from '../FontRegistry.mjs'
import type { BitmapFont, TextAlign } from '../types.mjs'
import { DrawLayer } from './DrawLayer.mjs'

/** Layer extended with bitmap text rendering.
 *  Supports both fixed-width and proportional fonts via the BitmapFont interface.
 *  Setting `font`, `text`, `align`, `autoSize`, or `invert` automatically redraws the layer
 *  and propagates a refresh notification up to the root.
 *
 *  When `autoSize` is true, the layer's pixel buffer is resized to fit the rendered
 *  text exactly (width = measured text width, height = font charH).
 *
 *  When `invert` is true, the background is filled with color 1 and text is drawn
 *  in color 0 (CLEAR) — light background with dark text.
 *
 *  `font` accepts a BitmapFont object, a registered font name string (resolved lazily
 *  via the theme's FontRegistry), or null (falls back to the theme's default font). */
export class TextLayer extends DrawLayer {

	/** Stored font reference: a direct BitmapFont, a registered name, or null. */
	private fontRef: BitmapFont | string | null = null
	private textValue: string = ''
	private alignment: TextAlign = 'center'
	private autoSizeEnabled: boolean = false
	private inverted: boolean = false

	public constructor(x: number, y: number, w: number, h: number, zIndex: number = 0, parent?: LayerContainer) {
		super(x, y, w, h, zIndex, parent)
	}

	/** Active font used for rendering.
	 *  Accepts a BitmapFont object, a registered font name (string), or null.
	 *  When null the theme's default font is used if available.
	 *  Setting triggers a full redraw. */
	public get font(): BitmapFont | string | null {
		return this.fontRef
	}

	public set font(value: BitmapFont | string | null) {
		this.fontRef = value
		this.redraw()
	}

	/** Text content of the layer. Setting triggers a full redraw. */
	public get text(): string {
		return this.textValue
	}

	public set text(value: string) {
		this.textValue = value
		this.redraw()
	}

	/** Horizontal text alignment within the layer bounds.
	 *  Has no effect when autoSize is true (layer always fits the text). */
	public get align(): TextAlign {
		return this.alignment
	}

	public set align(value: TextAlign) {
		this.alignment = value
		this.redraw()
	}

	/** When true, the layer buffer is resized to fit the current text on every redraw.
	 *  Width becomes the measured text width; height becomes font charH. */
	public get autoSize(): boolean {
		return this.autoSizeEnabled
	}

	public set autoSize(value: boolean) {
		this.autoSizeEnabled = value
		this.redraw()
	}

	/** When true, fills the background with ColorPalette.ON and draws text in Layer.CLEAR.
	 *  Produces a bright block with dark text — the inverse of the default style. */
	public get invert(): boolean {
		return this.inverted
	}

	public set invert(value: boolean) {
		this.inverted = value
		this.redraw()
	}

	/** Resolves the current font reference to a BitmapFont, or returns null if unavailable.
	 *  - null ref  → tries roles TEXT → SYSTEM, then getDefault()
	 *  - string ref → looks up the name in the theme's FontRegistry
	 *  - BitmapFont → returned directly */
	private resolveFont(): BitmapFont | null {
		if (this.fontRef === null) {
			return this.theme?.fontRegistry.resolveForRoles(FontRegistry.TEXT, FontRegistry.SYSTEM) ?? null
		}
		if (typeof this.fontRef === 'string') {
			return this.theme?.fontRegistry.tryGet(this.fontRef) ?? null
		}
		return this.fontRef
	}

	/** Returns the resolved font or throws a descriptive error. */
	private requireFont(): BitmapFont {
		const font = this.resolveFont()
		if (!font) throw new Error('TextLayer: font not set — assign a font or configure a default font in the theme')
		return font
	}

	/** Resizes the backing buffer to the given dimensions, filling with TRANSPARENT. */
	private resizeBuffer(w: number, h: number): void {
		this.width = w
		this.height = h
		this.buffer = new Uint8Array(w * h).fill(Layer.TRANSPARENT)
	}

	/** Returns the x offset for drawing text based on the current alignment and measured text width. */
	private alignX(textW: number): number {
		switch (this.alignment) {
			case 'left':   return 0
			case 'right':  return this.w - textW
			case 'center': return Math.floor((this.w - textW) / 2)
		}
	}

	/** Clears (or fills) the layer, optionally resizes it (autoSize), redraws the current text,
	 *  then notifies the parent that this region is dirty. */
	private redraw(): void {
		const font = this.resolveFont()
		if (!font) return
		const textW = this.measureText(this.textValue)
		if (this.autoSizeEnabled) {
			this.resizeBuffer(Math.max(1, textW), font.charH)
		}
		if (this.inverted) {
			this.fill(ColorPalette.ON)
		} else {
			this.clear()
		}
		const x = this.alignX(textW)
		const y = Math.floor((this.h - font.charH) / 2)
		this.drawText(x, y, this.textValue, this.inverted ? Layer.CLEAR : ColorPalette.ON)
		this.refresh(0, 0, this.w, this.h)
	}

	/** Returns the render width of a single character in the current font. */
	private charWidth(font: BitmapFont, idx: number): number {
		return font.charWidths?.[idx] ?? font.charW
	}

	/** Draws a single character at (x, y); returns the x position after the character (x + charWidth). */
	public drawChar(x: number, y: number, char: string, color: number): number {
		const font = this.requireFont()
		const code = char.charCodeAt(0)
		if (code < 32 || code > 126) return x + font.charW
		const idx = code - 32
		const w = this.charWidth(font, idx)
		const offset = font.charOffsets?.[idx] ?? 0
		const dataOff = idx * font.charH
		const mask = 1 << (7 - offset)

		for (let row = 0; row < font.charH; row++) {
			const bits = font.data[dataOff + row]
			for (let col = 0; col < w; col++) {
				if (bits & (mask >> col)) this.setPixel(x + col, y + row, color)
			}
		}
		return x + w
	}

	/** Draws a string starting at (x, y) with 1-pixel spacing between characters.
	 *  Stops when the next character would exceed the layer bounds. */
	public drawText(x: number, y: number, text: string, color: number): void {
		const font = this.requireFont()
		let cx = x
		for (const char of text) {
			const code = char.charCodeAt(0)
			const w = code >= 32 && code <= 126 ? this.charWidth(font, code - 32) : font.charW
			if (cx + w > this.w) break
			cx = this.drawChar(cx, y, char, color) + 1
		}
	}

	/** Returns the pixel width of a string rendered with the current font (including inter-character spacing). */
	public measureText(text: string): number {
		const font = this.requireFont()
		if (text.length === 0) return 0
		let total = 0
		for (const char of text) {
			const code = char.charCodeAt(0)
			total += (code >= 32 && code <= 126 ? this.charWidth(font, code - 32) : font.charW) + 1
		}
		return total - 1
	}
}
