/**
 * @vitest-environment jsdom
 */

import { mock } from 'vitest-mock-extended';

import {
	fireEvent,
	getByTestId,
	queryByTestId,
} from '@testing-library/dom';

import { GetBuilder } from '../../src/injected';
import { SocketIOConnection } from '../../src/injected/connect/socketio';
import { StandardControl } from '../../src/injected/controls';
import {
	errorSpy,
	getScriptTag,
	initBaseMocks,
	initMocks,
	logSpy,
	queryScriptTag,
	scriptTag,
} from './control.base';

vi.mock('../../src/injected/builder', () => ({
	UpdateBuilder: vi.fn().mockName("UpdateBuilder"),
	GetBuilder: vi.fn().mockName("GetBuilder")
}))

describe('Standard Wrapper class', () => {
	const getBuilderMock = vi.mocked(GetBuilder)
	const connectionMock = mock<SocketIOConnection>()

	const mockWrapped = () => {
		const wrapped = mock<ComponentFramework.StandardControl<unknown, unknown>>();
		getBuilderMock.mockReturnValue(() => wrapped)
	
		return wrapped
	}

	afterEach(() => {
		vi.clearAllMocks()
		vi.useRealTimers()
		document.body.innerHTML = ''
	})

	it('calls the builder on construction', () => {
		// Given
		const currentScript = scriptTag()

		// When
		new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		// Then
		expect(GetBuilder).toHaveBeenCalledWith("COMPONENT_NAME")
	})

	it('calls connect and init', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()

		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)
		const {context, noc, state, container} = initMocks()

		// When
		reloader.init(context, noc, state, container)

		// Then
		expect(connectionMock.Connect).toHaveBeenCalledWith(reloader)
		expect(wrapped.init).toHaveBeenCalledWith(context, noc, state, expect.any(HTMLElement))
		const [, , , containerWrapper] = wrapped.init.mock.calls[0]
		expect(getByTestId(container, "component-container")).toBe(containerWrapper)
	})

	it('does not wrap undefined container', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)
		const {context, noc, state} = initBaseMocks()

		// When
		reloader.init(context, noc, state)

		// Then
		expect(connectionMock.Connect).toHaveBeenCalledWith(reloader)
		expect(wrapped.init).toHaveBeenCalledWith(context, noc, state)
	})

	it('calls updateView', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const context = mock<ComponentFramework.Context<unknown>>()

		// When
		reloader.updateView(context)

		// Then
		expect(wrapped.updateView).toHaveBeenCalledWith(context)
	})

	it('forwards bound outputs from the active instance across reloads', () => {
		const first = mockWrapped()
		first.getOutputs = () => ({ value: 'first' })
		const reloader = new StandardControl('COMPONENT_NAME', connectionMock, scriptTag(), true)
		const {context, noc, state, container} = initMocks()
		reloader.init(context, noc, state, container)
		expect(reloader.getOutputs?.()).toEqual({ value: 'first' })

		reloader.reloadComponent()
		expect(reloader.getOutputs).toBeUndefined()
		const next = mockWrapped()
		next.getOutputs = () => ({ value: 'next' })
		fireEvent.load(getScriptTag())
		expect(reloader.getOutputs?.()).toEqual({ value: 'next' })
		expect(queryByTestId(container, 'reloading-container')).toBeNull()
	})

	it('ignores a pending reload after PCF destroys the control', () => {
		const wrapped = mockWrapped()
		const reloader = new StandardControl('COMPONENT_NAME', connectionMock, scriptTag(), true)
		const {context, noc, state, container} = initMocks()
		reloader.init(context, noc, state, container)
		reloader.reloadComponent()
		const pending = getScriptTag()
		reloader.destroy()
		fireEvent.load(pending)
		expect(queryScriptTag()).toBeNull()
		expect(wrapped.destroy).toHaveBeenCalledOnce()
		expect(GetBuilder).toHaveBeenCalledOnce()
	})

	it('calls disconnect and destroy', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		// When
		reloader.destroy()

		// Then
		expect(wrapped.destroy).toHaveBeenCalled()
	})

	it('can reload the component', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const {context, noc, state, container} = initMocks()
		reloader.init(context, noc, state, container)

		vi.useFakeTimers().setSystemTime(999999999)

		// When
		reloader.reloadComponent()

		// Then
		expect(wrapped.destroy).toHaveBeenCalled()
		expect(getByTestId(document.body, "reloading-container").textContent).toContain("Reloading...")

		const newScriptTag = getScriptTag()
		expect(newScriptTag.src).toBe(currentScript.src + "#999999999")
	})

	it('will replace the tag on each reload', () => {
		// Given
		const currentScript = scriptTag()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const {context, noc, state, container} = initMocks()
		reloader.init(context, noc, state, container)

		// When
		vi.useFakeTimers().setSystemTime(1000)
		reloader.reloadComponent()
		const newScriptTag = getScriptTag()
		expect(newScriptTag.src).toBe(currentScript.src + "#1000")

		vi.setSystemTime(2000)
		reloader.reloadComponent()

		// Then
		const finalScriptTag = getScriptTag()
		expect(finalScriptTag.src).toBe(currentScript.src + "#2000")
	})

	it('will initialize on onLoad', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const {context, noc, state, container} = initMocks()
		reloader.init(context, noc, state, container)

		const newContext = mock<ComponentFramework.Context<unknown>>()
		reloader.updateView(newContext)
		reloader.reloadComponent()

		const newWrapped = mock<ComponentFramework.StandardControl<unknown, unknown>>()
		getBuilderMock.mockReturnValueOnce(() => newWrapped)

		const newScriptTag = getScriptTag()

		// When
		fireEvent(newScriptTag, new Event("load"))

		// Then
		expect(GetBuilder).toHaveBeenCalledTimes(2)
		expect(newWrapped.init).toHaveBeenCalledWith(newContext, noc, state, expect.any(HTMLElement))
		expect(newWrapped.updateView).toHaveBeenCalledWith(newContext)
		expect(logSpy).toHaveBeenCalledWith(`Replacing wrapped instance of COMPONENT_NAME`)

		const [, , , containerWrapper] = wrapped.init.mock.calls[0]
		expect(getByTestId(container, "component-container")).toBe(containerWrapper)
	})

	it('allows manual reload on error', async () => {
		// Given
		const currentScript = scriptTag()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const {context, noc, state, container} = initMocks()
		reloader.init(context, noc, state, container)
		vi.useFakeTimers().setSystemTime(1000)

		reloader.reloadComponent()

		const newScriptTag = getScriptTag()
		vi.setSystemTime(2000)

		// When
		fireEvent(newScriptTag, new Event("error"))

		// Then
		expect(newScriptTag.src).toBe(currentScript.src + "#1000")

		expect(logSpy).not.toHaveBeenCalledWith(`Replacing wrapped instance of COMPONENT_NAME`)
		expect(errorSpy).toHaveBeenCalledWith("An error occurred loading the COMPONENT_NAME component:", undefined)

		const errorContainer = getByTestId(container, 'error-container')
		expect(errorContainer.textContent).toContain("An error occurred loading the component COMPONENT_NAME - see console for details")
		
		const button = getByTestId(errorContainer, 'error-button-retry')
		expect(button.textContent).toContain('Try again')

		fireEvent.click(button)

		const finalScriptTag = getScriptTag()
		expect(finalScriptTag.src).toBe(currentScript.src + "#2000")
	})

	it('does not allow manual reload if no container', () => {
		// Given
		const currentScript = scriptTag()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		vi.useFakeTimers().setSystemTime(1000)

		reloader.reloadComponent()

		const newScriptTag = getScriptTag()
		vi.setSystemTime(2000)

		// When
		fireEvent(newScriptTag, new Event("error"))

		// Then
		expect(newScriptTag.src).toBe(currentScript.src + "#1000")
		expect(errorSpy).toHaveBeenCalledWith("An error occurred loading the COMPONENT_NAME component:", undefined)
		expect(queryByTestId(document.body, 'error-container')).toBeNull()
	})

	it('allows manual reload on button', () => {
		// Given
		const currentScript = scriptTag()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const {context, noc, state, container} = initMocks()
		reloader.init(context, noc, state, container)

		vi.useFakeTimers().setSystemTime(1000)
		const reloadButton = getByTestId(container, "reload-button-button")
		
		// When
		fireEvent.click(reloadButton)

		// Then
		const newScriptTag = getScriptTag()
		expect(newScriptTag.src).toBe(currentScript.src + "#1000")
	})

	it('does not render button if show force reload is false', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, false)

		const {context, noc, state, container} = initMocks()

		// When
		reloader.init(context, noc, state, container)

		// Then
		const reloadButton = queryByTestId(container, "reload-button-button")
		expect(reloadButton).toBeNull()
		expect(wrapped.init).toHaveBeenCalledWith(context, noc, state, container)
	})

	it('aborts if reloading without init', () => {
		// Given
		const currentScript = scriptTag()
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		reloader.reloadComponent()

		const newWrapped = mock<ComponentFramework.StandardControl<unknown, unknown>>()
		getBuilderMock.mockReturnValueOnce(() => newWrapped)

		const newScriptTag = getScriptTag()

		// When
		const event = new Event("load")
		newScriptTag.dispatchEvent(event)		

		// Then
		expect(GetBuilder).toHaveBeenCalledTimes(2)
		expect(newWrapped.init).not.toHaveBeenCalled()
		expect(newWrapped.updateView).not.toHaveBeenCalled()
		expect(logSpy).toHaveBeenCalledWith(`Replacing wrapped instance of COMPONENT_NAME`)
	})

	it('aborts reload without url', () => {
		// Given
		const currentScript = scriptTag("")
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		// When
		reloader.reloadComponent()

		// Then
		expect(GetBuilder).toHaveBeenCalledTimes(1)
		expect(queryScriptTag()).toBeNull()
	})

	it('aborts reload if script tag is not actual script', () => {
		// Given
		const scriptWrapper = document.createElement("div")
		const scriptTag = document.createElementNS("http://www.w3.org/2000/svg", "script")
		const currentScript = scriptWrapper.appendChild(scriptTag)
		
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)

		// When
		reloader.reloadComponent()

		// Then
		expect(GetBuilder).toHaveBeenCalledTimes(1)
		expect(queryScriptTag()).toBeNull()
	})

	it('aborts reload if no script tag', () => {
		// Given
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, null, true)

		// When
		reloader.reloadComponent()

		// Then
		expect(GetBuilder).toHaveBeenCalledTimes(1)
		expect(queryScriptTag()).toBeNull()
	})

	it('handles no builder', () => {
		// Given
		const currentScript = scriptTag()
		getBuilderMock.mockReturnValueOnce(undefined)
		const {context, noc, state, container} = initMocks()

		// When
		const reloader = new StandardControl("COMPONENT_NAME", connectionMock, currentScript, true)
		reloader.init(context, noc, state, container)
		reloader.updateView(context)
		reloader.destroy()

		// Then
		expect(GetBuilder).toHaveBeenCalledTimes(1)
	})
})