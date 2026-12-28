const stockfishManifest = require("./src/shared/constants/stockfishManifest.json");

const DEFAULT_ARTIFACT_NAME = "${productName}-${version}-${os}-${arch}.${ext}";

function buildExtraResourcesForOs(targetOs) {
  const osTargets = stockfishManifest.targets.filter((target) => target.os === targetOs);
  const hasSingleUniversalTarget = osTargets.length === 1;
  const targetSubdir = hasSingleUniversalTarget ? osTargets[0].relativeDir : `${targetOs}-\${arch}`;
  const resourceSubpath = `${stockfishManifest.resourcesDir}/${targetSubdir}`;

  return [
    {
      from: resourceSubpath,
      to: resourceSubpath,
      filter: ["**/*"],
    },
  ];
}

module.exports = {
  appId: "io.github.antoniopedro9.localfish",
  productName: "Localfish",
  artifactName: DEFAULT_ARTIFACT_NAME,

  directories: {
    output: "dist",
  },

  files: ["out/**/*", "package.json"],

  electronFuses: {
    runAsNode: false,
    enableCookieEncryption: true,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    resetAdHocDarwinSignature: true,
  },

  linux: {
    target: ["AppImage"],
    maintainer: "Antônio Pedro <AntonioPedro9@users.noreply.github.com>",
    category: "Game",
    extraResources: buildExtraResourcesForOs("linux"),
  },

  win: {
    target: ["nsis", "portable"],
    extraResources: buildExtraResourcesForOs("win32"),
  },

  mac: {
    target: ["dmg", "zip"],
    category: "public.app-category.games",
    hardenedRuntime: true,
    gatekeeperAssess: false,
    entitlements: "build/entitlements.mac.plist",
    entitlementsInherit: "build/entitlements.mac.plist",
    extraResources: buildExtraResourcesForOs("darwin"),
  },

  nsis: {
    artifactName: "${productName}-${version}-${os}-${arch}-setup.${ext}",
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
  },

  portable: {
    artifactName: "${productName}-${version}-${os}-${arch}-portable.${ext}",
  },
};
