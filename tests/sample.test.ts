import fs from 'fs';
import path from 'path';
import ts from 'typescript';

import transformer from '../src/index';
import * as logger from '../src/injected/logger';
import { IPluginConfig } from '../src/pluginConfig';
import { readFile } from './utils/common';

const writeFileSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => {}).mockName("fs.writeFileSync")

const logSpy = vi.spyOn(logger, 'log').mockImplementation(() => {})
const compilerOptions = { target: ts.ScriptTarget.ES2015, module: ts.ModuleKind.ES2020 }

describe('Full sample compile', () => {
	beforeEach(() => {
		// Reset spies between transformations.
		vi.clearAllMocks()
	})

	test.each([
		'index',
		'events',
		'initialClass',
		'noConstructor',
		'noExport',
		'notMatching',
		'notMatchingImplements',
		'notMatchingImplementsNotTypeReference',
		'notMatchingImplementsWithoutTypes',
		'notMatchingImplementsWrongTypeCount',
		'patched',
		'reactControl',
		'renamedParameters',
	])('can handle full file (%s)', (f) => {
		const { data, filePath } = readFile(`${f}.ts`)

		const pluginOptions: IPluginConfig = {
			verbose: true
		}

		const output = ts.transpileModule(data, {
			fileName: filePath,
			compilerOptions,
			transformers: {
				before: [transformer({ ...pluginOptions, enabled: true })]
			}
		})

		if (['initialClass', 'patched'].includes(f) || f.startsWith('notMatching')) {
			const original = ts.transpileModule(data, { fileName: filePath, compilerOptions })
			expect(output.outputText).toBe(original.outputText)
			return
		}

		const js = output.outputText
		const control = f === 'reactControl' ? 'ReactControl' : 'StandardControl'
		expect(js).toContain(`export class SampleComponent extends _pcfReloadControl.${control}`)
		expect(js).toContain('const _pcfReloadCurrentScript = document.currentScript')
		expect(js).toContain('_pcfReloadLib.UpdateBuilder("SampleComponent",')
		const wrapped = js.match(/class (SampleComponent_reloaded_\w+)/)?.[1]
		expect(wrapped).toBeDefined()
		expect(js).toContain(`return new ${wrapped}`)
		expect(js).not.toContain(`export class ${wrapped}`)
	})


	it('can output to file', () => {
		const { data, filePath } = readFile(`index.ts`)

		const pluginOptions: IPluginConfig = { printGenerated: true }

		ts.transpileModule(data, {
			fileName: filePath,
			compilerOptions,
			transformers: {
				before: [transformer({ ...pluginOptions, enabled: true })]
			}
		})

		const np = path.resolve(path.dirname(filePath), 'index.generated.ts')
		expect(writeFileSpy).toHaveBeenCalledWith(np, expect.any(String))
	})

	it('can be verbose', () => {
		const { data, filePath } = readFile(`index.ts`)

		const pluginOptions: IPluginConfig = { verbose: true, printGenerated: true }

		ts.transpileModule(data, {
			fileName: filePath,
			compilerOptions,
			transformers: {
				before: [transformer({ ...pluginOptions, enabled: true })]
			}
		})

		const seps = filePath.replace(/\\/g, "/")
		const np = path.resolve(path.dirname(filePath), 'index.generated.ts')
		expect(logSpy).toHaveBeenCalledWith(`Found class: SampleComponent in ${seps}:3`)
		expect(logSpy).toHaveBeenCalledWith(`Generated file written to: ${np}`)
	})

	it('prints warning when skipping certain files', () => {
		const { data, filePath } = readFile(`patched.ts`)

		const pluginOptions: IPluginConfig = { verbose: true, printGenerated: true }

		ts.transpileModule(data, {
			fileName: filePath,
			compilerOptions,
			transformers: {
				before: [transformer({ ...pluginOptions, enabled: true })]
			}
		})

		const replaced = filePath.replace(/\\/g, "/")
		expect(logSpy).toHaveBeenCalledWith(`PCF Reloader already injected, skipping ${replaced}`)
		expect(writeFileSpy).toHaveBeenCalledTimes(0)
	})

	it.each([
		{ useBrowserSync: true, protocol: 'BrowserSync', address: 'http://localhost:8181', connectionLib: 'socketio', connectionName: 'SocketIOConnection' },
		{ useBrowserSync: false, protocol: 'WebSocket', address: 'ws://127.0.0.1:8181/ws', connectionLib: 'websocket', connectionName: 'WebSocketConnection' },
		{ useBrowserSync: undefined, protocol: 'BrowserSync', address: 'http://localhost:8181', connectionLib: 'socketio', connectionName: 'SocketIOConnection' }
	])('can force protocol ($useBrowserSync)', ({useBrowserSync, protocol, address, connectionLib, connectionName}) => {
		const { data, filePath } = readFile(`index.ts`)

		const pluginOptions: IPluginConfig = {
			verbose: true,
			useBrowserSync: useBrowserSync
		}

		const output = ts.transpileModule(data, {
			fileName: filePath,
			compilerOptions,
			transformers: {
				before: [transformer({ ...pluginOptions, enabled: true })]
			}
		})

		expect(output.outputText).toContain(`pcf-reloader-transformer/dist/injected/connect/${connectionLib}`)
		expect(output.outputText).toContain(`new _pcfReloadConnection.${connectionName}("${address}")`)

		const matcher = useBrowserSync === undefined
			? expect(logSpy)
			: expect(logSpy).not
		matcher.toHaveBeenCalledWith("Detected PCF Start version", expect.any(String))

		expect(logSpy).toHaveBeenCalledWith(`Using protocol: ${protocol}, binding to: ${address}`)
	})

	it.each([
		{ useBrowserSync: undefined, addressIn: 'http://some.tld:8181', protocol: 'BrowserSync', addressOut: 'http://some.tld:8181', connectionLib: 'socketio', connectionName: 'SocketIOConnection' },
		{ useBrowserSync: true, addressIn: 'http://some.tld:8181', protocol: 'BrowserSync', addressOut: 'http://some.tld:8181', connectionLib: 'socketio', connectionName: 'SocketIOConnection' },
		{ useBrowserSync: false, addressIn: 'ws://127.0.0.1/ws', protocol: 'WebSocket', addressOut: 'ws://127.0.0.1/ws', connectionLib: 'websocket', connectionName: 'WebSocketConnection' },
		{ useBrowserSync: undefined, addressIn: undefined, protocol: 'BrowserSync', addressOut: 'http://localhost:8181', connectionLib: 'socketio', connectionName: 'SocketIOConnection' }
	])('can override address ($useBrowserSync, $addressIn)', ({useBrowserSync, addressIn, protocol, addressOut, connectionLib, connectionName}) => {
		const { data, filePath } = readFile(`index.ts`)

		const pluginOptions: IPluginConfig = {
			verbose: true,
			useBrowserSync: useBrowserSync,
			wsAddress: addressIn
		}

		const output = ts.transpileModule(data, {
			fileName: filePath,
			compilerOptions,
			transformers: {
				before: [transformer({ ...pluginOptions, enabled: true })]
			}
		})

		expect(output.outputText).toContain(`pcf-reloader-transformer/dist/injected/connect/${connectionLib}`)
		expect(output.outputText).toContain(`new _pcfReloadConnection.${connectionName}("${addressOut}")`)
		expect(logSpy).toHaveBeenCalledWith(`Using protocol: ${protocol}, binding to: ${addressOut}`)
	})

	it.each([
		{ option: true, showButton: true },
		{ option: false, showButton: false },
		{ option: undefined, showButton: true }
	])('can toggle force reload button ($option -> $showButton)', ({option, showButton}) => {
		const { data, filePath } = readFile(`index.ts`)

		const pluginOptions: IPluginConfig = {
			verbose: true,
			showForceReload: option
		}

		const output = ts.transpileModule(data, {
			fileName: filePath,
			compilerOptions,
			transformers: {
				before: [transformer({ ...pluginOptions, enabled: true })]
			}
		})

		expect(output.outputText).toContain(`super("SampleComponent", connection, _pcfReloadCurrentScript, ${showButton})`)
	})

	it('can inject debugger calls', () => {
		const { data, filePath } = readFile(`index.ts`)
		const pluginOptions: IPluginConfig = {
			verbose: true,
			debug: true,
		}

		const output = ts.transpileModule(data, {
			fileName: filePath,
			compilerOptions,
			transformers: {
				before: [transformer({ ...pluginOptions, enabled: true })]
			}
		})

		expect(output.outputText.match(/debugger;/g)).toHaveLength(2)
	})
})
