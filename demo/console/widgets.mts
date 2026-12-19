import { Layer, LayerContainer } from '../../src/ui/LayerCompositor/index.mjs'
import type { TextAlign } from '../../src/ui/types.mjs'
import { DrawLayer, TextLayer } from '../../src/ui/layers/index.mjs'
import { ColorPalette } from '../../src/display/index.mjs'

/** Height of one line of the 5×7 font, in dots. */
export const LINE_HEIGHT = 7

/** Creates a one-line text layer inside `parent`. */
export function createLabel(parent: LayerContainer, x: number, y: number, w: number, text: string, align: TextAlign = 'left'): TextLayer {
	const label = parent.createLayer({ x, y, w, h: LINE_HEIGHT, LayerClass: TextLayer })
	label.align = align
	label.text = text
	return label
}

/** Sets a label's text only when it differs, so an unchanged value costs no redraw. */
export function setText(label: TextLayer, text: string): void {
	if (label.text !== text) label.text = text
}

/** A push button drawn dot by dot: a frame with a caption.
 *  It reacts to pointer events delivered by the compositor — onPointerDown() shows it pressed,
 *  onClick() runs its action — and shows an "on" state by inverting the caption. */
export class ButtonLayer extends DrawLayer {

	private readonly caption: TextLayer
	private pressed: boolean = false
	private lit: boolean = false
	private action: (() => void) | null = null
	private pressListener: (() => void) | null = null

	/** Creates the button with an empty caption; size and position come from createLayer(). */
	public constructor(x: number, y: number, w: number, h: number, zIndex: number = 0, parent?: LayerContainer) {
		super(x, y, w, h, zIndex, parent)
		this.caption = this.createLayer({ x: 2, y: 2, w: w - 4, h: h - 4, LayerClass: TextLayer })
		// The caption is decoration: pointer events should land on the button itself.
		this.caption.ignorePointer = true
		this.redraw()
	}

	/** Sets the function to run when the button is clicked. */
	public onActivate(action: () => void): void {
		this.action = action
	}

	/** Sets a function to run as soon as the button is pressed, before the click completes. */
	public onPress(listener: () => void): void {
		this.pressListener = listener
	}

	/** Updates the caption and the "on" look; does nothing when both are unchanged. */
	public show(text: string, lit: boolean = false): void {
		setText(this.caption, text)
		if (this.lit === lit) return
		this.lit = lit
		this.caption.invert = lit
	}

	/** Shows the button pressed. Called by the compositor when the pointer goes down on it. */
	public onPointerDown(): void {
		this.pressed = true
		this.pressListener?.()
		this.redraw()
	}

	/** Runs the action. Called by the compositor when the button is clicked. */
	public onClick(): void {
		this.action?.()
	}

	/** Ends the pressed look; to be called on every pointer-up, wherever it lands. */
	public release(): void {
		if (!this.pressed) return
		this.pressed = false
		this.redraw()
	}

	/** Draws the frame: one line normally, two while pressed. */
	private redraw(): void {
		this.fill(Layer.CLEAR)
		this.drawRect(0, 0, this.w, this.h, ColorPalette.ON)
		if (this.pressed) this.drawRect(1, 1, this.w - 2, this.h - 2, ColorPalette.ON)
		this.refresh(0, 0, this.w, this.h)
	}
}
