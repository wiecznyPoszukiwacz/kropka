/** Parses a #rrggbb hex color string into [r, g, b] components. */
export function parseHex(color: string): [number, number, number] {
	return [
		parseInt(color.slice(1, 3), 16),
		parseInt(color.slice(3, 5), 16),
		parseInt(color.slice(5, 7), 16),
	]
}

/** Converts [r, g, b] components into a #rrggbb hex string. */
export function toHex(r: number, g: number, b: number): string {
	return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')
}

/** Linearly blends two #rrggbb colors: t=0 returns colorA, t=1 returns colorB. */
export function blendColors(colorA: string, colorB: string, t: number): string {
	const [r1, g1, b1] = parseHex(colorA)
	const [r2, g2, b2] = parseHex(colorB)
	return toHex(
		Math.round(r1 + (r2 - r1) * t),
		Math.round(g1 + (g2 - g1) * t),
		Math.round(b1 + (b2 - b1) * t),
	)
}

/** Returns the smallest Rect that contains both a and b. */
export function unionRect(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
	const x = Math.min(a.x, b.x)
	const y = Math.min(a.y, b.y)
	const x2 = Math.max(a.x + a.w, b.x + b.w)
	const y2 = Math.max(a.y + a.h, b.y + b.h)
	return { x, y, w: x2 - x, h: y2 - y }
}
