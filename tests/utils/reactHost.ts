import type { ReactElement } from 'react'
import ReactDOM from 'react-dom'
import { act } from 'react-dom/test-utils'

// PCF owns the container. Repeated renders update the same React 16 tree.
export function createReactHost(container: HTMLDivElement) {
	return {
		render(view: ReactElement) {
			act(() => { ReactDOM.render(view, container) })
		},
		unmount() {
			act(() => { ReactDOM.unmountComponentAtNode(container) })
		}
	}
}
