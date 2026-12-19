import { Layer, LayerContainer } from '../LayerCompositor/index.mjs'
import { ColorPalette } from '../../display/index.mjs'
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

	private _title: string = ''
	/** Stored font reference: a direct BitmapFont, a registered name, or null. */
	private _fontRef: BitmapFont | string | null = null
	private _borderStyle: BorderStyle = 'single'
	private _align: TextAlign = 'center'
	private _active: boolean = false
	private _titleLayer: TextLayer | null = null

	public constructor(x: number, y: number, w: number, h: number, zIndex: number = 0, parent?: LayerContainer) {
		super(x, y, w, h, zIndex, parent)
		this.redraw()
	}

	/** Resolves the current font reference to a BitmapFont, or returns null if unavailable.
	 *  - null ref  → tries roles TITLE → TEXT → SYSTEM, then getDefault()
	 *  - string ref → looks up the name in the theme's FontRegistry
	 *  - BitmapFont → returned directly */
	private resolveFont(): BitmapFont | null {
		if (this._fontRef === null) {
			return this.theme?.fontRegistry.resolveForRoles(FontRegistry.TITLE, FontRegistry.TEXT, FontRegistry.SYSTEM) ?? null
		}
		if (typeof this._fontRef === 'string') {
			return this.theme?.fontRegistry.tryGet(this._fontRef) ?? null
		}
		return this._fontRef
	}

	/** Width of the border in pixels: 1 for 'single', 2 for 'double'. */
	public get borderWidth(): number {
		return this._borderStyle === 'double' ? 2 : 1
	}

	/** Y coordinate where the content area begins (below border and title bar). */
	public get contentY(): number {
		const bw = this.borderWidth
		const font = this.resolveFont()
		return font ? bw + font.charH + 1 : bw
	}

	/** Title text displayed in the title bar. Setting triggers a full redraw. */
	public get title(): string { return this._title }

	public set title(value: string) {
		this._title = value
		this.redraw()
	}

	/** Bitmap font used to render the title.
	 *  Accepts a BitmapFont object, a registered font name (string), or null.
	 *  Setting triggers a full redraw. */
	public get font(): BitmapFont | string | null { return this._fontRef }

	public set font(value: BitmapFont | string | null) {
		this._fontRef = value
		this.redraw()
	}

	/** Border style of the window frame. Setting triggers a full redraw. */
	public get borderStyle(): BorderStyle { return this._borderStyle }

	public set borderStyle(value: BorderStyle) {
		this._borderStyle = value
		this.redraw()
	}

	/** Horizontal alignment of the title text. Setting triggers a full redraw. */
	public get align(): TextAlign { return this._align }

	public set align(value: TextAlign) {
		this._align = value
		this.redraw()
	}

	/** Active state controls title bar highlight (inverted colours). Setting triggers a full redraw. */
	public get active(): boolean { return this._active }

	public set active(value: boolean) {
		this._active = value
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
			if (this._titleLayer) {
				this.removeLayer(this._titleLayer)
				this._titleLayer = null
			}
			return
		}
		const bw = this.borderWidth
		const innerW = this.w - 2 * bw
		if (!this._titleLayer) {
			this._titleLayer = this.createLayer({
				LayerClass: TextLayer,
				x: bw, y: bw,
				w: innerW,
				h: font.charH,
			})
		} else {
			this._titleLayer.x = bw
			this._titleLayer.y = bw
			this._titleLayer.w = innerW
			this._titleLayer.h = font.charH
		}
		this._titleLayer.font = this._fontRef
		this._titleLayer.text = this._title
		this._titleLayer.align = this._align
		this._titleLayer.invert = this._active
	}
}
