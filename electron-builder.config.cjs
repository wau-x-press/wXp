// Windows installer + portable zip, built from the same dist/ as the website.
const rel = require('./electron/release.json');
module.exports = {
  appId: 'com.wxp.estimating',
  productName: 'wXp',
  copyright: 'wXp',
  directories: { output: 'release' },
  files: ['electron/**', 'dist/**', 'package.json'],
  asar: true,
  publish: [{ provider: 'github', owner: rel.owner, repo: rel.repo, releaseType: 'release' }],
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }, { target: 'zip', arch: ['x64'] }],
    icon: 'public/icons/icon-512.png',
    artifactName: 'wXp-${version}-portable.${ext}',
  },
  nsis: {
    oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true, createStartMenuShortcut: true, shortcutName: 'wXp',
    artifactName: 'wXp-Setup-${version}.${ext}', deleteAppDataOnUninstall: false,
  },
};
