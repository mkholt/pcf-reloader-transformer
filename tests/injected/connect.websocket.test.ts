// @vitest-environment jsdom
import { Server } from 'mock-socket'
import { WebSocketConnection } from '../../src/injected/connect'
import * as logger from '../../src/injected/logger'

const log = vi.spyOn(logger, 'log').mockImplementation(() => {})

describe('sync integration (ws)', () => {
	const wsAddr = 'ws://localhost:8080'
	const reloader = { reloadComponent: vi.fn() }
	let server: Server
	let connection: WebSocketConnection

	beforeEach(async () => {
		vi.clearAllMocks()
		server = new Server(wsAddr)
		connection = new WebSocketConnection(wsAddr)
		connection.Connect(reloader)
		await vi.waitFor(() => expect(server.clients()).toHaveLength(1))
		expect(log).toHaveBeenCalledWith('Live reload enabled on ' + wsAddr)
	})

	afterEach(() => server.stop())

	it('can connect and disconnect', async () => {
		connection.Disconnect()
		await vi.waitFor(() => expect(server.clients()).toHaveLength(0))
		expect(log).toHaveBeenCalledWith('Live reload disabled')
	})

	it.each(['reload', 'refreshcss'])('calls reload on "%s"', async (message) => {
		server.emit('message', message)
		await vi.waitFor(() => expect(reloader.reloadComponent).toHaveBeenCalledOnce())
		expect(log).toHaveBeenCalledWith('Reload triggered')
		connection.Disconnect()
	})
})
