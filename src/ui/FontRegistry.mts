import type { BitmapFont } from './types.mjs'
import { ATARI_8X8_FONT } from './fonts/fontAtari8x8.mjs'
import { ATARI_PROP_FONT } from './fonts/fontAtariProp.mjs'
import { FONT_5X7 } from './fonts/font5x7.mjs'

/** Names of the built-in fonts automatically registered in every FontRegistry. */
export const BUILTIN_FONT_NAMES = {
	ATARI_8X8: 'atari8x8',
	ATARI_PROP: 'atariProp',
	FONT_5X7: '5x7',
} as const

/** Registry of named bitmap fonts — analogous to ColorPalette for fonts.
 *  All three built-in fonts are registered automatically by name.
 *  Users refer to fonts by name or by semantic role instead of importing font objects.
 *
 *  Semantic roles let the theme declare font intent independently from the concrete font:
 *    SYSTEM  — general-purpose fallback used across the UI
 *    TEXT    — body text in content layers (e.g. TextLayer)
 *    TITLE   — window/panel title bars (e.g. DecorationLayer)
 *    LABEL   — compact UI labels, tooltips, status bars
 *    MONO    — fixed-width code or data display
 *
 *  Layers use `resolveForRoles()` to walk a priority list of roles and fall back to
 *  the default font when none of the roles is configured. */
export class FontRegistry {

	// ── Semantic role constants ───────────────────────────────────────────────

	/** Role for the general-purpose system / fallback font. */
	public static readonly SYSTEM: string = 'system'

	/** Role for body text in content layers (TextLayer default). */
	public static readonly TEXT: string = 'text'

	/** Role for window and panel title bars (DecorationLayer default). */
	public static readonly TITLE: string = 'title'

	/** Role for compact UI labels, tooltips, and status bars. */
	public static readonly LABEL: string = 'label'

	/** Role for fixed-width code or data display. */
	public static readonly MONO: string = 'mono'

	// ── Internal state ────────────────────────────────────────────────────────

	private readonly fonts: Map<string, BitmapFont> = new Map()
	private readonly roles: Map<string, string> = new Map()  // role → font name
	private _defaultName: string | null = null

	public constructor() {
		this.fonts.set(BUILTIN_FONT_NAMES.ATARI_8X8,  ATARI_8X8_FONT)
		this.fonts.set(BUILTIN_FONT_NAMES.ATARI_PROP, ATARI_PROP_FONT)
		this.fonts.set(BUILTIN_FONT_NAMES.FONT_5X7,   FONT_5X7)
	}

	// ── Font registration ─────────────────────────────────────────────────────

	/** Registers a named font.
	 *  Pass `isDefault = true` to make it the fallback when no font name is specified. */
	public register(name: string, font: BitmapFont, isDefault: boolean = false): this {
		this.fonts.set(name, font)
		if (isDefault) this._defaultName = name
		return this
	}

	/** Returns the font for the given name.  Throws if not registered. */
	public get(name: string): BitmapFont {
		const font = this.fonts.get(name)
		if (!font) throw new Error(`FontRegistry: unknown font '${name}'`)
		return font
	}

	/** Returns the font for the given name, or undefined if not registered. */
	public tryGet(name: string): BitmapFont | undefined {
		return this.fonts.get(name)
	}

	/** Returns true if a font with the given name is registered. */
	public has(name: string): boolean {
		return this.fonts.has(name)
	}

	// ── Default font ──────────────────────────────────────────────────────────

	/** Returns the default font, or null if none has been designated. */
	public getDefault(): BitmapFont | null {
		return this._defaultName ? (this.fonts.get(this._defaultName) ?? null) : null
	}

	/** Returns the name of the default font, or null if none has been set. */
	public getDefaultName(): string | null {
		return this._defaultName
	}

	/** Sets the default font by name.  Throws if the name is not registered. */
	public setDefault(name: string): void {
		if (!this.fonts.has(name)) throw new Error(`FontRegistry: cannot set default — unknown font '${name}'`)
		this._defaultName = name
	}

	// ── Semantic roles ────────────────────────────────────────────────────────

	/** Maps a semantic role to a registered font name.
	 *  Use the static role constants (SYSTEM, TEXT, TITLE, LABEL, MONO) or a custom string.
	 *  Throws if the font name is not registered. */
	public setRole(role: string, fontName: string): this {
		if (!this.fonts.has(fontName)) throw new Error(`FontRegistry: cannot assign role '${role}' — unknown font '${fontName}'`)
		this.roles.set(role, fontName)
		return this
	}

	/** Returns the font mapped to the given role, or null if the role is not configured. */
	public getByRole(role: string): BitmapFont | null {
		const name = this.roles.get(role)
		return name ? (this.fonts.get(name) ?? null) : null
	}

	/** Resolves the first available font from a priority list of roles,
	 *  then falls back to the default font.  Returns null only if nothing is configured.
	 *
	 *  Typical call from a layer:
	 *    `registry.resolveForRoles(FontRegistry.TEXT, FontRegistry.SYSTEM)` */
	public resolveForRoles(...roles: string[]): BitmapFont | null {
		for (const role of roles) {
			const font = this.getByRole(role)
			if (font) return font
		}
		return this.getDefault()
	}
}
