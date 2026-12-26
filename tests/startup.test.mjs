import test from 'node:test';import a from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import net from 'node:net';import {spawn} from 'node:child_process';import {once} from 'node:events';import {pathToFileURL} from 'node:url';import {setTimeout as delay} from 'node:timers/promises';import {version} from '../server/config.mjs';
for(const mode of ['direct','manager-import','symlink'])test(`HTTP startup works via ${mode}`,async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'lansford-start-')),root=path.resolve('.'),server=net.createServer();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 let entry=path.join(root,'server/start.mjs');if(mode==='symlink'){const link=path.join(temp,'active-app');fs.symlinkSync(root,link,'dir');entry=path.join(link,'server/start.mjs')}
 const args=mode==='manager-import'?['--input-type=module','-e',`await import(${JSON.stringify(pathToFileURL(entry).href)})`]:[entry];
 const child=spawn(process.execPath,args,{cwd:root,env:{...process.env,HOST:'127.0.0.1',PORT:String(port),SITE_URL:`http://localhost:${port}`,DATA_DIR:path.join(temp,'data'),MODELS_FILE:path.join(root,'content/models.json'),INFERHUB_API_KEY:'',VAST_API_KEY:''},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);let result;
 try{for(let i=0;i<80;i++){a.equal(child.exitCode,null,'Startup exited early: '+logs);try{const response=await fetch(`http://127.0.0.1:${port}/api/build`,{signal:AbortSignal.timeout(800)});if(response.ok){result=await response.json();break}}catch{}await delay(50)}a.equal(result?.version,version,logs);a.equal(result?.project,'lansford');a.match(logs,/listening/)}finally{if(child.exitCode===null){const exit=once(child,'exit');child.kill('SIGTERM');await exit}fs.rmSync(temp,{recursive:true,force:true})}
});
test('a wrong setting stops the process, even under a manager channel, and names it without its value',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'lansford-bad-')),child=spawn(process.execPath,['--input-type=module','-e',`process.on('message',()=>{});await import(${JSON.stringify(pathToFileURL(path.resolve('server/start.mjs')).href)})`],{env:{...process.env,DATA_DIR:temp,MODELS_FILE:path.resolve('content/models.json'),SETTLEMENT_TOKEN:'SETTLEMENT_TOKEN=0xsecretvalue',MAX_TOPUP_MICROS:''},stdio:['ignore','ignore','pipe','ipc']});
 let logs='';child.stderr.on('data',b=>logs+=b);const [code]=await once(child,'exit');fs.rmSync(temp,{recursive:true,force:true});a.equal(code,1);a.match(logs,/SETTLEMENT_TOKEN: the variable name was pasted/);a.match(logs,/MAX_TOPUP_MICROS: is blank/);a.ok(!logs.includes('secretvalue'));
});
