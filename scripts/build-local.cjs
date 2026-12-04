const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/vendor/local/manifest.json')));
for(const entry of manifest){const bytes=fs.readFileSync(path.join(root,'assets/vendor/local',entry.file));if(crypto.createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error(`Dependency hash mismatch: ${entry.file}`);}
const {build}=require('./edition-builder.cjs');
const {html}=build('local');
fs.writeFileSync(path.join(root,'local.html'),html);
console.log('Built local.html with verified local libraries and network blocking.');
