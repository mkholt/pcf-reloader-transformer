// A successful tsc invocation alone doesn't prove the plugin actually ran.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')

for (const control of ['standardControl', 'reactControl']) {
	const name = control === 'standardControl' ? 'index' : control
	const js = readFileSync(`samples/out/${name}.js`, 'utf8')
	assert.ok(js.includes(`pcf-reloader-transformer/dist/injected/controls/${control}`))
	assert.match(js, /export class SampleComponent extends _pcfReloadControl\./)
	assert.match(js, /_pcfReloadLib.UpdateBuilder\("SampleComponent"/)
}

const events = readFileSync('samples/events.generated.ts', 'utf8')
assert.match(events, /extends _pcfReloadControl.StandardControl<IInputs, IOutputs, IEvents>/)
