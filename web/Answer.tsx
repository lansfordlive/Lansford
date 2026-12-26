import {ReactNode} from 'react';

/** Bold, italic and inline code. Everything stays plain React text, so an answer can never inject markup or links. */
function inline(text:string):ReactNode[]{
 return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*\*)/g).map((p,i)=>/^`.+`$/.test(p)?<code key={i}>{p.slice(1,-1)}</code>:/^\*\*.+\*\*$/.test(p)?<strong key={i}>{inline(p.slice(2,-2))}</strong>:/^\*.+\*$/.test(p)?<em key={i}>{p.slice(1,-1)}</em>:p);
}
const cells=(line:string)=>line.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim());
const bullet=/^\s*[-*•]\s+/,number=/^\s*\d+[.)]\s+/,row=/^\s*\|.*\|\s*$/,rule=/^\s*\|?[\s:|-]+\|?\s*$/;
/** The small part of Markdown that chat models use. Anything else is shown as written. */
export default function Answer({text}:{text:string}){
 const lines=text.replace(/\r/g,'').split('\n'),out:ReactNode[]=[];let i=0;
 while(i<lines.length){
  const line=lines[i],key=out.length;
  if(!line.trim()){i++;continue}
  if(/^\s*```/.test(line)){const code:string[]=[];i++;while(i<lines.length&&!/^\s*```/.test(lines[i]))code.push(lines[i++]);i++;out.push(<pre key={key}>{code.join('\n')}</pre>);continue}
  const h=line.match(/^\s*(#{1,6})\s+(.*)$/);if(h){out.push(<h3 key={key} className={h[1].length>2?'minor':undefined}>{inline(h[2])}</h3>);i++;continue}
  if(/^\s*(-{3,}|\*{3,})\s*$/.test(line)){out.push(<hr key={key}/>);i++;continue}
  if(row.test(line)&&rule.test(lines[i+1]||'')&&/-/.test(lines[i+1])){const head=cells(line),body:string[][]=[];i+=2;while(i<lines.length&&row.test(lines[i]))body.push(cells(lines[i++]));out.push(<div className="answer-table" key={key}><table><thead><tr>{head.map((c,n)=><th key={n}>{inline(c)}</th>)}</tr></thead><tbody>{body.map((r,n)=><tr key={n}>{r.map((c,k)=><td key={k}>{inline(c)}</td>)}</tr>)}</tbody></table></div>);continue}
  const kind=bullet.test(line)?bullet:number.test(line)?number:null;
  if(kind){const start=Number(line.match(/\d+/)?.[0]||1),items:string[]=[];while(i<lines.length){if(kind.test(lines[i]))items.push(lines[i].replace(kind,''));else if(lines[i].trim()&&/^\s{2,}/.test(lines[i])&&items.length)items[items.length-1]+='\n'+lines[i].trim().replace(bullet,'– ');else break;i++}const li=items.map((t,n)=><li key={n}>{inline(t)}</li>);out.push(kind===bullet?<ul key={key}>{li}</ul>:<ol key={key} start={start}>{li}</ol>);continue}
  const p:string[]=[line];i++;while(i<lines.length&&lines[i].trim()&&!/^\s*(#{1,6}\s|```)/.test(lines[i])&&!bullet.test(lines[i])&&!number.test(lines[i])&&!row.test(lines[i]))p.push(lines[i++]);out.push(<p key={key}>{inline(p.join('\n'))}</p>);
 }
 return <div className="answer">{out}</div>;
}
