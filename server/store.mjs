import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
export const hash=s=>createHash('sha256').update(s).digest('hex');
export const secret=()=>randomBytes(32).toString('base64url');
export class AppError extends Error{constructor(message,status=400){super(message);this.status=status}}
export const assert=(ok,msg,status=400)=>{if(!ok)throw new AppError(msg,status)};
export function store(file){
 if(file!==':memory:')fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
 const db=new DatabaseSync(file);db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
 db.exec(`CREATE TABLE IF NOT EXISTS schema_version(version INTEGER NOT NULL);INSERT INTO schema_version SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM schema_version);
 CREATE TABLE IF NOT EXISTS reconciliations(request TEXT PRIMARY KEY,evidence TEXT NOT NULL,providerref TEXT NOT NULL,cost INTEGER NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS accounts(owner TEXT PRIMARY KEY,balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0),created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS challenges(id TEXT PRIMARY KEY,owner TEXT NOT NULL,message TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(owner),csrf TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(owner),name TEXT NOT NULL,keyhash TEXT UNIQUE NOT NULL,prefix TEXT NOT NULL,ceiling INTEGER NOT NULL CHECK(ceiling>0),paused INTEGER NOT NULL DEFAULT 0,revoked INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(owner),card TEXT REFERENCES cards(id),idem TEXT NOT NULL,fingerprint TEXT NOT NULL,kind TEXT NOT NULL,reserved INTEGER NOT NULL CHECK(reserved>0),cost INTEGER,state TEXT NOT NULL,created INTEGER NOT NULL,response TEXT,metadata TEXT,UNIQUE(owner,idem));
 CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(owner),amount INTEGER NOT NULL,kind TEXT NOT NULL,ref TEXT,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS receipts(chain INTEGER NOT NULL,tx TEXT NOT NULL,logindex INTEGER NOT NULL,owner TEXT NOT NULL,amount INTEGER NOT NULL,kind TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(chain,tx,logindex));
 CREATE TABLE IF NOT EXISTS payment_orders(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(owner),amount INTEGER NOT NULL,expires INTEGER NOT NULL,claimed INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS outputs(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(owner),model TEXT NOT NULL,request TEXT NOT NULL,path TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS gpu(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(owner),card TEXT REFERENCES cards(id),request TEXT NOT NULL,providerid INTEGER UNIQUE,label TEXT NOT NULL,state TEXT NOT NULL,rate INTEGER NOT NULL,budget INTEGER NOT NULL,created INTEGER NOT NULL,deadline INTEGER NOT NULL,quote TEXT NOT NULL,ssh TEXT,details TEXT,last_error TEXT);`);
 // Additive migrations only, so an application rollback can keep using the same file.
 if(!db.prepare('PRAGMA table_info(cards)').all().some(x=>x.name==='total'))db.exec('ALTER TABLE cards ADD COLUMN total INTEGER');
 db.exec(`CREATE TABLE IF NOT EXISTS explanations(id TEXT PRIMARY KEY,key TEXT NOT NULL,owner TEXT NOT NULL,model TEXT NOT NULL,state TEXT NOT NULL,cost INTEGER NOT NULL,text TEXT,unmatched TEXT,dataasof INTEGER NOT NULL,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS explanations_day ON explanations(created);
 CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(owner),card TEXT,request TEXT NOT NULL,kind TEXT NOT NULL,state TEXT NOT NULL,provider TEXT,status_url TEXT,response_url TEXT,cancel_url TEXT,output TEXT,error TEXT,tries INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS media_state ON media(state);`);
 const get=(sql,...a)=>db.prepare(sql).get(...a),all=(sql,...a)=>db.prepare(sql).all(...a),run=(sql,...a)=>db.prepare(sql).run(...a);
 const txn=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}};
 const account=owner=>{run('INSERT OR IGNORE INTO accounts(owner,created) VALUES(?,?)',owner,Date.now());return get('SELECT * FROM accounts WHERE owner=?',owner)};
 const entry=(owner,amount,kind,ref)=>run('INSERT INTO ledger VALUES(?,?,?,?,?,?)',randomUUID(),owner,amount,kind,ref,Date.now());
 const dayStart=now=>Math.floor(now/86400000)*86400000;
 function spent(card,now=Date.now()){return Number(get(`SELECT COALESCE(SUM(CASE WHEN state='settled' THEN cost WHEN state='failed' THEN 0 ELSE reserved END),0) n FROM requests WHERE card=? AND created>=?`,card,dayStart(now)).n)}
 const spentTotal=card=>Number(get(`SELECT COALESCE(SUM(CASE WHEN state='settled' THEN cost WHEN state='failed' THEN 0 ELSE reserved END),0) n FROM requests WHERE card=?`,card).n);
 function reserve({owner,card=null,idem,fingerprint,kind,amount,metadata=null,now=Date.now()}){return txn(()=>{
  const old=get('SELECT * FROM requests WHERE owner=? AND idem=?',owner,idem);if(old){assert(old.fingerprint===fingerprint&&old.card===card&&old.kind===kind,'Idempotency key already used for another request',409);return {...old,replayed:true}}
  assert(Number.isSafeInteger(amount)&&amount>0,'Invalid reservation');
  const a=account(owner);assert(a.balance>=amount,'Not enough available credits',402);
  if(card){const c=get('SELECT * FROM cards WHERE id=? AND owner=?',card,owner);assert(c&&!c.revoked&&!c.paused,'Agent Card is paused or revoked',403);assert(spent(card,now)+amount<=c.ceiling,'Agent daily ceiling exceeded',402);assert(c.total==null||spentTotal(card)+amount<=c.total,'Agent total budget exceeded',402)}
  const id=randomUUID();run('UPDATE accounts SET balance=balance-? WHERE owner=?',amount,owner);entry(owner,-amount,'reservation',id);
  run('INSERT INTO requests(id,owner,card,idem,fingerprint,kind,reserved,state,created,metadata) VALUES(?,?,?,?,?,?,?,?,?,?)',id,owner,card,idem,fingerprint,kind,amount,'held',now,JSON.stringify(metadata));return get('SELECT * FROM requests WHERE id=?',id)
 })}
 function settle(id,cost,response,audit=null){return txn(()=>{const r=get('SELECT * FROM requests WHERE id=?',id);assert(r,'Request not found',404);if(r.state==='settled'||r.state==='failed')return r;
  assert(Number.isSafeInteger(cost)&&cost>=0&&cost<=r.reserved,'Actual cost needs manual reconciliation',409);
  if(audit)run('INSERT INTO reconciliations VALUES(?,?,?,?,?)',r.id,audit.digest,audit.ref,cost,Date.now());
  if(r.kind==='gpu')run('UPDATE gpu SET state=?,last_error=NULL WHERE request=?','settled',r.id);
  const refund=r.reserved-cost;run('UPDATE accounts SET balance=balance+? WHERE owner=?',refund,r.owner);if(refund)entry(r.owner,refund,'released',id);
  run('UPDATE requests SET state=?,cost=?,response=? WHERE id=?',cost===0?'failed':'settled',cost,JSON.stringify(response??null),id);return get('SELECT * FROM requests WHERE id=?',id)
 })}
 function credit({chain,tx,logindex,owner,amount,kind}){return txn(()=>{assert(Number.isSafeInteger(amount)&&amount>0,'Invalid credit');account(owner);const old=get('SELECT * FROM receipts WHERE chain=? AND tx=? AND logindex=?',chain,tx,logindex);if(old){assert(old.owner===owner,'Receipt belongs to another owner',409);return {duplicate:true,amount:old.amount}}
  run('INSERT INTO receipts VALUES(?,?,?,?,?,?,?)',chain,tx,logindex,owner,amount,kind,Date.now());run('UPDATE accounts SET balance=balance+? WHERE owner=?',amount,owner);entry(owner,amount,kind,tx);return {duplicate:false,amount}
 })}
 function session(owner){account(owner);const token=secret(),csrf=secret();run('INSERT INTO sessions VALUES(?,?,?,?)',hash(token),owner,csrf,Date.now()+86400000);return {token,csrf,owner}}
 function authenticate(req){
  const bearer=req.headers.authorization?.match(/^Bearer (lf_[A-Za-z0-9_-]{40,})$/)?.[1];
  if(bearer){const c=get('SELECT * FROM cards WHERE keyhash=?',hash(bearer));assert(c&&!c.paused&&!c.revoked,'Agent key invalid or paused',401);return {owner:c.owner,card:c.id}}
  const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('lf_session='))?.slice(11);assert(token,'Connect your wallet to continue',401);
  const s=get('SELECT * FROM sessions WHERE hash=? AND expires>?',hash(token),Date.now());assert(s,'Session expired; reconnect your wallet',401);return {owner:s.owner,csrf:s.csrf,sessionhash:s.hash}
 }
 function createCard(owner,name,ceiling,total=null){assert(typeof name==='string'&&name.trim().length>0&&name.length<=60,'Name must contain 1–60 characters');assert(Number.isSafeInteger(ceiling)&&ceiling>0&&ceiling<=1000000000,'Invalid daily limit');assert(total===null||(Number.isSafeInteger(total)&&total>=ceiling&&total<=100000000000),'Total budget must be at least the daily limit');const key='lf_'+secret(),id=randomUUID();run('INSERT INTO cards(id,owner,name,keyhash,prefix,ceiling,total,created) VALUES(?,?,?,?,?,?,?,?)',id,owner,name.trim(),hash(key),key.slice(0,11),ceiling,total,Date.now());return {id,key}}
 /** Where credits came from and where they went. Integer micros throughout. */
 function summary(owner){
  const credited=Object.fromEntries(all('SELECT kind,SUM(amount) n FROM receipts WHERE owner=? GROUP BY kind',owner).map(r=>[r.kind,Number(r.n)]));
  const used=all("SELECT kind,SUM(CASE WHEN state='settled' THEN cost ELSE 0 END) spent,SUM(CASE WHEN state NOT IN ('settled','failed') THEN reserved ELSE 0 END) held,COUNT(*) requests FROM requests WHERE owner=? GROUP BY kind",owner).map(r=>({kind:r.kind,spent:Number(r.spent),held:Number(r.held),requests:Number(r.requests)}));
  const agents=all("SELECT c.id,COALESCE(c.name,'You (wallet)') name,SUM(CASE WHEN r.state='settled' THEN r.cost ELSE 0 END) spent,SUM(CASE WHEN r.state NOT IN ('settled','failed') THEN r.reserved ELSE 0 END) held,COUNT(*) requests FROM requests r LEFT JOIN cards c ON c.id=r.card WHERE r.owner=? GROUP BY r.card ORDER BY spent DESC",owner).map(r=>({...r,spent:Number(r.spent),held:Number(r.held),requests:Number(r.requests)}));
  return {fromYield:credited.yield||0,fromTopup:credited.topup||0,spent:used.reduce((a,r)=>a+r.spent,0),held:used.reduce((a,r)=>a+r.held,0),services:used,agents};
 }
 function csrf(req,auth){if(auth.card)return;const a=Buffer.from(req.headers['x-csrf-token']||''),b=Buffer.from(auth.csrf||'');assert(a.length===b.length&&a.length>0&&timingSafeEqual(a,b),'Session check failed; reload and try again',403)}
 return {db,get,all,run,txn,account,spent,spentTotal,summary,reserve,settle,credit,session,authenticate,createCard,csrf,close:()=>db.close()};
}
