// Install the packed checkout (not the last published package) in the examples'
// own compiler tree. Never patch the repository's TypeScript installation.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, join, relative, resolve, sep } from 'node:path'
import assert from 'node:assert/strict'

const verify = process.argv.includes('--verify')
const releaseTarball = verify && process.env.PCF_RELEASE_TARBALL
const temp = mkdtempSync(join(tmpdir(), 'pcf-examples-'))
const examples = resolve('examples')
const cwd = verify ? join(temp, 'examples') : examples
const npm = (args, options = {}) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
	cwd, stdio: 'inherit', ...options
})

function packCheckout() {
	const filename = npm(['pack', '--silent', '--ignore-scripts', '--pack-destination', temp], {
		cwd: process.cwd(), stdio: 'pipe', encoding: 'utf8'
	}).trim()
	return join(temp, filename)
}

// Resolve from the isolated installation, never through the checkout or sample paths.
function checkPackage(tarball) {
	const consumer = createRequire(join(cwd, 'package.json'))
	const name = 'pcf-reloader-transformer'
	const installed = join(cwd, 'node_modules', name)
	const manifest = consumer(`${name}/package.json`)
	assert.equal(manifest.version, JSON.parse(readFileSync('package.json', 'utf8')).version)
	assert.equal(consumer.resolve(name), join(installed, manifest.main))
	assert.equal(typeof consumer(name).default, 'function')
	assert.ok(statSync(join(installed, manifest.types)).isFile())
	const files = readdirSync(installed, { recursive: true, withFileTypes: true }).filter(file => file.isFile())
	for (const file of files) {
		const path = relative(installed, join(file.parentPath, file.name)).split(sep).join('/')
		if (['CHANGELOG.md', 'LICENSE', 'README.md', 'package.json'].includes(path)) continue
		assert.match(path, /^dist\/.+\.(js|d\.ts)$/)
	}
	console.log(`Verified ${name}@${manifest.version}: ${files.length} files, ${statSync(tarball).size} bytes packed`)
}

try {
	if (verify) {
		const ignore = new Set(['node_modules', 'out', 'generated', 'obj', 'bin'])
		cpSync(examples, cwd, { recursive: true, filter: path => !ignore.has(basename(path)) })
	}
	const tarball = releaseTarball ? resolve(releaseTarball) : packCheckout()
	const installFlags = ['--include=dev', '--no-fund', '--no-audit', '--ignore-scripts']
	npm(['ci', ...installFlags])
	npm(['install', '--no-save', ...installFlags, tarball])
	execFileSync(process.execPath, ['node_modules/ts-patch/bin/ts-patch.js', 'install'], { cwd, stdio: 'inherit' })

	if (verify) {
		process.env.POWERPLATFORM_CLI_TELEMETRY_OPTOUT = '1'
		checkPackage(tarball)
		npm(['run', 'lint'])
		npm(['run', 'check:package'])
		execFileSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.pcf.config.mts'], {
			stdio: 'inherit', env: { ...process.env, PCF_PROJECTS: cwd }
		})
		for (const mode of ['dev', 'production']) {
			npm(['run', `build:${mode}`, '--workspaces'])
			for (const [project, name] of [['standard', 'StandardText'], ['virtual', 'VirtualText']]) {
				const bundle = readFileSync(join(cwd, project, 'out/controls', name, 'bundle.js'), 'utf8')
				assert.ok(bundle.includes(`ReloadExamples.${name}`))
				assert.doesNotMatch(bundle, /pcfConstructors|pcf-reloader|reloader-script|browser:reload|_reloaded_/)
			}
			console.log(`Both ${mode} build bundles are free of reload instrumentation.`)
		}
	}
} finally {
	rmSync(temp, { recursive: true, force: true })
}
