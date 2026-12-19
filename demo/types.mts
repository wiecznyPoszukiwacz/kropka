/** Names of the layers shown in the "layers" scene of the explainer page, bottom to top. */
export type LayerName = 'background' | 'text' | 'window' | 'cursor'

/** Scenes of the explainer page; also the accepted values of the `?scene=` URL parameter. */
export type SceneName = 'buffer' | 'layers' | 'refresh'
