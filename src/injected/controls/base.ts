import { GetBuilder } from '../builder';
import {
	ComponentWrapper,
	Connection,
} from '../connect/connection';
import { error, log } from '../logger';
import { findPuddleResources, refreshOverride } from '../puddle';

type ReloadParams<IInputs, TEvents> = {
	context: ComponentFramework.Context<IInputs, TEvents>
	notifyOutputChanged?: () => void
	state?: ComponentFramework.Dictionary
	container?: HTMLDivElement
}

// Puddle can preserve a relative src. Resolve it in the script's own document
// before looking up the page API, which may live in a parent frame.
function bundleUrl(script: HTMLOrSVGScriptElement | null): URL | undefined {
	if (!script || !('src' in script) || !script.src) return undefined
	try {
		return new URL(script.src, script.baseURI)
	} catch {
		return undefined
	}
}

// ReactControl extends StandardControl in PCF, but returns a React element from updateView.
export type WrappedControl<IInputs = unknown, IOutputs = unknown, TEvents = unknown> =
	| ComponentFramework.StandardControl<IInputs, IOutputs, TEvents>
	| ComponentFramework.ReactControl<IInputs, IOutputs, TEvents>

export abstract class BaseControl<IInputs, IOutputs, TEvents, ControlType extends WrappedControl<IInputs, IOutputs, TEvents>> implements ComponentWrapper {
	private _connection: Connection
	private _remoteUrl?: URL
	private _reloadAttempt = 0

	protected className: string
	protected wrapped: ControlType|undefined
	protected showForceReload: boolean
	protected params: ReloadParams<IInputs, TEvents>|undefined

	constructor(className: string, connection: Connection, script: HTMLOrSVGScriptElement|null, showForceReload: boolean) {
		log(`PCF HotSwap initialized for ${className}`)
		this.className = className
		this._connection = connection
		this._remoteUrl = bundleUrl(script)
		this.showForceReload = showForceReload
		this.buildWrapped()
	}

	private _scriptTag: HTMLScriptElement|undefined
	reloadComponent(): void {
		const url = this._remoteUrl
		if (!url) return

		const attempt = ++this._reloadAttempt
		// about:blank helper frames inherit an origin even though their URL has none.
		const origin = window.location.origin === 'null' ? window.origin : window.location.origin
		const resources = url.origin === origin ? findPuddleResources(window) : undefined
		if (!resources) {
			this.replaceComponent(url)
			return
		}

		// Puddle intercepts the src assignment itself. Keep the active control usable
		// until the override is ready, ignoring superseded or disposed requests.
		void refreshOverride(resources, url.href).then(ready => {
			if (attempt !== this._reloadAttempt) return
			if (!ready) {
				error(`Puddle could not confirm the refresh for ${this.className}. Reload skipped; retry when ready.`)
				return
			}
			this.replaceComponent(url)
		})
	}

	private replaceComponent(url: URL): void {
		// Destroy the wrapped component, if initialized
		if (this.wrapped) {
			this.wrapped.destroy()
			this.wrapped = undefined
		}

		// Call the implementing class to show a suiting spinner
		this.showSpinner()

		this.removeScript()

		// Create a new script tag
		this._scriptTag = document.createElement("script")
		this._scriptTag.setAttribute("data-testid", "reloader-script")
		this._scriptTag.async = true

		// Listen for load event so we can initialize
		this._scriptTag.onload = () => this.onLoadScript()
		this._scriptTag.onerror = (event) => this.onScriptError(event as ErrorEvent)

		// Set the source
		this._scriptTag.src = url.href + "#" + Date.now()

		// Add the script tag to the document
		window.document.body.appendChild(this._scriptTag)
	}

	/**
	 * Build and update the wrapped instance
	 */
	protected buildWrapped() {
		const builder = GetBuilder<ControlType>(this.className)
		this.wrapped = builder?.call(this)

		return this.wrapped
	}

	protected abstract onLoadScript(): void
	protected abstract onScriptError(e: ErrorEvent): void
	protected abstract showSpinner(): void
	protected abstract wrapContainer(container?: HTMLDivElement): HTMLDivElement|undefined

	protected initContext(context: ComponentFramework.Context<IInputs, TEvents>) {
		return context
	}

	/** Wrapped methods */
	init(context: ComponentFramework.Context<IInputs, TEvents>, notifyOutputChanged?: () => void, state?: ComponentFramework.Dictionary, container?: HTMLDivElement): void {
		const innerContainer = this.wrapContainer(container)

		this.params = {
			context: context,
			notifyOutputChanged: notifyOutputChanged,
			state: state,
			container: innerContainer
		};

		this._connection.Connect(this);

		if (innerContainer) this.wrapped?.init(context, notifyOutputChanged, state, innerContainer)
		else this.wrapped?.init(this.initContext(context), notifyOutputChanged, state)
	}

	// Preserve optionality for controls without bound outputs. Resolve against
	// the current instance rather than retaining the one destroyed on reload.
	get getOutputs(): (() => IOutputs) | undefined {
		return this.wrapped?.getOutputs?.bind(this.wrapped)
	}

	private removeScript(): void {
		if (!this._scriptTag) return
		this._scriptTag.onload = null
		this._scriptTag.onerror = null
		this._scriptTag.remove()
		this._scriptTag = undefined
	}

	destroy(): void {
		this.removeScript()
		this._remoteUrl = undefined
		this._reloadAttempt++
		// Disconnect from the socket
		this._connection.Disconnect();

		// Clean up the parameters
		this.params = undefined

		// Clean up the wrapped instance
		this.wrapped?.destroy()
		this.wrapped = undefined
	}
}
