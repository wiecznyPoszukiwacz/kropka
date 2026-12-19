import { defineConfig } from 'vite'

/** Vite serves and builds the demo pages; the library itself has no build step yet. */
export default defineConfig({
	root: 'demo',
	// Relative asset paths, so the built pages work under any base path (e.g. GitHub Pages' /kropka/).
	base: './',
	build: {
		rollupOptions: {
			input: {
				main: 'demo/index.html',
				explain: 'demo/explain.html',
				life: 'demo/life.html',
				bfs: 'demo/bfs.html',
			},
		},
	},
})
