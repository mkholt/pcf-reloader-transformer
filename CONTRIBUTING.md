# Contributing to PCF HotSwap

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

Before the first PCF HotSwap release, confirm npm name availability and trusted publishing for the release workflow. If renaming the GitHub repository, update the repository URL in `package.json`, documentation links, badges and publisher configuration together. Verify the new package before deprecating the old one.

After CI passes, push a new version tag on the reviewed commit to trigger the [release workflow](.github/workflows/release.yml). Use `vMAJOR.MINOR.PATCH` for stable releases or add a prerelease suffix such as `-rc.1`.

| Git tag | npm version | npm dist-tag | GitHub Release |
| --- | --- | --- | --- |
| `v2.0.0-rc.1` | `2.0.0-rc.1` | `next` | Prerelease |
| `v2.0.0` | `2.0.0` | `latest` | Latest stable release |

To promote a release candidate, tag the same commit with the stable version.
