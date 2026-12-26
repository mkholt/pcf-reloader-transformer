import * as React from 'react'
import { TextField } from '@fluentui/react'
import type { IInputs, IOutputs } from './generated/ManifestTypes'

interface IEvents {
	onEdit: () => void
}

export class VirtualText implements ComponentFramework.ReactControl<IInputs, IOutputs, IEvents> {
	private value = ''
	private notify: () => void

	init(context: ComponentFramework.Context<IInputs, IEvents>, notifyOutputChanged: () => void): void {
		this.notify = notifyOutputChanged
		this.value = context.parameters.value.raw ?? ''
	}

	updateView(context: ComponentFramework.Context<IInputs, IEvents>): React.ReactElement {
		this.value = context.parameters.value.raw ?? ''
		return React.createElement(TextField, {
			label: 'Virtual text',
			value: this.value,
			disabled: context.mode.isControlDisabled,
			onChange: (_event, value) => {
				this.value = value ?? ''
				this.notify()
				context.events?.onEdit?.()
			}
		})
	}

	getOutputs(): IOutputs {
		return { value: this.value }
	}

	destroy(): void {
		// The platform owns the React tree.
	}
}
