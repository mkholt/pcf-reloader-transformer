import { defineConfig } from 'vitest/config'

export default defineConfig({
	test: {
		include: ['tests/pcf.integration.ts'],
		environment: 'jsdom',
		environmentOptions: { jsdom: { resources: 'usable' } },
		hookTimeout: 120_000,
		testTimeout: 15_000
	}
})
