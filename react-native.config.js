const variant = process.env.WHERE_IS_IT_ANDROID_BETA;
const localBeta = variant === "preview" || variant === "play";

module.exports = localBeta ? {
  dependencies: {
    "react-native-google-mobile-ads": { platforms: { android: null } },
    "react-native-purchases": { platforms: { android: null } },
  },
} : {};
