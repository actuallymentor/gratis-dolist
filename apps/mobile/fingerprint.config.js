// What scripts/runtime.mjs counts as "native code": version numbers and generated folders aren't
module.exports = {
    sourceSkips: [ `ExpoConfigVersions`, `ExpoConfigRuntimeVersionIfString`, `PackageJsonScriptsAll`, `GitIgnore` ],
    ignorePaths: [ `android/**/*`, `ios/**/*`, `runtime.json` ],
}
