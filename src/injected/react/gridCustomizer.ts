import * as React from 'react'

const kinds = ['cellRendererOverrides', 'cellEditorOverrides'] as const
type Kind = typeof kinds[number]
type Override = (...args: unknown[]) => React.ReactElement | null | undefined
type Customizer = Partial<Record<Kind, Record<string, Override>>>
type GridContext = {
	parameters?: { EventName?: { raw?: string | null } }
	factory?: { fireEvent: (name: string, ...args: unknown[]) => unknown }
}

type CellProps = { cells: Set<GridCell>, render: Override, element: React.ReactElement }

class GridCell extends React.Component<CellProps> {
	private refreshed?: { props: CellProps, element: React.ReactElement | null }

	componentDidMount() { this.props.cells.add(this) }
	componentDidUpdate(previous: CellProps) {
		if (previous.cells !== this.props.cells) {
			previous.cells.delete(this)
			this.props.cells.add(this)
		}
		if (previous !== this.props) this.refreshed = undefined
	}
	componentWillUnmount() { this.props.cells.delete(this) }

	refresh() {
		this.refreshed = { props: this.props, element: this.props.render() ?? null }
		this.forceUpdate()
	}

	render() {
		return this.refreshed?.props === this.props ? this.refreshed.element : this.props.element
	}
}

// The grid can keep both the original callbacks and their mounted elements,
// without ever mounting the customizer's own updateView result.
export class GridCustomizer {
	private current?: Customizer
	private cells = new Set<GridCell>()

	get registered() { return this.current !== undefined }

	initContext<T extends object>(context: T): T {
		const { parameters, factory } = context as GridContext
		const event = parameters?.EventName?.raw
		if (typeof event !== 'string' || !event || typeof factory?.fireEvent !== 'function') return context

		// Shadow only the registration API; the host may share its factory across grids.
		const fireEvent = (name: string, ...args: unknown[]) => {
			const payload = args[0] as Customizer | undefined
			if (name === event && payload && kinds.some(kind => payload[kind])) {
				args[0] = this.register(payload)
			}
			return factory.fireEvent(name, ...args)
		}
		const local = Object.create(factory, { fireEvent: { value: fireEvent } })
		return Object.create(context, { factory: { value: local } })
	}

	private register(payload: Customizer): Customizer {
		this.current = payload
		const registration = { ...payload }
		for (const kind of kinds) {
			const overrides = payload[kind]
			if (!overrides) continue
			const delegates = { ...overrides }
			for (const key of Object.keys(overrides)) {
				if (typeof overrides[key] === 'function') delegates[key] = this.delegate(kind, key)
			}
			registration[kind] = delegates
		}
		for (const cell of Array.from(this.cells)) cell.refresh()
		return registration
	}

	private delegate(kind: Kind, key: string): Override {
		return (...args) => {
			const render = () => this.current?.[kind]?.[key]?.(...args)
			const element = render()
			// A nullish result asks the grid to supply its default renderer/editor.
			if (element == null) return element
			return React.createElement(GridCell, { cells: this.cells, render, element })
		}
	}

	destroy(): void {
		this.current = undefined
		this.cells.clear()
	}
}
