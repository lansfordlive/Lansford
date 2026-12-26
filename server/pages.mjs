// Per-route titles, descriptions and share metadata. The client router uses the same list for document titles.
import pages from '../content/pages.json' with {type:'json'};
export {pages};
const esc=s=>String(s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
export function renderShell(template,site,path){
 const known=pages[path],page=known||{title:'Page not found',description:'This Lansford page does not exist.'};
 const title=path==='/'?`Lansford — ${page.title}`:`${page.title} — Lansford`,url=site+(path==='/'?'/':path);
 const tags=[`<title>${esc(title)}</title>`,`<meta name="description" content="${esc(page.description)}"/>`,
  known&&!path.startsWith('/app')?`<link rel="canonical" href="${esc(url)}"/>`:'<meta name="robots" content="noindex"/>',
  `<meta property="og:type" content="website"/>`,`<meta property="og:site_name" content="Lansford"/>`,`<meta property="og:title" content="${esc(title)}"/>`,`<meta property="og:description" content="${esc(page.description)}"/>`,`<meta property="og:url" content="${esc(url)}"/>`,
  `<meta property="og:image" content="${esc(site)}/assets/share.png"/>`,`<meta property="og:image:width" content="1200"/>`,`<meta property="og:image:height" content="630"/>`,`<meta property="og:image:alt" content="Lansford: a new purpose for your yield"/>`,
  `<meta name="twitter:card" content="summary_large_image"/>`,`<meta name="twitter:site" content="@Lansfordlive"/>`].join('');
 return template.replace(/<meta name="description"[^>]*>/,'').replace(/<title>[^<]*<\/title>/,()=>tags);
}
