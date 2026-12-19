import { Layer, LayerContainer } from '../LayerCompositor/index.mjs'

/** Layer extended with 2D drawing primitives operating on the pixel buffer. */
export class DrawLayer extends Layer {

	public constructor(x: number, y: number, w: number, h: number, zIndex: number = 0, parent?: LayerContainer) {
		super(x, y, w, h, zIndex, parent)
	}

	/** Sets a single pixel; silently ignores out-of-bounds coordinates. */
	public setPixel(x: number, y: number, color: number): void {
		if (x < 0 || x >= this.w || y < 0 || y >= this.h) return
		this.data[y * this.w + x] = color
	}

	/** Returns the color at (x, y), or TRANSPARENT if out of bounds. */
	public getPixel(x: number, y: number): number {
		if (x < 0 || x >= this.w || y < 0 || y >= this.h) return Layer.TRANSPARENT
		return this.data[y * this.w + x]
	}

	/** Fills the entire layer with the given color. */
	public fill(color: number): void {
		this.data.fill(color)
	}

	/** Resets the entire layer to TRANSPARENT. */
	public clear(): void {
		this.data.fill(Layer.TRANSPARENT)
	}

	/** Draws a line from (x1, y1) to (x2, y2) using Bresenham's algorithm. */
	public drawLine(x1: number, y1: number, x2: number, y2: number, color: number): void {
		let dx = Math.abs(x2 - x1)
		let dy = Math.abs(y2 - y1)
		const sx = x1 < x2 ? 1 : -1
		const sy = y1 < y2 ? 1 : -1
		let err = dx - dy

		while (true) {
			this.setPixel(x1, y1, color)
			if (x1 === x2 && y1 === y2) break
			const e2 = 2 * err
			if (e2 > -dy) { err -= dy; x1 += sx }
			if (e2 < dx) { err += dx; y1 += sy }
		}
	}

	/** Draws a hollow rectangle with the given color. */
	public drawRect(x: number, y: number, w: number, h: number, color: number): void {
		for (let i = 0; i < w; i++) {
			this.setPixel(x + i, y, color)
			this.setPixel(x + i, y + h - 1, color)
		}
		for (let i = 1; i < h - 1; i++) {
			this.setPixel(x, y + i, color)
			this.setPixel(x + w - 1, y + i, color)
		}
	}

	/** Fills a rectangle with the given color. */
	public fillRect(x: number, y: number, w: number, h: number, color: number): void {
		for (let row = 0; row < h; row++) {
			for (let col = 0; col < w; col++) {
				this.setPixel(x + col, y + row, color)
			}
		}
	}

	/** Draws a circle outline using Bresenham's midpoint circle algorithm. */
	public drawCircle(cx: number, cy: number, r: number, color: number): void {
		let x = 0
		let y = r
		let d = 3 - 2 * r
		this.plotCircleOctants(cx, cy, x, y, color)
		while (y >= x) {
			x++
			d += d > 0 ? 4 * (x - --y) + 10 : 4 * x + 6
			this.plotCircleOctants(cx, cy, x, y, color)
		}
	}

	/** Fills a circle with the given color. */
	public fillCircle(cx: number, cy: number, r: number, color: number): void {
		for (let dy = -r; dy <= r; dy++) {
			const hw = Math.floor(Math.sqrt(r * r - dy * dy))
			for (let dx = -hw; dx <= hw; dx++) {
				this.setPixel(cx + dx, cy + dy, color)
			}
		}
	}

	/** Draws all 8 symmetric octant points for a circle. */
	private plotCircleOctants(cx: number, cy: number, x: number, y: number, color: number): void {
		this.setPixel(cx + x, cy + y, color); this.setPixel(cx - x, cy + y, color)
		this.setPixel(cx + x, cy - y, color); this.setPixel(cx - x, cy - y, color)
		this.setPixel(cx + y, cy + x, color); this.setPixel(cx - y, cy + x, color)
		this.setPixel(cx + y, cy - x, color); this.setPixel(cx - y, cy - x, color)
	}
}
