import fs from 'node:fs';import path from 'node:path';import solc from 'solc';
const settings={optimizer:{enabled:true,runs:200},evmVersion:'paris',outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}};
const run=(sources,onImport)=>{const input={language:'Solidity',sources,settings};const out=JSON.parse(solc.compile(JSON.stringify(input),{import:p=>{try{const contents=fs.readFileSync(path.join('node_modules',p),'utf8');onImport?.(p,contents);return {contents}}catch{return {error:'Import not found: '+p}}}}));const errors=(out.errors||[]).filter(e=>e.severity==='error');if(errors.length)throw Error(errors.map(e=>e.formattedMessage).join('\n'));return out.contracts};
const own=()=>({'Lansford.sol':{content:fs.readFileSync('contracts/Lansford.sol','utf8')}});
export function compile(extra={}){return run({...own(),...extra})}
/** Self-contained compiler input, with every import included, for block explorer verification. */
export function standardInput(){const sources=own();run(own(),(p,content)=>{sources[p]={content}});return {input:{language:'Solidity',sources,settings},compiler:'v'+solc.version().replace(/\.Emscripten.*$/,'')}}
if(process.argv[1]?.endsWith('/compile.mjs')){fs.mkdirSync('artifacts',{recursive:true});const contracts=compile()['Lansford.sol'];for(const [name,c]of Object.entries(contracts)){fs.writeFileSync(`artifacts/${name}.json`,JSON.stringify(c));console.log(name,c.evm.bytecode.object.length/2,'bytes')} }
