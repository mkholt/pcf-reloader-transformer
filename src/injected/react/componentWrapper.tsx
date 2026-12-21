import * as React from 'react';

import ReloadButton from '../reloadButton';
import ReloadError from '../reloadError';
import Spinner from '../spinner';

export type ComponentWrapperProps = {
	component?: React.ReactElement
	componentName: string
	showForceReload: boolean
	onReload: () => void
}

export enum ComponentMode {
	Component,
	Spinner,
	Error
}

export type ComponentWrapperState = {
	component?: React.ReactElement
	mode: ComponentMode
}

export class ComponentWrapper extends React.Component<ComponentWrapperProps, ComponentWrapperState> {
	constructor(props: ComponentWrapperProps) {
		super(props)

		this.state = {
			mode: ComponentMode.Component,
			component: props.component
		}
	}

	public componentDidUpdate(previous: ComponentWrapperProps): void {
		// A regular PCF updateView delivers a new element through props, while
		// an asynchronous reload replaces the element through state.
		if (previous.component !== this.props.component && this.state.mode === ComponentMode.Component) {
			this.setState({ component: this.props.component })
		}
	}

	// React owns the hosts; all reloader UI comes from the shared native renderers.
	private mountReloadButton = (host: HTMLDivElement | null) => {
		host?.replaceChildren(ReloadButton(() => this.props.onReload()))
	}

	private mountSpinner = (host: HTMLDivElement | null) => {
		host?.replaceChildren(Spinner(this.props.showForceReload))
	}

	private mountError = (host: HTMLDivElement | null) => {
		host?.replaceChildren(ReloadError(this.props.componentName, this.props.showForceReload, () => this.props.onReload()))
	}

	public render(): React.ReactNode {
		return (
			<div style={{ position: 'relative' }}>
				{this.props.showForceReload && <div ref={this.mountReloadButton} />}
				{this.getInner()}
			</div>
		)
	}

	private getInner() {
		switch (this.state.mode) {
		case ComponentMode.Component:
			return this.state.component
		case ComponentMode.Spinner:
			return <div key="spinner" ref={this.mountSpinner} />
		case ComponentMode.Error:
			return <div key="error" ref={this.mountError} />
		}
	}
}

export default ComponentWrapper
