/**
 * @vitest-environment jsdom
 */

import React from 'react';
import { act } from 'react-dom/test-utils';

import { mock } from 'vitest-mock-extended';

import {
	fireEvent,
	screen,
} from '@testing-library/dom';

import { GetBuilder } from '../../src/injected/builder';
import { SocketIOConnection } from '../../src/injected/connect/socketio';
import { ReactControl } from '../../src/injected/controls/reactControl';
import { createReactHost } from '../utils/reactHost';
import {
	errorSpy,
	getScriptTag,
	initMocks,
	logSpy,
	queryScriptTag,
	scriptTag,
} from './control.base';

vi.mock('../../src/injected/builder', () => ({
	UpdateBuilder: vi.fn().mockName("UpdateBuilder"),
	GetBuilder: vi.fn().mockName("GetBuilder")
}))


describe('React Wrapper class', () => {
	const getBuilderMock = vi.mocked(GetBuilder)
	const connectionMock = mock<SocketIOConnection>()

	const mockWrapped = () => {
		const updateViewMock = vi.fn<ComponentFramework.ReactControl<unknown, unknown>['updateView']>().mockName("updateView")
		const inner = <div>Hello, wrapped!</div>
		updateViewMock.mockReturnValue(inner)

		const wrapped = mock<ComponentFramework.ReactControl<unknown, unknown>>({
			updateView: updateViewMock
		});
		getBuilderMock.mockReturnValue(() => wrapped)
	
		return wrapped
	}

	let host: ReturnType<typeof createReactHost>

	beforeEach(() => {
		host = createReactHost(document.body.appendChild(document.createElement('div')))
	})

	afterEach(() => {
		host.unmount()
		vi.clearAllMocks()
		vi.useRealTimers()
		document.body.innerHTML = ''
	})

	it('calls the builder on construction', () => {
		// Given
		const currentScript = scriptTag()

		// When
		new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

		// Then
		expect(GetBuilder).toHaveBeenCalledWith("COMPONENT_NAME")
	})

	it('calls connect and init', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()

		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)
		const {context, noc, state} = initMocks()

		// When
		reloader.init(context, noc, state)

		// Then
		expect(connectionMock.Connect).toHaveBeenCalledWith(reloader)
		expect(wrapped.init).toHaveBeenCalledWith(context, noc, state)
	})

	it('calls updateView and returns component', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const context = mock<ComponentFramework.Context<unknown>>()

		// When
		const component = reloader.updateView(context)
		host.render(component)

		// Then
		expect(wrapped.updateView).toHaveBeenCalledWith(context)
		expect(component).not.toBeNull()
		expect(component).not.toBeUndefined()
		screen.getByText("Hello, wrapped!")
	})

	it('renders subsequent PCF updateView results and forwards outputs', () => {
		const wrapped = mockWrapped()
		const reloader = new ReactControl('COMPONENT_NAME', connectionMock, scriptTag(), false)
		const {context, noc, state} = initMocks()
		reloader.init(context, noc, state)
		host.render(reloader.updateView(context))
		wrapped.updateView.mockReturnValue(<div>Updated</div>)
		wrapped.getOutputs = () => ({ value: 'changed' })
		host.render(reloader.updateView(context))
		expect(screen.getByText('Updated')).toBeDefined()
		expect(screen.queryByText('Hello, wrapped!')).toBeNull()
		expect(reloader.getOutputs?.()).toEqual({ value: 'changed' })
	})

	it('calls disconnect and destroy', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

		// When
		reloader.destroy()

		// Then
		expect(wrapped.destroy).toHaveBeenCalled()
	})

	it('can reload the component', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()

		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const {context, noc, state} = initMocks()
		reloader.init(context, noc, state)

		const component = reloader.updateView(context)
		host.render(component)

		vi.useFakeTimers().setSystemTime(999999999)

		// When
		act(() => reloader.reloadComponent())

		// Then
		expect(wrapped.destroy).toHaveBeenCalled()
		expect(screen.getByRole("status").textContent).toContain("Reloading...")

		const newScriptTag = getScriptTag()
		expect(newScriptTag.src).toBe(currentScript.src + "#999999999")
	})

	it('will replace the tag on each reload', () => {
		// Given
		const currentScript = scriptTag()
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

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
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const {context, noc, state} = initMocks()
		reloader.init(context, noc, state)

		const newContext = mock<ComponentFramework.Context<unknown>>()
		reloader.updateView(newContext)
		reloader.reloadComponent()

		const newWrapped = mock<ComponentFramework.ReactControl<unknown, unknown>>()
		getBuilderMock.mockReturnValueOnce(() => newWrapped)

		const newScriptTag = getScriptTag()

		// When
		fireEvent(newScriptTag, new Event("load"))

		// Then
		expect(GetBuilder).toHaveBeenCalledTimes(2)
		expect(newWrapped.init).toHaveBeenCalledWith(newContext, noc, state)
		expect(newWrapped.updateView).toHaveBeenCalledWith(newContext)
		expect(logSpy).toHaveBeenCalledWith(`Replacing wrapped instance of COMPONENT_NAME`)
	})

	it('allows manual reload on error', async () => {
		// Given
		const currentScript = scriptTag()
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const {context, noc, state} = initMocks()
		reloader.init(context, noc, state)
		host.render(reloader.updateView(context))

		vi.useFakeTimers().setSystemTime(1000)

		act(() => reloader.reloadComponent())

		const newScriptTag = getScriptTag()
		vi.setSystemTime(2000)

		// When
		act(() => { fireEvent(newScriptTag, new Event("error")) })

		// Then
		expect(newScriptTag.src).toBe(currentScript.src + "#1000")

		expect(logSpy).not.toHaveBeenCalledWith(`Replacing wrapped instance of COMPONENT_NAME`)
		expect(errorSpy).toHaveBeenCalledWith("An error occurred loading the COMPONENT_NAME component:", undefined)

		expect(screen.getByRole("alert").textContent).toContain("An error occurred loading the component")

		act(() => { fireEvent.click(screen.getByText("Try again")) })

		const finalScriptTag = getScriptTag()
		expect(finalScriptTag.src).toBe(currentScript.src + "#2000")
	})

	it('allows manual reload on button', () => {
		// Given
		const currentScript = scriptTag()
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

		const {context, noc, state} = initMocks()
		reloader.init(context, noc, state)

		host.render(reloader.updateView(context))

		vi.useFakeTimers().setSystemTime(1000)
		const reloadButton = screen.getByRole("button", { name: "Refresh component" })
		
		// When
		act(() => { fireEvent.click(reloadButton) })

		// Then
		const newScriptTag = getScriptTag()
		expect(newScriptTag.src).toBe(currentScript.src + "#1000")
		expect(screen.getByRole("status").textContent).toContain("Reloading...")
	})

	it('does not render reload button if show force reload is false', () => {
		// Given
		const currentScript = scriptTag()
		const wrapped = mockWrapped()
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, false)

		const {context, noc, state} = initMocks()
		reloader.init(context, noc, state)

		// When
		host.render(reloader.updateView(context))

		// Then
		expect(screen.queryByRole("button", { name: "Refresh component" })).toBeNull()
		expect(wrapped.init).toHaveBeenCalledWith(context, noc, state)
	})

	it('aborts if reloading without init', () => {
		// Given
		const currentScript = scriptTag()
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

		reloader.reloadComponent()

		const newWrapped = mock<ComponentFramework.ReactControl<unknown, unknown>>()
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
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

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
		
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)

		// When
		reloader.reloadComponent()

		// Then
		expect(GetBuilder).toHaveBeenCalledTimes(1)
		expect(queryScriptTag()).toBeNull()
	})

	it('aborts reload if no script tag', () => {
		// Given
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, null, true)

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
		const {context, noc, state} = initMocks()

		// When
		const reloader = new ReactControl("COMPONENT_NAME", connectionMock, currentScript, true)
		reloader.init(context, noc, state)
		reloader.updateView(context)
		reloader.destroy()

		// Then
		expect(GetBuilder).toHaveBeenCalledTimes(1)
	})
})