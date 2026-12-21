import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import semver from 'semver'
import { expect, it } from 'vitest'

const root = createRequire(import.meta.url)
const pkg = root('../package.json')
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages['']

it('records the published peer contract in the lockfile', () => {
	expect(lock.peerDependencies).toEqual(pkg.peerDependencies)
	expect(lock.peerDependenciesMeta).toEqual(pkg.peerDependenciesMeta)
})

it('builds and tests against versions supported by the published peers', () => {
	for (const [name, range] of Object.entries(pkg.peerDependencies)) {
		const installed = root(`${name}/package.json`).version
		expect(semver.subset(pkg.devDependencies[name], range), `${name} development range vs ${range}`).toBe(true)
		expect(semver.satisfies(installed, range), `${name}@${installed} vs ${range}`).toBe(true)
	}
})

it('keeps rendering libraries optional and Fluent UI out of the transformer', () => {
	expect(pkg.peerDependenciesMeta.react.optional).toBe(true)
	for (const name of ['react', 'react-dom', '@fluentui/react']) {
		expect(pkg.dependencies?.[name]).toBeUndefined()
	}
	expect(pkg.peerDependencies['react-dom']).toBeUndefined()
	expect(pkg.peerDependencies['@fluentui/react']).toBeUndefined()
	expect(pkg.devDependencies['@fluentui/react']).toBeUndefined()
})

it('shares one compatible DOM Testing Library with React Testing Library', () => {
	const reactLibrary = root('@testing-library/react/package.json')
	const range = reactLibrary.dependencies?.['@testing-library/dom'] ?? reactLibrary.peerDependencies['@testing-library/dom']
	const dom = root('@testing-library/dom/package.json')
	expect(semver.satisfies(dom.version, range), `${dom.version} vs ${range}`).toBe(true)
	const fromReactLibrary = createRequire(root.resolve('@testing-library/react'))
	expect(fromReactLibrary.resolve('@testing-library/dom')).toBe(root.resolve('@testing-library/dom'))
})
