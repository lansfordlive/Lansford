import fs from 'node:fs';import {DatabaseSync,backup} from 'node:sqlite';
const [source,destination]=process.argv.slice(2);if(!source||!destination||fs.existsSync(destination))throw Error('Usage: backup.mjs existing-database new-backup-file');
const db=new DatabaseSync(source,{readOnly:true});try{await backup(db,destination);fs.chmodSync(destination,0o600)}finally{db.close()}
