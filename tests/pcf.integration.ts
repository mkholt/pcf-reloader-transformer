import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fireEvent, within } from '@testing-library/dom'
import React from 'react'
import ReactDOM from 'react-dom'
import { Server } from 'socket.io'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { createReactHost } from './utils/reactHost'

// Serve the actual webpack bundles so document.currentScript and subsequent
// reloads work as in the browser. No connection to a live PCF tenant is needed.
declare const jsdom: {
	window: Window & { FluentUIReact: unknown }
	reconfigure(options: { url: string }): void
}
const bundles = new Map<string, string>()
const server = createServer((req, res) => {
	const bundle = bundles.get(req.url ?? '')
	res.writeHead(bundle ? 200 : 404, { 'Content-Type': 'application/javascript' })
	res.end(bundle)
})
const io = new Server(server, { path: '/browser-sync/socket.io', cors: { origin: window.location.origin } })
const browserSync = io.of('/browser-sync')

type Inputs = { value: { raw: string | null } }
type Outputs = { value?: string }
type Control = ComponentFramework.StandardControl<Inputs, Outputs> | ComponentFramework.ReactControl<Inputs, Outputs>
const controls = new Map<string, new () => Control>()

// Use the actual CLI for compilation, replacing only the external harness
// process. The test's Socket.IO server takes its place on an ephemeral port.
async function buildForHarness(project: string, address: string, watch: boolean) {
	const configPath = join(project, 'tsconfig.json')
	const original = readFileSync(configPath, 'utf8')
	const config = JSON.parse(original)
	config.compilerOptions.plugins[0].wsAddress = address
	writeFileSync(configPath, JSON.stringify(config))
	const cli = spawn(process.execPath, [
		'../node_modules/pcf-scripts/bin/pcf-scripts.js', 'start', ...(watch ? ['watch'] : []),
		'--pcfStartPath', '../test-harness.cjs'
	], { cwd: project, timeout: 45000, stdio: ['ignore', 'pipe', 'inherit'] })
	const closed = once(cli, 'close')
	try {
		for await (const line of createInterface({ input: cli.stdout })) {
			if (line === 'PCF harness ready') return
			console.log(line)
		}
		throw new Error(`PCF harness did not start in ${project}`)
	} finally {
		// Watch mode keeps webpack alive even after the harness exits.
		cli.kill()
		await closed
		writeFileSync(configPath, original)
	}
}

// Load the example's pinned browser build with the host's React instance.
// The transformer and its unit tests have no Fluent UI dependency.
function loadPlatformLibraries(cwd: string) {
	const consumer = createRequire(join(cwd, 'virtual/package.json'))
	const manifest = readFileSync(join(cwd, 'virtual/VirtualText/ControlManifest.Input.xml'), 'utf8')
	const xml = new DOMParser().parseFromString(manifest, 'application/xml')
	const version = (name: string) => xml.querySelector(`platform-library[name="${name}"]`)?.getAttribute('version')
	expect(React.version).toBe(version('React'))
	expect(ReactDOM.version).toBe(version('React'))
	expect(consumer('react/package.json').version).toBe(version('React'))
	expect(consumer('react-dom/package.json').version).toBe(version('React'))
	const fluent = consumer.resolve('@fluentui/react/package.json')
	expect(consumer(fluent).version).toBe(version('Fluent'))
	Object.assign(jsdom.window, { React, ReactDOM, Reactv16: React })
	const script = document.createElement('script')
	script.textContent = readFileSync(join(dirname(fluent), 'dist/fluentui-react.umd.js'), 'utf8')
	document.head.appendChild(script)
	expect(jsdom.window.FluentUIReact).toBeDefined()
	Object.assign(jsdom.window, { FluentUIReactv81211: jsdom.window.FluentUIReact })
}

beforeAll(async () => {
	server.listen(0, '127.0.0.1')
	await once(server, 'listening')
	const addr = server.address()
	if (!addr || typeof addr === 'string') throw Error('Unable to start test server')
	const address = `http://127.0.0.1:${addr.port}`
	jsdom.reconfigure({ url: `${address}/main.aspx` })
	const cwd = process.env.PCF_PROJECTS
	if (!cwd) throw Error('Run via npm run test:pcf')
	writeFileSync(join(cwd, 'test-harness.cjs'), "console.log('PCF harness ready')")
	Object.assign(jsdom.window, {
		ComponentFramework: { registerControl: controls.set.bind(controls) }
	})
	for (const [project, name] of [['standard', 'StandardText'], ['virtual', 'VirtualText']]) {
		await buildForHarness(join(cwd, project), address, project === 'virtual')
		const bundle = readFileSync(join(cwd, project, 'out/controls', name, 'bundle.js'), 'utf8')
		expect(bundle).toContain(`${name}_reloaded_`)
		if (project === 'virtual') {
			expect(bundle).toContain('Reactv16')
			expect(bundle).toContain('FluentUIReactv81211')
			loadPlatformLibraries(cwd)
		} else {
			expect(bundle).not.toMatch(/Reactv16|FluentUIReact|react-dom|@fluentui/)
		}
		bundles.set(`/${name}.js`, bundle)
		const script = document.createElement('script')
		script.src = `${address}/${name}.js`
		const loaded = once(script, 'load')
		document.head.appendChild(script)
		await loaded
		expect(controls.has(`ReloadExamples.${name}`)).toBe(true)
	}
})

