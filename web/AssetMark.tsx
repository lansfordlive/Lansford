/** Official token artwork. Tokens without a reviewed file keep the letter mark. */
const art:Record<string,string>={USDG:'/assets/token-usdg.webp'};
const initials=(name:string)=>name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
export default function AssetMark({symbol,name}:{symbol?:string|null;name:string}){
 const src=symbol?art[symbol]:undefined;
 return src?<img className="asset-mark asset-token" src={src} width="44" height="44" alt=""/>:<span className="asset-mark" aria-hidden="true">{initials(name)}</span>;
}
