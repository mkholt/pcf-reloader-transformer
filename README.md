# PCF HotSwap

![Reload the control. Not the form.](public/brand/banner.svg)

[![npm](https://img.shields.io/npm/v/pcf-hotswap)](https://www.npmjs.com/package/pcf-hotswap)
[![build](https://github.com/mkholt/pcf-reloader-transformer/actions/workflows/ci.yml/badge.svg)](https://github.com/mkholt/pcf-reloader-transformer/actions/workflows/ci.yml)
[![Coverage Status](https://coveralls.io/repos/github/mkholt/pcf-reloader-transformer/badge.svg?branch=main)](https://coveralls.io/github/mkholt/pcf-reloader-transformer?branch=main)

Edit a PCF control and see the change on a Dynamics 365 or Power Apps model-driven form without refreshing the page. PCF HotSwap replaces the running control using the latest form context. It supports standard controls and React virtual controls.

[Installation](#installation) · [Configuration](#configuration) · [Connecting to a form](#connecting-to-a-form) · [Settings](#settings) · [Migration](#migration) · [Contributing](CONTRIBUTING.md)

![A PCF control updating in place on a model-driven form](public/demo.gif)

## Installation

The transformer requires Node.js 22.15 or later. Use it **only in development**. It injects a reload connection and loads replacement scripts into the page. Leave `enabled` unset for automatic harness detection. Stop the harness and rebuild before deploying; never package a bundle left over from a harness session.

| TypeScript | ts-patch | Verified build path |
| --- | --- | --- |
| 5.9.3 | 3.3.0 | `pcf-scripts` 1.51.1 (standard and virtual controls), `tspc` |
| 6.0.3 | 4.0.1 | `tspc` and the compiler API, **not** `pcf-scripts` 1.51.1 |

Use the first pair for PCF projects. `pcf-scripts` 1.51.1 declares TypeScript 4 or 5 support, so don't force TypeScript 6 into that build. TypeScript 4 and 7 are not supported by this version of the transformer. Install the matching `ts-patch` peer explicitly for `tsconfig.json` plugins. It is optional when using the TypeScript compiler API directly.

Use `pcf-hotswap@latest` for the stable channel or `pcf-hotswap@next` to test a prerelease once available. The channels move independently; `next` can still reference an older candidate after a stable release.

In a PCF project with `pcf-start` installed:

```sh
npm install -D pcf-hotswap typescript@5.9.3 ts-patch@3.3.0 socket.io-client@4 @types/powerapps-component-framework@1.3.18
npx ts-patch install
```

Repeat `npx ts-patch install` after reinstalling dependencies. The package does not patch your compiler automatically. The PCF webpack build uses the installed compiler; for a standalone compile, `npx tspc -p tsconfig.json` loads the plugin without persistently patching TypeScript, but injection requires `enabled: true` in a development-only configuration.

Standard controls need no React, React DOM or Fluent UI. Virtual controls use the host's React to return an element and update it when a new bundle loads. PCF HotSwap uses native HTML controls, so it needs neither Fluent UI nor its own React DOM renderer. The [virtual example](examples/virtual) uses Fluent UI for its own text field to exercise PCF platform libraries.

## Configuration

Add PCF HotSwap to `compilerOptions.plugins` in your project's `tsconfig.json`:

```json
{
  "compilerOptions": {
    "plugins": [
      {
        "transform": "pcf-hotswap",
        "type": "config"
      }
    ]
  }
}
```

For a list of available settings see [Settings](#settings)

## Connecting to a form

The transformer wraps named classes implementing `ComponentFramework.StandardControl<IInputs, IOutputs>` or `ComponentFramework.ReactControl<IInputs, IOutputs>`. Both support a third type argument for manifest events. The wrapper forwards the current context, output callback, state and optional `getOutputs()` to the active instance. Virtual controls return a React element rather than rendering into a container.

Keep the PCF test harness running for build notifications. To load local code on a model-driven form, use either Puddle or Fiddler to serve the instrumented `bundle.js` in place of the deployed bundle. PCF HotSwap then replaces the control in place using the latest PCF context.

By default, the transformer activates only when `pcf-scripts` compiles the control for the harness:

| Command | Behavior |
| --- | --- |
| `pcf-scripts start` | Inject on the initial build. The refresh button can reload an updated bundle. |
| `pcf-scripts start watch` | Inject and recompile on source changes. |
| `pcf-scripts start skipBuild` | No compilation. Serves whatever bundle is already on disk. |
| `pcf-scripts build` or `rebuild` | No injection, even in development mode. |
| MSBuild, `tsc`, `tspc` and other CLIs | No injection. |

The command matters, not the npm script name, `NODE_ENV` or `--buildMode`. A harness command still injects if you pass a production build mode to it. Use a separate `pcf-scripts build --buildMode production` for deployment.

### Power Apps grid customizers

Use the same configuration for a virtual grid customizer as for other React controls. Configure the grid to use your deployed customizer, override the **customizer bundle** with Puddle or Fiddler, and run `pcf-scripts start watch`.

PCF HotSwap detects the Microsoft template’s `init` registration through `context.factory.fireEvent(context.parameters.EventName.raw, ...)`. It updates `cellRendererOverrides` and `cellEditorOverrides` callbacks and re-renders mounted custom cells on save. The customizer’s own view stays unchanged, so there is no manual reload button. If you add or remove an override or switch to or from the grid’s default rendering, refresh the grid so it can select the appropriate callback again.

### Puddle (experimental)

With a Puddle build that exposes the page API v1, you can test **without Fiddler**. No transformer setting is needed.

1. Deploy the normal, uninstrumented control to a development environment and add it to the form. Run `pcf-scripts start watch` locally.
2. In Puddle, enable the environment and grant access to the output folder containing the compiled `ControlManifest.xml` and `bundle.js`.
3. Under **Manage workspace → PCF components**, scan for components, select **Override** for the desired build, and save. Refresh the form once to load the local bundle.
4. Edit and save the control, or click its refresh button. PCF HotSwap waits for `window.__puddle.api.v1.resources.refresh()` before replacing the running instance. The default cascade refreshes the component's declared assets as well; it does not replace stylesheets already on the page.

PCF HotSwap looks for a ready API in the current frame and then in accessible same-origin parents. Puddle must be able to intercept scripts in the frame loading the control. If a refresh is unavailable or fails, the current control stays active. Check Puddle's folder access and build output, then retry. Disable the override when testing the deployed version.

### Fiddler

Existing Fiddler rules continue to work. With no ready Puddle API, or when Puddle reports `not-overridden` for a bundle, PCF HotSwap uses the normal script request. To use Fiddler for a bundle previously selected in Puddle, remove that Puddle override and reload the form.

After publishing the component for the first time, configure an AutoResponder rule like this:

| If request matches...                                                     | then respond with...                                           |
| ------------------------------------------------------------------------- | -------------------------------------------------------------- |
| REGEX:(?insx).+\/WebResources\/cc_(?'namespace'[^.]+)\.([^/]+)\/bundle.js | __sourcedir__\${namespace}\out\controls\${namespace}\bundle.js |

For details on setting up Fiddler for PCF debugging, see [Microsoft Docs](https://docs.microsoft.com/en-us/powerapps/developer/component-framework/debugging-custom-controls#using-fiddler).

## Settings
Set these optional properties alongside `transform` and `type` in the plugin entry:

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

## Migration

PCF HotSwap was previously called `pcf-reloader-transformer`. Once the new package is published, remove the old dependency with `npm uninstall pcf-reloader-transformer`, then follow [Installation](#installation). Replace the package name in `tsconfig.json` and any direct imports, including `/dist/` paths.

```diff
- "transform": "pcf-reloader-transformer",
+ "transform": "pcf-hotswap",
```

**Upgrading from 1.x?** Check the [compiler and activation changes](CHANGELOG.md#migrating-from-1x). Use `pcf-scripts start watch` for automatic reloads and leave `enabled` unset for normal PCF builds.
