const spinnerStyle = `
	.reloader-container {
		display: flex;
		align-items: center;
		min-height: 26px;
		gap: 6px;
	}

	.reloader-spinner {
		box-sizing: border-box;
		border-radius: 50%;
		border-width: 1.5px;
		border-style: solid;
		border-color: rgb(0, 120, 212) rgb(199, 224, 244) rgb(199, 224, 244);
		border-image: initial;
		animation-name: reloader-spinner;
		animation-duration: 1.3s;
		animation-iteration-count: infinite;
		animation-timing-function: cubic-bezier(0.53, 0.21, 0.29, 0.67);
		width: 16px;
		height: 16px;
	}

	@media (prefers-reduced-motion: reduce) {
		.reloader-spinner { animation: none; }
	}

	@keyframes reloader-spinner {
		0% {
			transform: rotate(0deg);
		}
		100% {
			transform: rotate(360deg);
		}
	}
`

export default function Spinner(showForceReload: boolean): HTMLElement {
	const style = document.createElement('style')
	style.textContent = spinnerStyle

	const status = document.createElement('div')
	status.className = 'reloader-container'
	status.setAttribute('role', 'status')
	status.setAttribute('data-testid', 'reloading-container')
	// Leave room for the 24px refresh button when it is visible.
	if (showForceReload) status.style.paddingLeft = '30px'

	const spinner = document.createElement('span')
	spinner.className = 'reloader-spinner'
	spinner.setAttribute('aria-hidden', 'true')
	status.append('Reloading...', spinner)

	const container = document.createElement('div')
	container.append(style, status)
	return container
}
