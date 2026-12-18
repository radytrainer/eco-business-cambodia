// Firebase (visitor statistics) is built into the Android app only. On iOS it needs dynamic frameworks
// (expo-build-properties: ios.useFrameworks) and a GoogleService-Info.plist; linking it without them breaks the build.
module.exports = {
  dependencies: {
    '@react-native-firebase/app': { platforms: { ios: null } },
    '@react-native-firebase/analytics': { platforms: { ios: null } },
  },
};
