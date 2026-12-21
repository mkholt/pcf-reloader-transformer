import type { IInputs, IOutputs } from './generated/ManifestTypes'

interface IEvents {
	onEdit: () => void
}

export class StandardText implements ComponentFramework.StandardControl<IInputs, IOutputs, IEvents> {
	private input = document.createElement('input')
	private context: ComponentFramework.Context<IInputs, IEvents>
	private notify: () => void

	init(context: ComponentFramework.Context<IInputs, IEvents>, notifyOutputChanged: () => void,
		state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
		this.notify = notifyOutputChanged
		const label = document.createElement('label')
		label.textContent = 'Standard text: '
		this.input.type = 'text'
		this.input.addEventListener('input', this.onInput)
		label.appendChild(this.input)
		container.appendChild(label)
		this.updateView(context)
	}

	private onInput = () => {
		this.notify()
		this.context.events?.onEdit?.()
	}

	updateView(context: ComponentFramework.Context<IInputs, IEvents>): void {
		this.context = context
		this.input.disabled = context.mode.isControlDisabled
		const value = context.parameters.value.raw ?? ''
		if (value !== this.input.value) this.input.value = value
	}

	getOutputs(): IOutputs {
		return { value: this.input.value }
	}

	destroy(): void {
		this.input.removeEventListener('input', this.onInput)
		this.input.parentElement?.remove()
	}
}
