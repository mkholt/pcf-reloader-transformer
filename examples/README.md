# PCF reload verification

These are two runnable PCF projects, not the compiler fixtures in `samples/`. Each binds a single-line text column named `value`, returns edits through `getOutputs()`, calls `notifyOutputChanged()`, and raises the `onEdit` manifest event when the host provides it.

| Workspace | PCF project | UI |
| --- | --- | --- |
| `standard` | [ReloadExamples.StandardText](standard/StandardText/index.ts) | Native HTML text input in the PCF container |
| `virtual` | [ReloadExamples.VirtualText](virtual/VirtualText/index.ts) | Fluent UI `TextField` returned to the host as a React element |

Both use `pcf-scripts` 1.51.1 and TypeScript 5.9.3. The virtual manifest requests the platform's React 16.14.0 and Fluent UI 8.121.1 libraries. Fluent UI is a dependency of the example text field, not the reloader. The integration test loads the example’s installed Fluent UI browser build and checks the React and Fluent versions against the manifest. The projects share a separate npm workspace, lockfile and compiler under `examples/`.

## Run the automated check

From the repository root with Node 22.15+ (22.x), 24.x or 26.x and npm:

```sh
npm ci --include=dev
npm run test:pcf
```

This needs npm registry access, not a Power Apps account or .NET. It builds and packs this checkout, installs the tarball in a temporary copy of the projects, patches only that copy's TypeScript compiler, and compiles the standard project with `pcf-scripts start` and the virtual project with `pcf-scripts start watch`. Only the external harness process is stubbed; the test sets `wsAddress` in the temporary configs without overriding activation. The test loads the webpack bundles from a loopback server into jsdom. A small PCF host supplies React, Fluent UI, registration, and field updates. A Socket.IO server sends the BrowserSync `browser:reload` event. The suite also simulates Puddle page API v1, including delayed refreshes and a mix of overridden and ordinary bundle requests. Neither Puddle nor Fiddler is required for these tests.

The test edits three instances on one page, checks each bound value before and after reload, verifies disabled mode and cleanup, and deliberately returns a missing script for each manual retry test. Script load errors are expected during the error and retry tests. Separate development and production builds must register both controls without reloader code. This simulation doesn't replace checking the real test harness and model-driven form.

## Run a reference control

After the root `npm ci`, run:

```sh
npm run setup:pcf
cd examples
npm start --workspace standard
```

Open `http://localhost:8181` if the PCF harness doesn't open automatically. Stop with Ctrl+C before switching projects: both use port 8181. Run the following from `examples/`:

| Project | Compile once and serve | Recompile on changes |
| --- | --- | --- |
| Standard | `npm start --workspace standard` | `npm run watch --workspace standard` |
| Virtual | `npm start --workspace virtual` | `npm run watch --workspace virtual` |

Both commands inject the reloader. In watch mode, edit the label in the matching `index.ts` and save. Look for a successful rebuild and BrowserSync reload. The harness can refresh the whole page itself; use the form check below to verify **in-place** reload.

`setup:pcf` installs the local tarball without saving it as a registry dependency, then patches `examples/node_modules/typescript`. Rerun it from the root after changing the transformer or reinstalling example dependencies. It does not patch the root compiler. Generated `ManifestTypes.d.ts` files appear under each control's `generated/` directory on build.

## Verify on a development form

1. From `examples/`, run `npm run build:production --workspaces`. To use an existing development solution, reference `standard/StandardText.pcfproj` and `virtual/VirtualText.pcfproj`. You can verify the project files locally with `dotnet build standard/StandardText.pcfproj -c Release` and `dotnet build virtual/VirtualText.pcfproj -c Release`. Run setup first: the MSBuild projects use the workspace's npm installation.
2. Use your normal solution process to install the **uninstrumented** controls in a sandbox. Add two standard instances and one virtual instance on separate single-line text columns of a test form. Use different field values, including an empty field. If supported by the host, attach an `onEdit` handler to observe edits.
3. In `examples/`, start the first project with `npm start --workspace standard`. Once it is serving, stop it with Ctrl+C to leave its instrumented bundle on disk. Start `npm run watch --workspace virtual` to build the other project and run the harness. Choose one of the following for each bundle in the test browser:

   - **[Puddle (experimental)](../README.md#puddle-experimental)**: scan the two `out/controls` folders, select the local builds for `ReloadExamples.StandardText` and `ReloadExamples.VirtualText`, and save the overrides. Each `bundle.js` below has a compiled `ControlManifest.xml` next to it. No Fiddler rule is needed.
   - **[Fiddler](../README.md#fiddler)**: use AutoResponder to map each bundle request to the corresponding file below.

   | Control | Local file relative to `examples/` |
   | --- | --- |
   | StandardText | `standard/out/controls/StandardText/bundle.js` |
   | VirtualText | `virtual/out/controls/VirtualText/bundle.js` |

4. Reload the form once to load the local bundles. Verify the refresh buttons and the `BrowserSync connected` console messages. Repeat the following with each watcher:

   - Edit each field, then change the watched control's label and save the source file. Verify that the new label appears without a form refresh, each field keeps its own latest host value, and subsequent edits still reach the correct column. Reloading preserves host-supplied values, not arbitrary private component state.
   - Check that `onEdit` fires once per edit, not during rendering or reload. Disable a field and verify it no longer accepts edits.
   - Click one refresh button. Only that instance should reload. With Puddle, pause polling and verify a new build still appears after refresh. If Puddle reports `unavailable`, the existing field should remain usable; restore access and click refresh again. With Fiddler, simulate a failed script request, restore the mapping and select **Try again**. Verify the input recovers.
   - Introduce a temporary type error in the watched project. Confirm the build fails, fix it, and verify the next successful build reloads. Navigate between records and check for stale values, duplicate callbacks or connections left behind by destroyed instances.

5. Stop the watcher, remove the Puddle overrides or Fiddler mappings, and run `npm run build:production --workspaces` again. Check the unmodified form without the local server. No reload buttons or BrowserSync connections should appear.

**Do not deploy harness output.** Both projects configure `pcf-reloader-transformer` directly, with `enabled` omitted. `start` and `watch` launch the PCF harness; `build`, `build:dev`, `build:production`, `rebuild` and MSBuild skip injection. All modes write to the same output directories. Stop the harness and rebuild before packaging.
