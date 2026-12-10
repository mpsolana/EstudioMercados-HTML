// Explicit allowlist: never package source folders, workbooks, .git or test fixtures.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),output=path.join(root,'local-release');
execFileSync(process.execPath,[path.join(__dirname,'build-local.cjs')],{stdio:'inherit'});
// Recreate only this fixed generated directory; stale public assets must not survive a rebuild.
fs.rmSync(output,{recursive:true,force:true});fs.mkdirSync(output,{recursive:true});
const {build,copyAssets}=require('./edition-builder.cjs');
const artifact=build('local');copyAssets(output,artifact.assets);
fs.copyFileSync(path.join(root,'local.html'),path.join(output,'local.html'));
fs.copyFileSync(path.join(root,'README.local.md'),path.join(output,'LEEME.md'));
fs.copyFileSync(path.join(root,'README.editions.md'),path.join(output,'Dos versiones GP APP.md'));
const shortcut=fs.readFileSync(path.join(root,'scripts/Crear acceso GP APP.vbs'),'utf8');
fs.writeFileSync(path.join(output,'Crear acceso GP APP.vbs'),shortcut.replace('@VERSION@',require('./local-version.json').version));
console.log('Local package prepared in local-release. Distribute the entire folder.');
