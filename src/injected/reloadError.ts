export default function ReloadError(componentName: string, showForceReload: boolean, onRetry: () => void): HTMLElement {
	const alert = document.createElement('div')
	alert.setAttribute('role', 'alert')
	alert.setAttribute('data-testid', 'error-container')
	alert.style.display = 'flex'
	alert.style.alignItems = 'center'
	alert.style.gap = '8px'
	if (showForceReload) alert.style.paddingLeft = '30px'

	const message = document.createElement('span')
	message.textContent = `An error occurred loading the component ${componentName} - see console for details`

	const retry = document.createElement('button')
	retry.type = 'button'
	retry.textContent = 'Try again'
	retry.setAttribute('data-testid', 'error-button-retry')
	retry.style.whiteSpace = 'nowrap'
	retry.addEventListener('click', onRetry)

	alert.append(message, retry)
	return alert
}
