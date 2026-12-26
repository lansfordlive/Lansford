// Shared test doubles. Never imported by the product.
export const v2Vault=`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;
import {ERC20} from '@openzeppelin/contracts/token/ERC20/ERC20.sol';
import {ERC4626} from '@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol';
import {IERC20} from '@openzeppelin/contracts/token/ERC20/IERC20.sol';
contract Asset is ERC20 {constructor()ERC20('Test asset','TEST'){}function decimals()public pure override returns(uint8){return 6;}function mint(address to,uint n) external{_mint(to,n);}}
/// Mirrors the Morpho Vault V2 behavior that matters here: every max view returns zero while exits work up to free liquidity.
contract VaultV2Like is ERC4626 {
 uint256 public lent;
 constructor(IERC20 a)ERC4626(a)ERC20('Test vault','TV'){}
 function _decimalsOffset() internal pure override returns(uint8){return 12;}
 function totalAssets() public view override returns(uint256){return super.totalAssets()+lent;}
 function lend(address to,uint256 n) external {lent+=n;IERC20(asset()).transfer(to,n);}
 function maxDeposit(address) public pure override returns(uint256){return 0;}
 function maxWithdraw(address) public pure override returns(uint256){return 0;}
 function maxRedeem(address) public pure override returns(uint256){return 0;}
 function deposit(uint256 a,address to) public override returns(uint256){uint256 s=previewDeposit(a);_deposit(msg.sender,to,a,s);return s;}
 function withdraw(uint256 a,address to,address o) public override returns(uint256){uint256 s=previewWithdraw(a);_withdraw(msg.sender,to,o,a,s);return s;}
 function redeem(uint256 s,address to,address o) public override returns(uint256){uint256 a=previewRedeem(s);_withdraw(msg.sender,to,o,a,s);return a;}
}`;
const word=x=>BigInt(x).toString(16).padStart(64,'0');
export const capData=(collateral,lltv)=>'0x'+[0xe0,'0x'+'a'.repeat(40),'0x'+'b'.repeat(40),collateral,'0x'+'c'.repeat(40),'0x'+'d'.repeat(40),lltv,17].map(word).join('');
const USDG='0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168',A='0x'+'11'.repeat(20),B='0x'+'22'.repeat(20);
const lock=(function_name,timelock_seconds,is_abdicated=false)=>({function_name,timelock_seconds:String(timelock_seconds),is_abdicated});
const vault=(address,name,o)=>({address,name,...o});
// Totals, liquidity, fees and rates recorded from the public API on 2026-12-24. Collateral names are placeholders.
export const fixtureVaults=[
 vault('0x9e3a02c5b5AF0844E3DcD62c388db6cb89E7aACE','MEV Capital USDG',{total:'41648650342',free:'5499351862',week:.04621976651559158,recent:.04629846599668931,perf:null,mgmt:null,caps:[[A,'915000000000000000','30986136576','0x01'],[B,'915000000000000000','5499351985','0x02'],[B,'915000000000000000','5163162976','0x03']],forced:'0',fee:0}),
 vault('0x8c258F25fc6fBe3f01ccC828E2C3840A46a4a9A2','Yearn Stonk USDG',{total:'259845567243',free:'250669290496',week:.03177728859343468,recent:.0318,perf:'100000000000000000',mgmt:null,caps:[[B,'915000000000000000','250669290496','0x02'],[A,'770000000000000000','9176276747','0x04']],forced:'9176276747',fee:604800}),
 vault('0xd0dACE70434fF7567b108B5a8c2a36C150C830FE','Galaxy USDG RH Stock Tokens',{total:'98399673425',free:'154269781',week:.012888795694083166,recent:.0129,perf:null,mgmt:'15854895',caps:[[A,'770000000000000000','98245403644','0x05']],forced:'9842028254',fee:604800})
];
export async function morphoFixture(url){
 const u=new URL(url),p=u.pathname;
 if(p==='/v0/vaults-v1')return {data:[],cursor:null};
 if(p==='/v0/vaults-v2')return {data:fixtureVaults.map(v=>({chain_id:4663,vault_address:v.address,name:v.name,asset_address:USDG,curator:A,performance_fee_wad:v.perf,management_fee_wad:v.mgmt})),cursor:null};
 const token=p.match(/^\/v0\/tokens\/4663:(0x\w+)$/);if(token)return {data:{symbol:token[1].toLowerCase()===A?'COLL-A':'COLL-B'}};
 const v=fixtureVaults.find(x=>p.includes(x.address));if(!v)throw Error('Unexpected '+p);
 if(p.endsWith('/state'))return {data:{total_assets:v.total,withdrawable_assets:v.free,last_indexed_block:'145729276'}};
 if(p.endsWith('/apy-averages'))return {data:{apy:u.searchParams.get('lookback')==='six_hours'?v.recent:v.week}};
 if(p.endsWith('/withdrawal-options'))return {data:{idle_assets:'0',adapter_penalties:[{force_deallocatable_assets:v.forced,penalty_rate_wad:'0'}]}};
 if(p.endsWith('/allocations'))return {data:{allocations:[{caps:[...v.caps.map(([c,l,amount,id])=>({cap_type:'market_v1',market_id:id,expected_supply_assets:amount,cap_data:capData(c,l)})),{cap_type:'adapter',real_assets:v.total}]}]}};
 return {data:{asset:{address:USDG,decimals:6,symbol:'USDG'},gates:{send_shares:null,receive_shares:null,send_assets:null,receive_assets:null},governance:{timelocks:[lock('setPerformanceFee',v.fee),lock('setManagementFee',v.fee),lock('increaseAbsoluteCap',604800),lock('setReceiveAssetsGate',0,true),lock('setSendAssetsGate',v.fee),lock('setSendSharesGate',0,true),lock('setReceiveSharesGate',0,true)]}}};
}
