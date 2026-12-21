const buttonStyle = `
	.pcf-reloader-button {
		position: absolute;
		top: 1px;
		left: 1px;
		z-index: 1;
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		margin: 0;
		padding: 0;
		border: none;
		border-radius: 4px;
		background: transparent;
		color: #42566b;
		cursor: pointer;
	}

	.pcf-reloader-button:hover {
		background: #e5f1fb;
		color: #005a9e;
	}

	.pcf-reloader-button:focus-visible {
		outline: 2px solid #0078d4;
		outline-offset: -2px;
	}
`

export default function ReloadButton(onClick: () => void): HTMLElement {
	const style = document.createElement('style')
	style.textContent = buttonStyle

	const button = document.createElement('button')
	button.type = 'button'
	button.className = 'pcf-reloader-button'
	button.title = 'Refresh component'
	button.setAttribute('aria-label', button.title)
	button.setAttribute('data-testid', 'reload-button-button')
	button.addEventListener('click', onClick)
	button.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
		width="16" height="16" aria-hidden="true" focusable="false" fill="none"
		stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="M20 4v6h-6 M20 10a8 8 0 1 0 0 4" />
	</svg>`

	// Anchor the overlay to this control without taking space from the field.
	const container = document.createElement('div')
	container.style.position = 'relative'
	container.setAttribute('data-testid', 'reload-button-container')
	container.append(style, button)
	return container
}
