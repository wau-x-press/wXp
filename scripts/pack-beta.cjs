// Packs the beta web build (dist/, built with WXP_CHANNEL=beta) into one file, wxp-beta-app.json.gz,
// that the Windows app downloads when you switch to wXp Beta (electron/main.cjs). Used by beta-app.yml.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const dist = path.join(__dirname, '..', 'dist'), out = process.argv[2] || 'wxp-beta-app.json.gz';
const files = {};
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else files[path.relative(dist, f).split(path.sep).join('/')] = fs.readFileSync(f).toString('base64'); } };
walk(dist);
if (!files['index.html']) throw new Error('dist/index.html missing: run the build first');
const build = (process.env.GITHUB_SHA || 'local').slice(0, 7), version = require('../package.json').version;
fs.writeFileSync(out, zlib.gzipSync(JSON.stringify({ version, build, files }), { level: 9 }));
console.log(`${out}: ${Object.keys(files).length} files, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB, ${version} build ${build}`);
