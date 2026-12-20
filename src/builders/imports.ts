import {
	ClassDeclaration,
	factory,
	forEachChild,
	Identifier,
	isImportDeclaration,
	isTypeReferenceNode,
	SourceFile,
	SyntaxKind,
	TypeNode,
} from 'typescript';

import {
	connectionLibName,
	ConnectionName,
	controlLibName,
	ControlName,
	injectLibName,
	printNode,
	reactControl,
	standardControl,
	toString,
} from '../lib';

const injectLibSource = "pcf-reloader-transformer/dist/injected"
const controlLibSource = (control: ControlName) => {
	switch (control) {
	case "StandardControl": return `${injectLibSource}/controls/standardControl`
	case "ReactControl": return `${injectLibSource}/controls/reactControl`
	}
}

const connectionLibSource = (connection: ConnectionName) => {
	switch (connection) {
	case "SocketIOConnection": return `${injectLibSource}/connect/socketio`
	case "WebSocketConnection": return `${injectLibSource}/connect/websocket`
	}
}

const createImport = (name: Identifier, source: string) =>
	factory.createImportDeclaration(
		undefined,
		factory.createImportClause(
			false,
			undefined,
			factory.createNamespaceImport(name)
		),
		toString(source)
	)

/**
 * Build a namespace inmports for the injected code
 * 
 * ```
 * import * as _pcfReloadLib from "pcf-reloader-transformer/dist/injected"
 * import * as _pcfReloadControl from "pcf-reloader-transformer/dist/injected/controls/standardControl"
 * import * as _pcfReloadConnection from "pcf-reloader-transformer/dist/injected/connect/websocket"
 * ```
 * @returns The import declaration for the injected code
 */
export const createLibraryImport = (control: ControlName, connection: ConnectionName) => [
	createImport(injectLibName, injectLibSource),
	createImport(controlLibName, controlLibSource(control)),
	createImport(connectionLibName, connectionLibSource(connection))
]

/**
 * Check if the injected code library has already been imported in the given source file
 * 
 * This is used to check if we've already updated the given source file
 * @param sourceFile The source file to check
 * @returns TRUE if the code has already been imported
 */
export const hasLibraryImport = (sourceFile: SourceFile) => {
	const existingImportDecl = forEachChild(sourceFile, (n) => {
		if (!isImportDeclaration(n)) return undefined
		const importText = printNode(n, sourceFile)
		return importText.indexOf(injectLibSource) > -1
			? n
			: undefined
	})

	return !!existingImportDecl
}

export type ControlHeritage = {
	controlType: ControlName
	typeArguments: readonly TypeNode[]
}

export const getParameterNames = (node: ClassDeclaration): ControlHeritage|undefined => {
	// We're only interested in "implements" clauses, not "extends"
	const clause = node.heritageClauses?.find(h => h.token === SyntaxKind.ImplementsKeyword)
	if (!clause) return undefined

	// We want it to implement "ComponentFramework.StandardControl" or "ComponentFramework.ReactControl"
	const actualControlType = clause.types.find(t => [standardControl, reactControl].includes(t.expression.getText()))
	if (!actualControlType) return undefined

	// PCF optionally supplies a third type argument for manifest events.
	const args = actualControlType.typeArguments
	if (!args || (args.length !== 2 && args.length !== 3)) return undefined
	if (!isTypeReferenceNode(args[0]) || !isTypeReferenceNode(args[1])) return undefined

	return {
		controlType: actualControlType.expression.getText() === standardControl ? 'StandardControl' : 'ReactControl',
		typeArguments: args
	}
}
