// app.json stays the source of truth for everything. The one thing a build can change is
// whether the release build is shrunk (R8 plus resource shrinking). That is its own build,
// because a shrunk build that crashes on launch would leave him stuck with no way back,
// so it must never ride along with a normal build.
const base = require('./app.json');

module.exports = () => {
  const cfg = JSON.parse(JSON.stringify(base));
  if (process.env.AJAZA_SHRINK !== '1') return cfg;
  cfg.expo.plugins = cfg.expo.plugins.map((plugin) => {
    if (Array.isArray(plugin) && plugin[0] === 'expo-build-properties') {
      return [
        'expo-build-properties',
        {
          ...plugin[1],
          android: { ...plugin[1].android, enableProguardInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true },
        },
      ];
    }
    return plugin;
  });
  return cfg;
};
