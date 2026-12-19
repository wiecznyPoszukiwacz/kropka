import { Theme } from '../display/index.mjs'
import { FontRegistry } from './FontRegistry.mjs'
import type { UiThemeParams } from './types.mjs'

/** Theme for the layer-based UI: a display Theme extended with a FontRegistry.
 *  Accepted by DotDisplay.init() like any Theme, and by LayerCompositor, whose
 *  layers resolve their fonts from it. */
export class UiTheme extends Theme {

	/** Font registry with all named fonts available to layers.
	 *  Built-in fonts ('atari8x8', 'atariProp', '5x7') are always present.
	 *  Additional fonts can be added via UiThemeParams.fonts. */
	public readonly fontRegistry: FontRegistry

	/** Creates the theme and fills its font registry from the font-related params. */
	public constructor(params: UiThemeParams) {
		super(params)
		this.fontRegistry = new FontRegistry()
		if (params.fonts) {
			for (const [name, font] of Object.entries(params.fonts)) {
				this.fontRegistry.register(name, font)
			}
		}
		if (params.defaultFont) this.fontRegistry.setDefault(params.defaultFont)
		if (params.fontRoles) {
			for (const [role, fontName] of Object.entries(params.fontRoles)) {
				this.fontRegistry.setRole(role, fontName)
			}
		}
	}
}
