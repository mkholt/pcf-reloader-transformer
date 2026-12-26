// @vitest-environment jsdom
import { setImmediate } from 'node:timers/promises'
import { mock } from 'vitest-mock-extended'

import { Connection } from '../../src/injected/connect/connection'
import { StandardControl } from '../../src/injected/controls/standardControl'
import { findPuddleResources } from '../../src/injected/puddle'
import { errorSpy, getScriptTag, initMocks, queryScriptTag, scriptTag } from './control.base'

const path = '/%7B00123%7D/WebResources/cc_Example.Widget/bundle.js?rev=2#original'
const url = new URL(path, document.baseURI).href
const page = (refresh: unknown) => ({ ready: true, api: { v1: { resources: { refresh } } } })

function mount(script = scriptTag(path)) {
	const wrapped = { init: vi.fn(), updateView: vi.fn(), destroy: vi.fn(), getOutputs: () => ({ value: 'live' }) }
	vi.stubGlobal('pcfConstructors', { Widget: () => wrapped })
	const control = new StandardControl('Widget', mock<Connection>(), script, true)
	const { context, noc, state, container } = initMocks()
	control.init(context, noc, state, container)
	return { control, wrapped, container }
}

afterEach(() => {
	vi.unstubAllGlobals()
	vi.clearAllMocks()
	document.body.replaceChildren()
})

it('prefers the local API, then the nearest ready ancestor', () => {
	const parent = document.body.appendChild(document.createElement('iframe')).contentWindow!
	const child = parent.document.body.appendChild(parent.document.createElement('iframe')).contentWindow!
	const local = page(vi.fn())
	const ancestor = page(vi.fn())
	Object.assign(parent, { __puddle: ancestor })
	Object.assign(child, { __puddle: local })
	expect(findPuddleResources(child)).toBe(local.api.v1.resources)
	local.ready = false
	expect(findPuddleResources(child)).toBe(ancestor.api.v1.resources)
})

it('stops safely at a cross-origin frame', () => {
	const frame = document.body.appendChild(document.createElement('iframe')).contentWindow!
	Object.defineProperty(frame, 'parent', { get() { throw new DOMException('Cross-origin', 'SecurityError') } })
	expect(findPuddleResources(frame)).toBeUndefined()
})

it.each([undefined, { ready: false }, { ready: true }, page(null)])('keeps synchronous Fiddler reloads without a ready v1 API (%j)', puddle => {
	vi.stubGlobal('__puddle', puddle)
	const { control, wrapped } = mount()
	control.reloadComponent()
	expect(wrapped.destroy).toHaveBeenCalledOnce()
	expect(getScriptTag().src.startsWith(`${url}#`)).toBe(true)
})

it('does not attempt a refresh or destroy the instance for an invalid URL', () => {
	const refresh = vi.fn()
	vi.stubGlobal('__puddle', page(refresh))
	const { control, wrapped } = mount(scriptTag('https://['))
	control.reloadComponent()
	expect(refresh).not.toHaveBeenCalled()
	expect(wrapped.destroy).not.toHaveBeenCalled()
	expect(queryScriptTag()).toBeNull()
})

it('does not send a cross-origin script URL to Puddle', () => {
	const refresh = vi.fn()
	vi.stubGlobal('__puddle', page(refresh))
	const { control } = mount(scriptTag('https://example.org/bundle.js'))
	control.reloadComponent()
	expect(refresh).not.toHaveBeenCalled()
	expect(getScriptTag().src).toMatch(/^https:\/\/example\.org\/bundle\.js#\d+$/)
})

it('resolves Puddle’s relative src once and preserves the Fiddler path for a non-override', async () => {
	const script = scriptTag('')
	// A substituted script exposes the assigned URL through a shadow src property.
	Object.defineProperty(script, 'src', { value: 'bundle.js?rev=2#original' })
	Object.defineProperty(script, 'baseURI', { value: new URL('.', url).href })
	const { control } = mount(script)
	const refresh = vi.fn().mockResolvedValue({ status: 'not-overridden' })
	vi.stubGlobal('__puddle', page(refresh))
	control.reloadComponent()
	await setImmediate()
	expect(refresh.mock.calls).toEqual([[url]])
	expect(getScriptTag().src.startsWith(`${url}#`)).toBe(true)
})

it.each([
	['unavailable', () => Promise.resolve({ status: 'unavailable' })],
	['rejected', () => Promise.reject(new Error('Bridge closed'))],
	['thrown', () => { throw new Error('Frame detached') }],
	['unexpected', () => Promise.resolve({ status: 'unknown' })]
] as const)('keeps the running control and allows a later retry when refresh is %s', async (_reason, failure) => {
	const refresh = vi.fn().mockImplementationOnce(failure).mockResolvedValue({ status: 'refreshed' })
	vi.stubGlobal('__puddle', page(refresh))
	const { control, wrapped, container } = mount()
	control.reloadComponent()
	await setImmediate()
	expect(wrapped.destroy).not.toHaveBeenCalled()
	expect(control.getOutputs?.()).toEqual({ value: 'live' })
	expect(container.querySelector('[role="status"]')).toBeNull()
	expect(queryScriptTag()).toBeNull()
	expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Puddle'))
	control.reloadComponent()
	await setImmediate()
	expect(wrapped.destroy).toHaveBeenCalledOnce()
	expect(getScriptTag()).toBeDefined()
})

it('ignores a successful refresh superseded by a newer failed request', async () => {
	let finish!: () => void
	const refresh = vi.fn().mockReturnValueOnce(new Promise(resolve => {
		finish = () => resolve({ status: 'refreshed' })
	})).mockResolvedValue({ status: 'unavailable' })
	vi.stubGlobal('__puddle', page(refresh))
	const { control, wrapped } = mount()
	control.reloadComponent()
	control.reloadComponent()
	await setImmediate()
	finish()
	await setImmediate()
	expect(refresh).toHaveBeenCalledTimes(2)
	expect(wrapped.destroy).not.toHaveBeenCalled()
	expect(queryScriptTag()).toBeNull()
})

it('does not replace a control destroyed while a refresh was pending', async () => {
	vi.stubGlobal('__puddle', page(vi.fn().mockResolvedValue({ status: 'refreshed' })))
	const { control, wrapped } = mount()
	control.reloadComponent()
	control.destroy()
	await setImmediate()
	expect(wrapped.destroy).toHaveBeenCalledOnce()
	expect(queryScriptTag()).toBeNull()
})
