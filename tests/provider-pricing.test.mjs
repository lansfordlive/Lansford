import test from 'node:test';
import assert from 'node:assert/strict';
import {chatCost,chatReservation,providers} from '../server/providers.mjs';

test('tiny paid requests reserve and settle the published minimum; old snapshots keep their minimum',()=>{
 const model={inputMicrosPerMillion:1,outputMicrosPerMillion:1,minimumChargeMicros:10};
 assert.equal(chatReservation(model,[{content:'Hi'}],1),10);
 assert.equal(chatCost(model,{prompt_tokens:150,completion_tokens:11}),10);
 assert.equal(chatCost({...model,minimumChargeMicros:undefined},{prompt_tokens:150,completion_tokens:11}),2);
 assert.throws(()=>chatCost(model,{cost:0.00001}),/Usage missing/);
});
test('chat requests enforce provider price caps and image requests do not inherit token pricing',async()=>{
 const original=globalThis.fetch;const calls=[];
 globalThis.fetch=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({})}};
 try{
  const p=providers({inferURL:'https://api.inferhub.dev/v1',inferKey:'test-only'});
  await p.infer('/chat/completions',{model:'test'},{inputMicrosPerMillion:500000,outputMicrosPerMillion:2000000});
  assert.equal(calls[0].options.headers['x-max-input-price'],'0.5');
  assert.equal(calls[0].options.headers['x-max-output-price'],'2');
  await p.infer('/images/generations',{model:'image'});
  assert.equal(calls[1].options.headers['x-max-input-price'],undefined);
 }finally{globalThis.fetch=original}
});
