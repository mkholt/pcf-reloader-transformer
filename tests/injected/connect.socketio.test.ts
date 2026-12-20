import { once } from 'node:events'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { SocketIOConnection } from '../../src/injected/connect'
import * as logger from '../../src/injected/logger'

const log = vi.spyOn(logger, 'log').mockImplementation(() => {})

describe('sync integration (bs)', () => {
	let wsAddr: string
	let io: Server
	let connection: SocketIOConnection
	const reloader = { reloadComponent: vi.fn() }

	beforeEach(async () => {
		vi.clearAllMocks()
		const server = createServer()
		io = new Server(server, { path: '/browser-sync/socket.io' })
		io.of('/browser-sync')
		server.listen(0, '127.0.0.1')
		await once(server, 'listening')
		const addr = server.address()
		if (!addr || typeof addr === 'string') throw Error('Unexpected address: ' + addr)
		wsAddr = 'http://127.0.0.1:' + addr.port
		connection = new SocketIOConnection(wsAddr)
		connection.Connect(reloader)
		await vi.waitFor(() => expect(log).toHaveBeenCalledWith('BrowserSync connected'))
	})

	afterEach(async () => {
		await io.close()
	})

	it('can connect and disconnect', () => {
		expect(log).toHaveBeenCalledWith('Live reload enabled on ' + wsAddr + '/browser-sync')
		connection.Disconnect()
		expect(log).toHaveBeenCalledWith('Live reload disabled')
		expect(log).toHaveBeenCalledWith('BrowserSync disconnected')
	})

	it('calls reload', async () => {
		io.of('/browser-sync').emit('browser:reload')
		await vi.waitFor(() => expect(reloader.reloadComponent).toHaveBeenCalledOnce())
		expect(log).toHaveBeenCalledWith('Reload triggered')
		connection.Disconnect()
	})
})
