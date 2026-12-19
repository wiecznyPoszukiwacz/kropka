import { defineConfig } from 'vitest/config'

/** Test configuration, kept apart from vite.config.mts because that one is rooted in demo/. */
export default defineConfig({
	test: {
		environment: 'happy-dom',
		include: ['test/**/*.test.mts'],
	},
})
