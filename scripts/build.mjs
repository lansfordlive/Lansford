import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {build} from 'vite';
import {version,manifest} from '../server/config.mjs';
execFileSync(process.execPath,['scripts/compile.mjs'],{stdio:'inherit'});
execFileSync('node_modules/.bin/tsc',['--noEmit'],{stdio:'inherit'});
await build({build:{chunkSizeWarningLimit:650,rollupOptions:{output:{manualChunks:{three:['three','three/addons/environments/RoomEnvironment.js'],react:['react','react-dom/client'],wallet:['ethers']}}}}});
fs.writeFileSync('dist/build.json',JSON.stringify({project:'lansford',version,builtAt:new Date().toISOString()},null,2));
fs.copyFileSync('content/status.json','dist/status.json');
for(const f of fs.readdirSync('dist/assets')){const file=path.join('dist/assets',f);if(/\.(js|css)$/.test(f))fs.writeFileSync(file+'.gz',gzipSync(fs.readFileSync(file),{level:9}))}
if(manifest.version!==version)throw Error('Version mismatch');
console.log(`Built Lansford ${version}`);
