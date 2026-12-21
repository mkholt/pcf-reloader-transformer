import ts from 'typescript'
import transformer from '../src'
import * as logger from '../src/injected/logger'
import { readFile } from './utils/common'

const { data } = readFile('index.ts')
const original = ts.transpileModule(data, {}).outputText
const log = vi.spyOn(logger, 'log').mockImplementation(() => {})

function compile(args: string[], enabled?: boolean) {
	const argv = process.argv
	try {
		process.argv = [process.execPath, ...args]
		return ts.transpileModule(data, {
			transformers: { before: [transformer({ enabled, verbose: true })] }
		}).outputText
	} finally {
		process.argv = argv
	}
}

it.each([
	['/app/node_modules/.bin/pcf-scripts', 'start'],
	['/app/node_modules/pcf-scripts/bin/pcf-scripts.js', 'start', 'watch'],
	['C:\\app\\node_modules\\pcf-scripts\\bin\\pcf-scripts.js', 'start', '--pcfStartPath', 'custom.js']
])('activates for the PCF harness: %s %s', (...args) => {
	expect(compile(args)).toContain('SampleComponent_reloaded_')
})

it.each([
	[],
	['pcf-scripts'],
	['pcf-scripts', 'build', '--buildMode', 'development'],
	['pcf-scripts', 'build', '--buildMode', 'production'],
	['pcf-scripts', 'rebuild'],
	['pcf-scripts', 'start', 'skipBuild'],
	['not-pcf-scripts.js', 'start', 'watch'],
	['tsc', '--watch'],
	['tspc', 'start']
])('leaves non-harness compilation unchanged: %s %s', (...args) => {
	expect(compile(args)).toBe(original)
	expect(log).toHaveBeenLastCalledWith('PCF Reloader disabled, skipping transformation')
})

it('honors explicit overrides in both directions', () => {
	expect(compile(['pcf-scripts', 'start', 'watch'], false)).toBe(original)
	expect(compile(['tspc'], true)).toContain('SampleComponent_reloaded_')
})
