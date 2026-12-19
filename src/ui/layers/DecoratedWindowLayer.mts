import { LayerContainer } from '../LayerCompositor/index.mjs'
import type { BitmapFont, TextAlign, BorderStyle } from '../types.mjs'
import { WindowLayer } from './WindowLayer.mjs'
import { DecorationLayer } from './DecorationLayer.mjs'

/** Window layer with a visual border and optional title bar.
 *  Extends WindowLayer with a DecorationLayer child that handles all drawing.
 *  Content geometry (contentX/Y/W/H) accounts for the border width and title bar height.
 *  Title, font, border style, and alignment are delegated to the DecorationLayer. */
export class DecoratedWindowLayer extends WindowLayer {

	private readonly decoration: DecorationLayer

	public constructor(x: number, y: number, w: number, h: number, zIndex: number = 0, parent?: LayerContainer) {
		super(x, y, w, h, zIndex, parent)
		this.decoration = this.createLayer({ LayerClass: DecorationLayer, x: 0, y: 0, w, h })
	}

	/** Applies or removes the active state and forwards it to the decoration. */
	public override setActive(value: boolean): void {
		super.setActive(value)
		this.decoration.active = value
	}

	/** X offset of the content area, inset by the border width. */
	public override get contentX(): number { return this.decoration.borderWidth }

	/** Y offset of the content area, below the border and title bar. */
	public override get contentY(): number { return this.decoration.contentY }

	/** Width of the content area, minus both side borders. */
	public override get contentW(): number { return this.w - 2 * this.decoration.borderWidth }

	/** Height of the content area, minus the top decoration and bottom border. */
	public override get contentH(): number { return this.h - this.decoration.contentY - this.decoration.borderWidth }

	/** Width of the border in pixels. */
	public get borderWidth(): number { return this.decoration.borderWidth }

	/** Title text displayed in the title bar. */
	public get title(): string { return this.decoration.title }
	public set title(value: string) { this.decoration.title = value }

	/** Bitmap font used to render the title.
	 *  Accepts a BitmapFont object, a registered font name (string), or null. */
	public get font(): BitmapFont | string | null { return this.decoration.font }
	public set font(value: BitmapFont | string | null) { this.decoration.font = value }

	/** Border style of the window frame. */
	public get borderStyle(): BorderStyle { return this.decoration.borderStyle }
	public set borderStyle(value: BorderStyle) { this.decoration.borderStyle = value }

	/** Horizontal alignment of the title text. */
	public get align(): TextAlign { return this.decoration.align }
	public set align(value: TextAlign) { this.decoration.align = value }
}
