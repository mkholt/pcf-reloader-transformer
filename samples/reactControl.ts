import * as React from 'react'
import { IInputs, IOutputs } from './generated/ManifestTypes'

export class SampleComponent implements ComponentFramework.ReactControl<IInputs, IOutputs> {
	init(context: ComponentFramework.Context<IInputs>, notifyOutputChanged: () => void, state: ComponentFramework.Dictionary): void {
		// Virtual controls do not receive a DOM container.
	}

	updateView(context: ComponentFramework.Context<IInputs>): React.ReactElement {
		return React.createElement('div', null, 'Hello, virtual control!')
	}

	destroy(): void {}
}
