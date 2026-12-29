const { withAppBuildGradle } = require("expo/config-plugins");

module.exports = ({ config }) => {
  const variant = process.env.WHERE_IS_IT_ANDROID_BETA;
  if (variant !== "preview" && variant !== "play") return config;

  const preview = variant === "preview";
  const betaConfig = {
    ...config,
    name: preview ? "Where Is It? Beta" : config.name,
    scheme: preview ? "whereisit-preview" : config.scheme,
    android: {
      ...config.android,
      package: preview ? "com.azrail2122.wheredidiputthat.preview" : config.android.package,
      allowBackup: false,
      permissions: ["android.permission.CAMERA"],
      blockedPermissions: [
        "android.permission.INTERNET",
        "android.permission.RECORD_AUDIO",
        "android.permission.SYSTEM_ALERT_WINDOW",
        "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "com.google.android.gms.permission.AD_ID",
        "com.android.vending.BILLING",
      ],
    },
    plugins: (config.plugins ?? []).flatMap((plugin) => {
      if (!Array.isArray(plugin)) return [plugin];
      const [name, options] = plugin;
      if (name === "react-native-google-mobile-ads") return [];
      if (name === "expo-camera") return [[name, { ...options, recordAudioAndroid: false }]];
      if (name === "expo-image-picker") return [[name, { ...options, microphonePermission: false }]];
      return [plugin];
    }),
    extra: { ...config.extra, localOnlyBeta: true },
  };

  if (preview) return betaConfig;
  return withAppBuildGradle(betaConfig, (gradle) => {
    // Prebuild's default release config uses the Expo debug key.
    const contents = gradle.modResults.contents;
    const release = /(^[ \t]*release\s*\{[\s\S]*?\n[ \t]*signingConfig\s+)signingConfigs\.debug[ \t]*$/m;
    if (!release.test(contents) && !contents.includes("signingConfig null // Play upload signing is separate")) {
      throw new Error("Could not verify the Play beta release signing block.");
    }
    gradle.modResults.contents = contents.replace(
      release,
      "$1null // Play upload signing is separate",
    );
    return gradle;
  });
};
