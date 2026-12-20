import {
	error,
	log,
} from '../../src/injected';

describe('Run-time console logger', () => {
	let messages: string[] = []
	const consoleSpy = vi.spyOn(console, 'log').mockImplementation((...m) => messages.push(m.join(' '))).mockName("console.log")
	const errorSpy = vi.spyOn(console, 'error').mockImplementation((...m) => messages.push(m.join(' '))).mockName("console.error")

	beforeAll(() => {
		vi.useFakeTimers()
			.setSystemTime(new Date('2022-01-01 01:02:03.456'))
	})

	afterAll(() => {
		vi.useRealTimers()
	})

	beforeEach(() => {
		vi.clearAllMocks()
		messages = []
	})

	it("writes a test message", () => {
		log("Test")

		expect(consoleSpy).toHaveBeenCalledWith("[01:02:03]", "[pcf-reloader]", "Test")
		expect(messages).toEqual(expect.arrayContaining(["[01:02:03] [pcf-reloader] Test"]))
	})

	it("supports multiple messages", () => {
		log("Test", "Multiple", "Messages")

		expect(consoleSpy).toHaveBeenCalledWith("[01:02:03]", "[pcf-reloader]", "Test", "Multiple", "Messages")
		expect(messages).toEqual(expect.arrayContaining(["[01:02:03] [pcf-reloader] Test Multiple Messages"]))
	})

	it("writes a test message to error", () => {
		error("Test")

		expect(errorSpy).toHaveBeenCalledWith("[01:02:03]", "[pcf-reloader]", "Test")
		expect(messages).toEqual(expect.arrayContaining(["[01:02:03] [pcf-reloader] Test"]))
	})

	it("supports multiple messages on errro", () => {
		error("Test", "Multiple", "Messages")

		expect(errorSpy).toHaveBeenCalledWith("[01:02:03]", "[pcf-reloader]", "Test", "Multiple", "Messages")
		expect(messages).toEqual(expect.arrayContaining(["[01:02:03] [pcf-reloader] Test Multiple Messages"]))
	})
})
