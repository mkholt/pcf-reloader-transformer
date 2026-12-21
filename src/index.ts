import { win32 } from 'node:path';
import * as ts from 'typescript';

import { hasLibraryImport } from './builders';
import { log } from './injected';
import FilePrinter from './lib/filePrinter';
import type { IPluginConfig } from './pluginConfig';
import { visitor } from './visitors';

export type { IPluginConfig }

// npm can invoke the .bin shim or the package's JS entry point. win32.basename
// accepts both Windows and POSIX separators. Never infer this from `npm start`.
function isHarnessMode(): boolean {
	const [, cli, command, subcommand] = process.argv
	if (!cli || command !== 'start') return false
	if (!['pcf-scripts', 'pcf-scripts.js'].includes(win32.basename(cli))) return false
	return !subcommand || subcommand === 'watch' || subcommand.startsWith('-')
}

export default (opts: IPluginConfig = {}): ts.TransformerFactory<ts.SourceFile> => {
	if (!(opts.enabled ?? isHarnessMode())) {
		if (opts.verbose) log('PCF Reloader disabled, skipping transformation')
		return () => sourceFile => sourceFile
	}

	return ctx =>
		(sourceFile: ts.SourceFile) => {
			// Check: Source has import declaration, if yes, we back off
			if (hasLibraryImport(sourceFile)) {
				if (opts.verbose) log("PCF Reloader already injected, skipping " + sourceFile.fileName)
				return sourceFile;
			}

			// Analyze the source file and update if relevant
			const updatedSource = ts.visitEachChild(sourceFile, visitor(sourceFile, opts), ctx)

			// If the source was unchanged, abort
			if (updatedSource == sourceFile) return sourceFile

			// The source was changed, check if we want to print it for debugging
			if (opts.printGenerated)
				FilePrinter(sourceFile, updatedSource, opts)

			// Then return updated source
			return updatedSource
		}
}
