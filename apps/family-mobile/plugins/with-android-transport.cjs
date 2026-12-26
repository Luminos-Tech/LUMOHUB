const { withAndroidManifest } = require("expo/config-plugins");

module.exports = (config) => withAndroidManifest(config, (result) => {
  const manifest = result.modResults.manifest;
  for (const permission of manifest["uses-permission"] ?? []) {
    if (permission.$["android:name"] === "android.permission.BLUETOOTH_SCAN") {
      permission.$["android:usesPermissionFlags"] = "neverForLocation";
    }
    if (permission.$["android:name"] === "android.permission.ACCESS_FINE_LOCATION") {
      permission.$["android:maxSdkVersion"] = "30";
    }
  }
  const profile = process.env.EAS_BUILD_PROFILE;
  if (profile !== "development") {
    const application = manifest.application?.[0];
    if (application) application.$["android:usesCleartextTraffic"] = "false";
  }
  return result;
});
