// Structural subset of Puddle's optional page API v1 (docs/puddle-api.md).
// Keep this local so applications can also supply Puddle's own Window declarations.
type RefreshStatus = 'refreshed' | 'not-overridden' | 'unavailable'
type Resources = { refresh(url: string): Promise<{ status: RefreshStatus }> }
type PuddleWindow = Window & {
	readonly __puddle?: { ready: boolean, api?: { v1?: { resources: Resources } } }
}

export function findPuddleResources(frame: PuddleWindow): Resources | undefined {
	try {
		while (true) {
			const puddle = frame.__puddle
			const resources = puddle?.api?.v1?.resources
			if (puddle?.ready && typeof resources?.refresh === 'function') return resources
			if (frame === frame.parent) return undefined
			frame = frame.parent
		}
	} catch {
		// A cross-origin or detached parent ends the same-origin search.
		return undefined
	}
}

export async function refreshOverride(resources: Resources, url: string): Promise<boolean> {
	try {
		// Use the default cascade so the manifest and declared assets refresh too.
		const { status } = await resources.refresh(url)
		return status === 'refreshed' || status === 'not-overridden'
	} catch {
		// A failed bridge call is not confirmation that the replacement is ready.
		return false
	}
}
