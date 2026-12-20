describe('version to protocol mapping', () => {
	beforeEach(() => {
		vi.resetModules()
	})

	it.each([
		{ version: undefined, protocol: "WebSocket" },
		{ version: "0.1", protocol: "WebSocket" },
		{ version: "0.1.51", protocol: "WebSocket" },
		{ version: "0.2.59", protocol: "WebSocket" },
		{ version: "1.0.6", protocol: "WebSocket" },
		{ version: "1.3.3", protocol: "WebSocket" },
		{ version: "1.9.4", protocol: "WebSocket" },
		{ version: "1.11.2", protocol: "WebSocket" },
		{ version: "1.11.3", protocol: "BrowserSync" },
		{ version: "1.12.2", protocol: "BrowserSync" },
		{ version: "1.13.4", protocol: "BrowserSync" },
		{ version: "1.14.2", protocol: "BrowserSync" }
	])('returns the right protocol ($version -> $protocol)', async ({ version, protocol }) => {
		vi.doMock('../src/injected/logger', () => ({ log: vi.fn().mockName("logger.log") }))
		vi.doMock('pcf-start/package.json', () => ({ version }))

		const p = await import("../src/protocol")
		const l = await import("../src/injected/logger")
		
		const proto = p.getProtocol({ verbose: true })
		expect(proto).toBe(protocol)
		if (!version)
			expect(l.log).toHaveBeenCalledWith("Could not detect PCF Start version")
		else
			expect(l.log).toHaveBeenCalledWith("Detected PCF Start version", version)
	})

	it.each([
		{ useBrowserSync: true, protocol: "BrowserSync" },
		{ useBrowserSync: false, protocol: "WebSocket" }
	])('can override the version ($useBrowserSync -> $protocol)', async ({ useBrowserSync, protocol }) => {
		vi.doMock('../src/injected/logger', () => ({ log: vi.fn().mockName("logger.log") }))
		vi.doMock('pcf-start/package.json', () => ({}))

		const p = await import("../src/protocol")
		const l = await import("../src/injected/logger")
		
		const proto = p.getProtocol({ verbose: true, useBrowserSync: useBrowserSync })
		expect(proto).toBe(protocol)
		expect(l.log).not.toHaveBeenCalled()
	})
})