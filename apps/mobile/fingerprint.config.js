// What scripts/runtime.mjs counts as "native code": version numbers and generated folders aren't
module.exports = {
    sourceSkips: [ `ExpoConfigVersions`, `ExpoConfigRuntimeVersionIfString`, `PackageJsonScriptsAll`, `GitIgnore` ],
    extraSources: [ { type: `dir`, filePath: `native`, reasons: [ `plugins/add_widget.js copies it` ] } ],
    ignorePaths: [ `android/**/*`, `ios/**/*`, `runtime.json` ],
}
