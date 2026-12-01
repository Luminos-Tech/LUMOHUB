const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");
const sharedSrcRoot = path.resolve(monorepoRoot, "packages/family-shared/src");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];
config.resolver.unstable_enableSymlinks = true;
config.resolver.unstable_enablePackageExports = true;

const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Expo Router 4 uses the CommonJS namespace. Version 9 exports it as default.
  if (moduleName === "query-string" && /[\\/]node_modules[\\/]expo-router[\\/]/.test(context.originModulePath)) {
    return context.resolveRequest(context, path.join(projectRoot, "src/lib/expo-router-query-string.js"), platform);
  }
  const isSharedOrigin =
    typeof context.originModulePath === "string" &&
    path.resolve(context.originModulePath).startsWith(sharedSrcRoot);

  if (isSharedOrigin && moduleName.startsWith(".") && moduleName.endsWith(".ts")) {
    const stripped = moduleName.slice(0, -3);
    if (originalResolveRequest) {
      return originalResolveRequest(context, stripped, platform);
    }
    return context.resolveRequest(context, stripped, platform);
  }
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, {
  input: "./global.css",
  projectRoot,
});
