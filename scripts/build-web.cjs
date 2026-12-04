const fs=require('node:fs'),path=require('node:path'),{build,copyAssets,root}=require('./edition-builder.cjs');
const output=path.join(root,'dist/web');
// Dedicated generated directory inside the repo; never point this at user data.
fs.rmSync(output,{recursive:true,force:true});fs.mkdirSync(output,{recursive:true});
const artifact=build('web');copyAssets(output,artifact.assets);fs.writeFileSync(path.join(output,'index.html'),artifact.html);
console.log('GP APP Mercados built in dist/web. No private loaders or client modules.');
