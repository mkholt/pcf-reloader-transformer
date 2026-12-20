import fs from 'fs';
import path from 'path';

import * as logger from '../src/injected/logger';
import printFile from '../src/lib/filePrinter';
import {
	buildClass,
	extractMethod,
} from './utils/codeGeneration';

describe("File Printer", () => {
	const writeFileSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => {})
	const logSpy = vi.spyOn(logger, 'log').mockImplementation(() => {})

	beforeEach(() => {
		vi.clearAllMocks()
	})

	it.each([
		{ from: 'index.ts', to: 'index.generated.ts' },
		{ from: 'index.js', to: 'index.generated.js' },
		{ from: 'index.test.ts', to: 'index.test.generated.ts' },
		{ from: 'some.file.path', to: 'some.file.generated.path' }
	])('can generate path ($from -> $to)', ({ from, to }) => {
		// Given
		const sourceProps = extractMethod(buildClass("hello() { console.log('Hello, world!') }"), from)
		const expectedPath = path.resolve(path.dirname("./"), to)

		// When
		printFile(sourceProps.sourceFile, sourceProps.sourceFile, { verbose: true })

		// Then
		expect(writeFileSpy).toHaveBeenCalledWith(expectedPath, expect.any(String))
		expect(logSpy).toHaveBeenCalledWith(`Generated file written to: ${expectedPath}`)
	})
})