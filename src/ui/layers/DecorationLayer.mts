import { Layer, LayerContainer } from '../LayerCompositor/index.mjs'
import { ColorPalette } from '../../display/ColorPalette.mjs'
import { FontRegistry } from '../FontRegistry.mjs'
import type { BitmapFont, TextAlign, BorderStyle } from '../types.mjs'
import { DrawLayer } from './DrawLayer.mjs'
import { TextLayer } from './TextLayer.mjs'

/** Layer that draws a bordered frame with an optional title bar.
 *  Intended as a child of DecoratedWindowLayer — occupies the full window area and
 *  renders purely visual decoration (border rectangles, separator, title text).
 *  Active state toggles the title bar highlight (inverted text on filled background).
 *
 *  Frame layout (single border, with font):
 *    row 0          : top border
 *    rows 1..fontH  : title bar (TextLayer child renders here)
 *    row fontH+1    : separator line
 *    rows fontH+2.. : content area (CLEAR background, shows through to parent)
 *    row h-1        : bottom border
 *
 *  `font` accepts a BitmapFont object, a registered font name string, or null. */
export class DecorationLayer extends DrawLayer {

	private titleText: string = ''
	/** Stored font reference: a direct BitmapFont, a registered name, or null. */
	private fontRef: BitmapFont | string | null = null
	private frameStyle: BorderStyle = 'single'
	private alignment: TextAlign = 'center'
	private isActive: boolean = false
	private titleLayer: TextLayer | null = null

	public constructor(x: number, y: number, w: number, h: number, zIndex: number = 0, parent?: LayerContainer) {
		super(x, y, w, h, zIndex, parent)
		this.redraw()
	}

	/** Resolves the current font reference to a BitmapFont, or returns null if unavailable.
	 *  - null ref  → tries roles TITLE → TEXT → SYSTEM, then getDefault()
	 *  - string ref → looks up the name in the theme's FontRegistry
	 *  - BitmapFont → returned directly */
	private resolveFont(): BitmapFont | null {
		if (this.fontRef === null) {
			return this.theme?.fontRegistry.resolveForRoles(FontRegistry.TITLE, FontRegistry.TEXT, FontRegistry.SYSTEM) ?? null
		}
		if (typeof this.fontRef === 'string') {
			return this.theme?.fontRegistry.tryGet(this.fontRef) ?? null
		}
		return this.fontRef
	}

	/** Width of the border in pixels: 1 for 'single', 2 for 'double'. */
	public get borderWidth(): number {
		return this.frameStyle === 'double' ? 2 : 1
	}

	/** Y coordinate where the content area begins (below border and title bar). */
	public get contentY(): number {
		const bw = this.borderWidth
		const font = this.resolveFont()
		return font ? bw + font.charH + 1 : bw
	}

	/** Title text displayed in the title bar. Setting triggers a full redraw. */
	public get title(): string { return this.titleText }

	public set title(value: string) {
		this.titleText = value
		this.redraw()
	}

	/** Bitmap font used to render the title.
	 *  Accepts a BitmapFont object, a registered font name (string), or null.
	 *  Setting triggers a full redraw. */
	public get font(): BitmapFont | string | null { return this.fontRef }

	public set font(value: BitmapFont | string | null) {
		this.fontRef = value
		this.redraw()
	}

	/** Border style of the window frame. Setting triggers a full redraw. */
	public get borderStyle(): BorderStyle { return this.frameStyle }

	public set borderStyle(value: BorderStyle) {
		this.frameStyle = value
		this.redraw()
	}

	/** Horizontal alignment of the title text. Setting triggers a full redraw. */
	public get align(): TextAlign { return this.alignment }

	public set align(value: TextAlign) {
		this.alignment = value
		this.redraw()
	}

	/** Active state controls title bar highlight (inverted colours). Setting triggers a full redraw. */
	public get active(): boolean { return this.isActive }

	public set active(value: boolean) {
		this.isActive = value
		this.redraw()
	}

	/** Clears the buffer, redraws border and title, then fires a full refresh. */
	private redraw(): void {
		this.fill(Layer.CLEAR)
		this.drawBorder()
		this.updateTitleLayer()
		this.refresh(0, 0, this.w, this.h)
	}

	/** Draws the outer (and inner for double) border rectangles and the title separator line. */
	private drawBorder(): void {
		const bw = this.borderWidth
		this.drawRect(0, 0, this.w, this.h, ColorPalette.ON)
		if (bw === 2) {
			this.drawRect(1, 1, this.w - 2, this.h - 2, ColorPalette.ON)
		}
		const font = this.resolveFont()
		if (font) {
			const sepY = bw + font.charH
			for (let x = 0; x < this.w; x++) {
				this.setPixel(x, sepY, ColorPalette.ON)
			}
		}
	}

	/** Creates or updates the title TextLayer child to reflect current font, title, alignment,
	 *  and active state. Removes the child when font is unset or unresolvable. */
	private updateTitleLayer(): void {
		const font = this.resolveFont()
		if (!font) {
			if (this.titleLayer) {
				this.removeLayer(this.titleLayer)
				this.titleLayer = null
			}
			return
		}
		const bw = this.borderWidth
		const innerW = this.w - 2 * bw
		if (!this.titleLayer) {
			this.titleLayer = this.createLayer({
				LayerClass: TextLayer,
				x: bw, y: bw,
				w: innerW,
				h: font.charH,
			})
		} else {
			this.titleLayer.x = bw
			this.titleLayer.y = bw
			this.titleLayer.w = innerW
			this.titleLayer.h = font.charH
		}
		this.titleLayer.font = this.fontRef
		this.titleLayer.text = this.titleText
		this.titleLayer.align = this.alignment
		this.titleLayer.invert = this.isActive
	}
}
