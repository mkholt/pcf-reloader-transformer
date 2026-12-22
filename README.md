# PCF Reloader Transformation
[![npm](https://img.shields.io/npm/v/pcf-reloader-transformer)](https://www.npmjs.com/package/pcf-reloader-transformer)
[![build](https://github.com/mkholt/pcf-reloader-transformer/actions/workflows/ci.yml/badge.svg)](https://github.com/mkholt/pcf-reloader-transformer/actions/workflows/ci.yml)
[![Coverage Status](https://coveralls.io/repos/github/mkholt/pcf-reloader-transformer/badge.svg?branch=main)](https://coveralls.io/github/mkholt/pcf-reloader-transformer?branch=main)
[![Libraries.io dependency status for latest release](https://img.shields.io/librariesio/release/npm/pcf-reloader-transformer)](https://libraries.io/npm/pcf-reloader-transformer)
![npm](https://img.shields.io/npm/dw/pcf-reloader-transformer)
![NPM](https://img.shields.io/npm/l/pcf-reloader-transformer)

TypeScript transformer for reloading PCF controls during development on model-driven forms in Dynamics 365.

**Table of Contents**
- [PCF Reloader Transformation](#pcf-reloader-transformation)
 - [Motivation](#motivation)
 - [Installation](#installation)
 - [Usage](#usage)
	- [Running the transformer](#running-the-transformer)
	- [Integrating](#integrating)
		- [Puddle (experimental)](#puddle-experimental)
		- [Fiddler](#fiddler)
 - [Settings](#settings)
 - [Development and verification](#development-and-verification)
 - [Releasing](#releasing)


## Motivation
The PowerApps Component Framework includes a test-harness which automatically reloads the component whenever it changes on disk.

However, the test harness has a couple of downsides
1. It does not have access to the environment
2. It does not show you the actual interaction with the surrounding system

In order to test fully, it is neccessary to include the actual component on a form.

However, having to fully reload the form on each change quickly gets annoying. Thus the transformer was born.

## Installation

The transformer requires Node.js 22.15 or later. Use it **only in development**. It injects a reload connection and loads replacement scripts into the page. Leave `enabled` unset for automatic harness detection. Stop the harness and rebuild before deploying; never package a bundle left over from a harness session.

| TypeScript | ts-patch | Verified build path |
| --- | --- | --- |
| 5.9.3 | 3.3.0 | `pcf-scripts` 1.51.1 (standard and virtual controls), `tspc` |
| 6.0.3 | 4.0.1 | `tspc` and the compiler API, **not** `pcf-scripts` 1.51.1 |

Use the first pair for PCF projects. `pcf-scripts` 1.51.1 declares TypeScript 4 or 5 support, so don't force TypeScript 6 into that build. TypeScript 4 and 7 are not supported by this version of the transformer. Install the matching `ts-patch` peer explicitly for `tsconfig.json` plugins. It is optional when using the TypeScript compiler API directly.

Use `pcf-reloader-transformer@latest` for the stable channel or `pcf-reloader-transformer@next` to test a prerelease once available. The channels move independently; `next` can still reference an older candidate after a stable release.

In a PCF project with `pcf-start` installed:

```sh
npm install -D pcf-reloader-transformer typescript@5.9.3 ts-patch@3.3.0 socket.io-client@4 @types/powerapps-component-framework@1.3.18
npx ts-patch install
```

Repeat `npx ts-patch install` after reinstalling dependencies. The package does not patch your compiler automatically. The PCF webpack build uses the installed compiler; for a standalone compile, `npx tspc -p tsconfig.json` loads the plugin without persistently patching TypeScript, but injection requires `enabled: true` in a development-only configuration.

Standard controls need no React, React DOM or Fluent UI. Virtual controls use the host's React to return an element and update it when a new bundle loads. The reloader uses native HTML controls, so it needs neither Fluent UI nor its own React DOM renderer. The [virtual example](examples/virtual) uses Fluent UI for its own text field to exercise PCF platform libraries.

## Usage
![PCF Reloader in action](./public/demo.gif)

Run `npm run sample` in this repository to inspect `samples/*.generated.ts` and the emitted JavaScript in `samples/out/`.

### Running the transformer
The easiest way of running the transformer is through [ts-patch](https://www.npmjs.com/package/ts-patch).

To run the transformer, add it to _plugins_ in your _tsconfig.json_
```json
{
  "compilerOptions": {
    "plugins": [
      {
        "transform": "pcf-reloader-transformer",
        "type": "config"
      }
    ]
  }
}
```

For a list of available settings see [Settings](#settings)

### Integrating
The transformer wraps named classes implementing `ComponentFramework.StandardControl<IInputs, IOutputs>` or `ComponentFramework.ReactControl<IInputs, IOutputs>`. Both support a third type argument for manifest events. The wrapper forwards the current context, output callback, state and optional `getOutputs()` to the active instance. Virtual controls return a React element rather than rendering into a container.

Keep the PCF test harness running for build notifications. To load local code on a model-driven form, use either Puddle or Fiddler to serve the instrumented `bundle.js` in place of the deployed bundle. The reloader then replaces the control in place using the latest PCF context.

By default, the transformer activates only when `pcf-scripts` compiles the control for the harness:

| Command | Behavior |
| --- | --- |
| `pcf-scripts start` | Inject on the initial build. The refresh button can reload an updated bundle. |
| `pcf-scripts start watch` | Inject and recompile on source changes. |
| `pcf-scripts start skipBuild` | No compilation. Serves whatever bundle is already on disk. |
| `pcf-scripts build` or `rebuild` | No injection, even in development mode. |
| MSBuild, `tsc`, `tspc` and other CLIs | No injection. |

The command matters, not the npm script name, `NODE_ENV` or `--buildMode`. A harness command still injects if you pass a production build mode to it. Use a separate `pcf-scripts build --buildMode production` for deployment.

#### Puddle (experimental)

With a Puddle build that exposes the page API v1, you can test **without Fiddler**. No transformer setting is needed.

1. Deploy the normal, uninstrumented control to a development environment and add it to the form. Run `pcf-scripts start watch` locally.
2. In Puddle, enable the environment and grant access to the output folder containing the compiled `ControlManifest.xml` and `bundle.js`.
3. Under **Manage workspace → PCF components**, scan for components, select **Override** for the desired build, and save. Refresh the form once to load the local bundle.
4. Edit and save the control, or click its refresh button. The reloader waits for `window.__puddle.api.v1.resources.refresh()` before replacing the running instance. The default cascade refreshes the component's declared assets as well; it does not replace stylesheets already on the page.

The reloader looks for a ready API in the current frame and then in accessible same-origin parents. Puddle must be able to intercept scripts in the frame loading the control. If a refresh is unavailable or fails, the current control stays active. Check Puddle's folder access and build output, then retry. Disable the override when testing the deployed version.

#### Fiddler

Existing Fiddler rules continue to work. With no ready Puddle API, or when Puddle reports `not-overridden` for a bundle, the reloader uses the normal script request. To use Fiddler for a bundle previously selected in Puddle, remove that Puddle override and reload the form.

After publishing the component for the first time, configure an AutoResponder rule like this:

| If request matches...                                                     | then respond with...                                           |
| ------------------------------------------------------------------------- | -------------------------------------------------------------- |
| REGEX:(?insx).+\/WebResources\/cc_(?'namespace'[^.]+)\.([^/]+)\/bundle.js | __sourcedir__\${namespace}\out\controls\${namespace}\bundle.js |

For details on setting up Fiddler for PCF debugging, see [Microsoft Docs](https://docs.microsoft.com/en-us/powerapps/developer/component-framework/debugging-custom-controls#using-fiddler).

## Settings
The transformer supports the following configuration settings.

The settings are specified as part of the plugin specification in _tsconfig.json_

The following settings are available:
- [Enabled](#enabled)
- [Debug](#debug)
- [Print Generated](#print-generated)
- [Show Force Reload](#show-force-reload)
- [Use Browser Sync](#use-browser-sync)
- [Verbose](#verbose)
- [WS Address](#ws-address)

### Enabled
**Setting**: `enabled` (optional boolean)

Omit to detect `pcf-scripts start` and `pcf-scripts start watch` automatically. Set `false` to disable injection even in the harness. Set `true` to force injection for standalone tests or custom development tools. **Do not share an `enabled: true` configuration with release builds**: it overrides detection for every compilation.

### Debug
**Setting**: `debug`<br>
**Type**: boolean<br>
**Default**: `false`<br>
**Description**:<br>
  If `true`, inject calls to the debugger to allow stepping into the dynamically loaded code.

### Print Generated
**Setting**: `printGenerated`<br>
**Type**: boolean<br>
**Default**: `false`<br>
**Description**:<br>
  If `true`, the generated typescript code will be output to a file alongside the detected file. If the file is named `index.ts`, the generated file will be `index.generated.ts`

### Show Force Reload
**Setting**: `showForceReload`<br>
**Type**: boolean<br>
**Default**: `true`<br>
**Description**:<br>
	If `true` show a reload button in the corner of the component

### Use Browser Sync
**Setting**: `useBrowserSync` <br>
**Type**: boolean <br>
**Default**: `true` when PCF Start version >= 1.11.3, `false` otherwise <br>
**Description**:<br>
	If `true` force use of the BrowserSync.io / Socket.io based integration,<br> If `false`, force use of the WebSocket,<br> If not specified, detect the protocol based on the [PCF Start](https://www.npmjs.com/package/pcf-start) version

### Verbose
**Setting**: `verbose`<br>
**Type**: boolean<br>
**Default**: `false`<br>
**Description**:<br>
	If `true`, status messages will be printed during the transformation<br>

### WS Address
**Setting**: `wsAddress`<br>
**Type**: string<br>
**Default**: For websocket: `ws://127.0.0.1:8181/ws`<br> For BrowserSync: `http://localhost:8181`<br>
**Description**:<br>
	The address to use when listening for update messages.


## Development and verification

For repository development, use Node.js 22.22.2 or later on 22.x, 24.15.0 or later on 24.x, or 26.0.0 or later. These requirements come from `jsdom`, a test dependency. The published transformer still supports Node.js 22.15 or later.

CI tests both TypeScript versions on Node.js 22.x, 24.x and 26.x and runs the PCF bundle checks with TypeScript 5.9 on each. Start from the repository root. Compiler samples use the root compiler; the PCF projects have an isolated toolchain.

```sh
npm ci --include=dev
npm run typecheck
npm run lint
npm test -- --coverage
npm run sample
npm run test:pcf
```

`npm run lint` uses ESLint 10 for source, tests, configuration and automation scripts. The reference projects use their own ESLint 9 flat config because `pcf-scripts` 1.51.1 accepts only ESLint 8 or 9.

`npm run sample` builds the plugin, runs it via `tspc`, checks that the emitted code actually includes the wrapper, and type-checks the generated sources.

`npm run test:pcf` installs the packed plugin in a temporary copy of the [standard and virtual reference projects](examples/README.md). It checks the installed package contents, resolves the CommonJS entry point, type-checks the exported `IPluginConfig` and injected modules, and lints both controls. It then validates manifests, runs the real development bundles in a simulated host, exercises reload and error recovery, and checks that production bundles exclude the reloader. It needs registry access, not a Power Apps tenant.

To run the PCF harness manually, use `npm run setup:pcf`, then `cd examples` and `npm start --workspace standard` or `npm start --workspace virtual`. Substitute `npm run watch` for `npm start` to recompile on changes. See the [verification guide](examples/README.md) for the model-driven form checklist.

To repeat the compiler checks on TypeScript 6, use `npm install --include=dev --no-save --ignore-scripts typescript@6.0.3 ts-patch@4.0.1`, then rerun type-checking, lint, Vitest and the sample build. Restore the locked pair with `npm ci --include=dev`.

## Releasing

After CI passes, push a new version tag on the reviewed commit to trigger the [release workflow](.github/workflows/release.yml). Use `vMAJOR.MINOR.PATCH` for stable releases or add a prerelease suffix such as `-rc.1`.

| Git tag | npm version | npm dist-tag | GitHub Release |
| --- | --- | --- | --- |
| `v2.0.0-rc.1` | `2.0.0-rc.1` | `next` | Prerelease |
| `v2.0.0` | `2.0.0` | `latest` | Latest stable release |

To promote a release candidate, tag the same commit with the stable version.