afterAll(async () => { await io.close() })

function mount(name: string, initial: string | null) {
	const Control = controls.get(`ReloadExamples.${name}`)!
	const control = new Control()
	const container = document.body.appendChild(document.createElement('div'))
	const host = name === 'VirtualText' ? createReactHost(container) : undefined
	const onEdit = vi.fn()
	const context = {
		parameters: { value: { raw: initial } },
		mode: { isControlDisabled: false }, events: { onEdit }
	} as unknown as ComponentFramework.Context<Inputs>
	const render = () => {
		const view = control.updateView(context)
		if (host) {
			if (!React.isValidElement(view)) throw Error('Virtual control did not return a React element')
			host.render(view)
		}
	}
	// Simulate the host accepting the bound output and issuing an updateView.
	const notify = vi.fn(() => {
		context.parameters.value.raw = control.getOutputs?.().value ?? null
		render()
	})
	if (host) control.init(context, notify, {})
	else control.init(context, notify, {}, container)
	render()
	return {
		container, context, notify, onEdit, render,
		input: () => container.querySelector('input')!,
		destroy() {
			control.destroy()
			host?.unmount()
			container.remove()
		}
	}
}

it.each(['StandardText', 'VirtualText'])('waits for Puddle before replacing the running %s bundle', async name => {
	const url = `/${name}.js`
	const original = bundles.get(url)!
	const instance = mount(name, 'initial')
	const previous = instance.input()
	let confirm!: () => void
	const refresh = vi.fn(() => new Promise(resolve => {
		confirm = () => resolve({ status: 'refreshed' })
	}))
	Object.assign(jsdom.window, { __puddle: { ready: true, api: { v1: { resources: { refresh } } } } })
	try {
		// No replacement is available until the simulated disk read finishes.
		bundles.delete(url)
		if (name === 'StandardText') {
			await vi.waitFor(() => expect(browserSync.sockets.size).toBe(1))
			browserSync.emit('browser:reload')
		} else {
			fireEvent.click(within(instance.container).getByTitle('Refresh component'))
		}
		await vi.waitFor(() => expect(refresh).toHaveBeenCalledWith(new URL(url, document.baseURI).href))
		expect(instance.input()).toBe(previous)
		expect(document.querySelector('[data-testid="reloader-script"]')).toBeNull()
		fireEvent.input(previous, { target: { value: 'edited during refresh' } })
		bundles.set(url, original)
		confirm()
		await vi.waitFor(() => {
			expect(instance.input()).not.toBe(previous)
			expect(instance.input()?.value).toBe('edited during refresh')
		})
	} finally {
		Reflect.deleteProperty(jsdom.window, '__puddle')
		bundles.set(url, original)
		instance.destroy()
	}
	await vi.waitFor(() => expect(browserSync.sockets.size).toBe(0))
})

it('still loads a non-overridden bundle when Puddle cannot refresh a different control', async () => {
	const standard = mount('StandardText', 'Puddle')
	const virtual = mount('VirtualText', 'Fiddler')
	const previous = [standard.input(), virtual.input()]
	const refresh = vi.fn(async (url: string) => ({
		status: new URL(url).pathname === '/StandardText.js' ? 'unavailable' : 'not-overridden'
	}))
	Object.assign(jsdom.window, { __puddle: { ready: true, api: { v1: { resources: { refresh } } } } })
	try {
		await vi.waitFor(() => expect(browserSync.sockets.size).toBe(2))
		browserSync.emit('browser:reload')
		await vi.waitFor(() => {
			expect(refresh).toHaveBeenCalledTimes(2)
			expect(virtual.input()).not.toBe(previous[1])
			expect(virtual.input()?.value).toBe('Fiddler')
		})
		expect(standard.input()).toBe(previous[0])
		fireEvent.input(standard.input(), { target: { value: 'still active' } })
		expect(standard.context.parameters.value.raw).toBe('still active')
	} finally {
		Reflect.deleteProperty(jsdom.window, '__puddle')
		standard.destroy()
		virtual.destroy()
	}
	await vi.waitFor(() => expect(browserSync.sockets.size).toBe(0))
})

