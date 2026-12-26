import {AppError} from './store.mjs';
export async function fetchJSON(url,options={},timeout=20000){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(timeout)});
 if(!r.ok){const e=new AppError(`Upstream returned ${r.status}`,r.status===429?429:502);e.upstream=r.status;throw e}
 return r.json();
}
/** Address used for rate limits. X-Forwarded-For is read only when the direct peer is a local reverse proxy. */
export function clientAddress(req,hops=1){
 const peer=req.socket.remoteAddress||'unknown',local=/^(::1|(::ffff:)?127\.)/.test(peer);
 let ip=peer;
 if(local&&hops>0){const chain=String(req.headers['x-forwarded-for']||'').split(',').map(x=>x.trim()).filter(Boolean),found=chain[chain.length-hops];if(found&&/^[0-9a-fA-F:.]{3,45}$/.test(found))ip=found}
 ip=ip.replace(/^::ffff:/,'');
 // One IPv6 customer normally controls a whole /64.
 if(ip.includes(':')&&ip!=='::1'){const [head,tail]=ip.split('::'),h=head?head.split(':'):[],t=tail?tail.split(':'):[];const full=ip.includes('::')?[...h,...Array(Math.max(0,8-h.length-t.length)).fill('0'),...t]:h;ip=full.slice(0,4).map(x=>x.replace(/^0+(?=.)/,'')).join(':')+'::/64'}
 return ip;
}
