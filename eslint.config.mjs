import js from '@eslint/js'
import stylistic from '@stylistic/eslint-plugin'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
	// Examples have their own PCF-compatible ESLint. Samples include negative compiler fixtures.
	globalIgnores(['coverage/**', 'dist/**', 'examples/**', 'samples/**']),
	js.configs.recommended,
	{
		plugins: { '@stylistic': stylistic },
		rules: { '@stylistic/indent': ['error', 'tab', { SwitchCase: 0 }] }
	},
	{
		files: ['**/*.{mjs,cjs}'],
		languageOptions: { globals: globals.node }
	},
	{
		files: ['**/*.{ts,tsx,mts,cts}'],
		extends: [tseslint.configs.recommended],
		rules: { '@typescript-eslint/no-use-before-define': ['error', 'nofunc'] }
	}
)
