import {application} from './index.mjs';
import {configuration,configurationProblems,version} from './config.mjs';

// A process manager imports its target rather than running it as argv[1].
// This dedicated entrypoint always starts the server; index.mjs remains importable by tests.
// Exit on any startup failure. Otherwise a process manager keeps an idle process and reports it as online.
const problems=configurationProblems();
if(problems.length){console.error(`Lansford ${version} did not start. Fix these settings:\n- ${problems.join('\n- ')}`);process.exit(1)}
let c,app;
try{c=configuration();app=application(c)}catch(error){console.error(`Lansford ${version} did not start: ${error.message}`);process.exit(1)}
app.server.once('error',error=>{
 console.error(`Lansford startup failed: ${error.code||error.name}`);
 app.close();
 process.exit(1);
});
app.server.listen(c.port,c.host,()=>console.log(`Lansford ${version} listening at ${c.host}:${c.port}`));
let closing=false;
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{
 if(closing)return;
 closing=true;
 app.server.close(()=>{app.close();process.exit(0)});
 const deadline=setTimeout(()=>process.exit(1),15000);
 deadline.unref();
});
