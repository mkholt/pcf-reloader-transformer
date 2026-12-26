import { Connection } from '../connect/connection';
import {
	error,
	log,
} from '../logger';
import ReloadButton from '../reloadButton';
import ReloadError from '../reloadError';
import Spinner from '../spinner';
import { BaseControl } from './base';

type ControlType<IInputs, IOutputs, TEvents> = ComponentFramework.StandardControl<IInputs, IOutputs, TEvents>

export class StandardControl<IInputs, IOutputs, TEvents = ComponentFramework.IEventBag>
	extends BaseControl<IInputs, IOutputs, TEvents, ControlType<IInputs, IOutputs, TEvents>>
	implements ControlType<IInputs, IOutputs, TEvents> {
	constructor(className: string, connection: Connection, script: HTMLOrSVGScriptElement|null, showForceReload: boolean) {
		super(className, connection, script, showForceReload)
	}

	protected onLoadScript() {
		log(`Replacing wrapped instance of ${this.className}`)
		const wrapped = this.buildWrapped()
		if (!this.params || !wrapped) return;
		log(`Instance replaced, calling init and updateView`)

		// The new instance was initialized, call it with the last known state of the component
		const { context, notifyOutputChanged, state, container } = this.params
		container?.replaceChildren()
		wrapped.init(context, notifyOutputChanged, state, container)
		wrapped.updateView(context)
	}

	protected onScriptError(e: ErrorEvent) {
		error(`An error occurred loading the ${this.className} component:`, e.message)
		this.params?.container?.replaceChildren(
			ReloadError(this.className, this.showForceReload, () => this.reloadComponent())
		)
	}

	protected showSpinner(): void {
		this.params?.container?.replaceChildren(Spinner(this.showForceReload))
	}

	protected wrapContainer(container?: HTMLDivElement): HTMLDivElement|undefined {
		if (container && this.showForceReload) {
			const innerContainer = document.createElement("div")
			innerContainer.setAttribute("data-testid", "component-container")
			container.replaceChildren(ReloadButton(() => this.reloadComponent()), innerContainer)

			return innerContainer
		}

		return this.showForceReload ? undefined : container
	}

	/** Wrapped methods */
	updateView(context: ComponentFramework.Context<IInputs, TEvents>): void {
		this.params = {
			...this.params,
			context: context
		}
		this.wrapped?.updateView(context)
	}
}
