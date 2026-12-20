import { IInputs, IOutputs } from './generated/ManifestTypes'

interface IEvents {
	onChange: () => void
}

export class SampleComponent implements ComponentFramework.StandardControl<IInputs, IOutputs, IEvents> {
	init(): void {}
	updateView(context: ComponentFramework.Context<IInputs, IEvents>): void {
		context.events.onChange()
	}
	destroy(): void {}
}
