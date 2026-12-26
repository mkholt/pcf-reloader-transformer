/**
 * @vitest-environment jsdom
 */

import {
	mock,
	mockClear,
} from 'vitest-mock-extended';

import {
	GetBuilder,
	UpdateBuilder,
} from '../../src/injected/builder';
import * as logger from '../../src/injected/logger';

const logSpy = vi.spyOn(logger, 'log').mockImplementation(() => {}).mockName('log')

describe("Builder function", () => {
	type Constructors = Record<string, (() => ComponentFramework.StandardControl<unknown, unknown>) | undefined>
	const getConstructors = vi.fn<() => Constructors | undefined>()
	const setConstructors = vi.fn<(value: Constructors) => void>()

	const component = mock<ComponentFramework.StandardControl<unknown, unknown>>({
		init: vi.fn(),
		updateView: vi.fn()
	})
	const builder = vi.fn().mockName("COMPONENT_BUILDER")

	beforeAll(() => {
		Object.defineProperty(global.window, "pcfConstructors", {
			configurable: true,
			get: getConstructors,
			set: setConstructors
		})

		getConstructors.mockReturnValue({
			"COMPONENT_NAME": builder
		})
	})

	afterEach(() => {
		mockClear(component)
		vi.clearAllMocks()
	})

	it('stores builder function in window', () => {
		// Given
		getConstructors.mockReturnValueOnce(undefined)
		const builder = vi.fn().mockName("builder")

		// When
		UpdateBuilder("<component>", builder)

		// Then
		expect(setConstructors).toHaveBeenCalledWith({ "<component>": builder })
		expect(logSpy).toHaveBeenCalledWith("Updating builder function for <component>")
	})

	it('overwrites the existing function', () => {
		// Given
		const oldBuilder = vi.fn().mockName("oldBuilder")
		getConstructors.mockReturnValueOnce({ "<component>": oldBuilder })

		// When
		UpdateBuilder("<component>", builder)

		// Then
		expect(setConstructors).toHaveBeenCalledWith({ "<component>": builder })
		expect(logSpy).toHaveBeenCalledWith("Updating builder function for <component>")
	})

	it('can retrieve a builder function', () => {
		// Given
		const mockBuilder = vi.fn().mockName("builder")
		getConstructors.mockReturnValueOnce({ "<component>": mockBuilder})

		// When
		const builder = GetBuilder("<component>")

		// Then
		expect(builder).toBe(mockBuilder)
	})

	it('can handle multiple components', () => {
		// Given
		const mockBuilder = vi.fn().mockName("builder")
		getConstructors.mockReturnValueOnce({
			"<component>": mockBuilder,
			"WRONG": vi.fn().mockName("WRONG_BUILDER")
		})

		// When
		const builder = GetBuilder("<component>")

		// Then
		expect(builder).toBe(mockBuilder)
	})

	it('can handle no components', () => {
		// Given
		getConstructors.mockReturnValueOnce(undefined)

		// When
		const builder = GetBuilder("<component>")

		// Then
		expect(builder).toBeUndefined()
	})
})