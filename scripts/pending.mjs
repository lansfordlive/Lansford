// Read-only operator list: credits still on hold and the evidence each one needs.
import path from 'node:path';import {DatabaseSync} from 'node:sqlite';import {configuration} from '../server/config.mjs';
const db=new DatabaseSync(path.join(configuration().data,'lansford.sqlite'),{readOnly:true});
try{
 const rows=db.prepare("SELECT r.id,r.kind,r.state,r.reserved,r.created,g.providerid,g.state gpu FROM requests r LEFT JOIN gpu g ON g.request=r.id WHERE r.state NOT IN ('settled','failed') ORDER BY r.created").all();
 console.log(rows.length?`${rows.length} request(s) on hold, ${(rows.reduce((a,r)=>a+r.reserved,0)/1e6).toFixed(6)} credits in total.`:'Nothing is on hold.');
 for(const r of rows)console.log(`${r.id}  ${r.kind}  ${(r.reserved/1e6).toFixed(6)}  ${new Date(r.created).toISOString()}  ${r.kind==='gpu'?`GPU ${r.gpu}, instance ${r.providerid??'unknown'}`:r.state}`);
 if(rows.length)console.log('Settle a reviewed item with scripts/reconcile.mjs. See README, Provider reconciliation.');
}finally{db.close()}