it('reloads multiple controls over BrowserSync without mixing their bound values', async () => {
	const instances = [mount('StandardText', null), mount('StandardText', 'second'), mount('VirtualText', 'third')]
	try {
		await vi.waitFor(() => expect(browserSync.sockets.size).toBe(3), { timeout: 5000 })
		const previous = instances.map(instance => instance.input())
		expect(previous.map(input => input.value)).toEqual(['', 'second', 'third'])
		instances.forEach((instance, i) => {
			fireEvent.input(instance.input(), { target: { value: `edited ${i}` } })
			expect(instance.notify).toHaveBeenCalledOnce()
			expect(instance.onEdit).toHaveBeenCalledOnce()
			expect(instance.context.parameters.value.raw).toBe(`edited ${i}`)
		})
		browserSync.emit('browser:reload')
		await vi.waitFor(() => instances.forEach((instance, i) => {
			expect(instance.input()).not.toBe(previous[i])
			expect(instance.input()?.value).toBe(`edited ${i}`)
		}), { timeout: 5000 })
		for (const instance of instances) {
			fireEvent.input(instance.input(), { target: { value: 'after reload' } })
			expect(instance.context.parameters.value.raw).toBe('after reload')
			expect(instance.onEdit).toHaveBeenCalledTimes(2)
			instance.context.mode.isControlDisabled = true
			instance.render()
			expect(instance.input().disabled).toBe(true)
		}
	} finally {
		instances.forEach(instance => instance.destroy())
	}
	await vi.waitFor(() => expect(browserSync.sockets.size).toBe(0))
	expect(document.querySelector('[data-testid="reloader-script"]')).toBeNull()
})

it('renders the same native refresh button and spinner for standard and virtual controls', async () => {
	const instances = [mount('StandardText', ''), mount('VirtualText', '')]
	try {
		const [standard, virtual] = instances.map(({ container }) =>
			within(container).getByRole('button', { name: 'Refresh component' }))
		expect(standard.outerHTML).toBe(virtual.outerHTML)
		expect(standard.getAttribute('type')).toBe('button')
		expect(standard.querySelector('svg')).not.toBeNull()

		fireEvent.click(standard)
		fireEvent.click(virtual)
		const [standardStatus, virtualStatus] = instances.map(({ container }) => within(container).getByRole('status'))
		expect(standardStatus.outerHTML).toBe(virtualStatus.outerHTML)
		expect(standardStatus.textContent).toBe('Reloading...')
		expect(standardStatus.querySelector('.reloader-spinner')).not.toBeNull()
		await vi.waitFor(() => instances.forEach(instance => {
			expect(within(instance.container).queryByRole('status')).toBeNull()
			expect(instance.input()).not.toBeNull()
		}))
	} finally {
		instances.forEach(instance => instance.destroy())
	}
})

it('renders identical errors and retry buttons apart from the control name', async () => {
	const names = ['StandardText', 'VirtualText']
	const instances = names.map(name => mount(name, ''))
	const originals = new Map(bundles)
	try {
		bundles.clear()
		for (const { container } of instances) fireEvent.click(within(container).getByTitle('Refresh component'))
		const alerts = await Promise.all(instances.map(({ container }) => within(container).findByRole('alert')))
		const markup = alerts.map((alert, i) => {
			expect(alert.textContent).toContain(names[i])
			expect(within(alert).getByRole('button', { name: 'Try again' }).getAttribute('type')).toBe('button')
			return alert.outerHTML.replace(names[i], 'Control')
		})
		expect(markup[0]).toBe(markup[1])
	} finally {
		for (const [url, bundle] of originals) bundles.set(url, bundle)
		instances.forEach(instance => instance.destroy())
	}
})

it.each(['StandardText', 'VirtualText'])('recovers %s from a missing bundle on manual reload', async name => {
	const instance = mount(name, 'keep me')
	const url = `/${name}.js`
	const original = bundles.get(url)!
	const previous = controls.get(`ReloadExamples.${name}`)
	try {
		// Simulate a failed build, then a successful rebuild before retrying.
		bundles.delete(url)
		fireEvent.click(within(instance.container).getByTitle('Refresh component'))
		const retry = await within(instance.container).findByText('Try again')
		bundles.set(url, original)
		fireEvent.click(retry)
		await vi.waitFor(() => expect(instance.input()?.value).toBe('keep me'))
		expect(controls.get(`ReloadExamples.${name}`)).not.toBe(previous)
		expect(instance.notify).not.toHaveBeenCalled()
	} finally {
		bundles.set(url, original)
		instance.destroy()
	}
})
