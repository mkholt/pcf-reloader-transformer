#!/usr/bin/env bash
# Build the packed plugin as a consumer, without patching the repository compiler.
set -euo pipefail
root=$PWD
project=$(mktemp -d)
trap 'node -e "require(\"node:fs\").rmSync(process.argv[1], { recursive: true })" "$project"' EXIT
npm pack --ignore-scripts --silent --pack-destination "$project"
cd "$project"
export POWERPLATFORM_CLI_TELEMETRY_OPTOUT=1
echo '{"name":"pcf-test","version":"1.0.0","private":true}' > package.json
# pcf-scripts currently requires TS 4 or 5. Keep its peers outside the TS 6 matrix.
npm install --no-audit --no-fund --ignore-scripts ./pcf-reloader-transformer-*.tgz \
  pcf-scripts@1.51.1 pcf-start@1.51.1 typescript@5.9.3 ts-patch@3.3.0 \
  @types/powerapps-component-framework@1.3.18 socket.io-client@4 \
  react@16.14.0 react-dom@16.14.0 @types/react@16 @types/react-dom@16 \
  @fluentui/react@8.121.1 eslint@8 @typescript-eslint/parser@8
node_modules/.bin/ts-patch install
cat > tsconfig.json <<'JSON'
{
  "extends": "./node_modules/pcf-scripts/tsconfig_base.json",
  "compilerOptions": {
    "types": ["powerapps-component-framework", "react"],
    "plugins": [{"transform":"pcf-reloader-transformer", "type":"config"}]
  }
}
JSON
echo '{"outDir":"./out/controls"}' > pcfconfig.json
echo '{"parser":"@typescript-eslint/parser"}' > .eslintrc.json
mkdir SampleComponent
for kind in standard virtual; do
  source=index
  libraries=''
  if [[ $kind == virtual ]]; then
    source=reactControl
    libraries='<platform-library name="React" version="16.14.0" /><platform-library name="Fluent" version="8.121.1" />'
  fi
  cp "$root/samples/$source.ts" SampleComponent/index.ts
  cat > SampleComponent/ControlManifest.Input.xml <<XML
<manifest>
  <control namespace="Test" constructor="SampleComponent" version="1.0.0" display-name-key="Sample" description-key="Sample" control-type="$kind">
    <property name="value" display-name-key="Value" of-type="SingleLine.Text" usage="bound" required="true" />
    <resources><code path="index.ts" order="1" />$libraries</resources>
  </control>
</manifest>
XML
  node_modules/.bin/pcf-scripts build
  bundle=out/controls/SampleComponent/bundle.js
  grep -q 'SampleComponent_reloaded_' "$bundle"
  if [[ $kind == virtual ]]; then
    grep -q 'Reactv16' "$bundle"
    grep -q 'FluentUIReactv81211' "$bundle"
  else
    grep -q 'controls/standardControl' "$bundle"
  fi
done
