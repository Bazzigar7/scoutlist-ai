// Scoutlist • a bounded, read-only discovery endpoint for public creator research.
// No user credentials, cookies, private data or metered API keys are required.
const enc=encodeURIComponent, cut=(v,n=145)=>String(v||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const base='https://api.fxtwitter.com/2/',ua='ScoutlistResearch/1.0 (https://github.com/Bazzigar7/scoutlist-ai)';
async function get(url,ms=4700){
 const res=await fetch(url,{headers:{'User-Agent':ua,Accept:'application/json'},signal:AbortSignal.timeout(ms)});
 if(!res.ok)throw Error('HTTP '+res.status);
 let j=await res.json();if(Number(j?.code)>=400)throw Error('API '+Number(j.code));return j;
}
async function parallel(items,num,fn){
 let i=0;await Promise.all(Array.from({length:Math.min(items.length,num)},async()=>{while(i<items.length){let n=i++;await fn(items[n],n)}}))
}
function counts(obj,k){obj[k]=(obj[k]||0)+1}
function topics(s){return s.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter(t=>t.length>1&&!['and','with','for','the','from'].includes(t)).slice(0,8).map(t=>t.length>4?t.replace(/s$/,''):t)}
async function search(q,min,max,face){
 const words=topics(q),seen=new Map(),sources={},checks={};
 const relevant=(s)=>words.some(w=>String(s||'').toLowerCase().includes(w));
 function add(h,key,label,url,weight=1){
   h=String(h||'').trim().replace(/^@/,'');
   if(!/^\w{1,15}$/.test(h)||/^(?:i|search|home|share|intent|twitter|about|x|hashtag|messages|explore|settings|notifications|privacy|login|signup)$/i.test(h)||!/^https:\/\//.test(url))return;
   const id=h.toLowerCase(),a=seen.get(id)||{h,refs:[],weight:0};if(a.refs.some(r=>r.url===url))return;
   a.refs.push({key,label:cut(label),url});a.weight+=weight;seen.set(id,a);counts(sources,key)
 }
 function links(text,key,title,url,weight){
  for(const m of String(text).matchAll(/(?:^|[^\w.])(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/@?(\w{1,15})(?=\/|[?\s#.,!)]|$)(?:\/status\/(\d{10,22}))?/gi)){
    add(m[1],key,title,m[2]?'https://x.com/'+m[1]+'/status/'+m[2]:url,weight+(m[2]?1:0))
  }
 }
 async function source(key,fn){sources[key]=0;try{await fn(key)}catch(e){if(!sources[key])sources[key]=e.message?.startsWith('HTTP')?e.message:'Unavailable'}}
 if(/^@\w{1,15}$/.test(q))add(q,'Direct','X profile','https://x.com/'+q.slice(1),9);
 else await Promise.all([
 source('DEV',async key=>{
  let tag=q.toLowerCase().replace(/[^a-z0-9]/g,'');if(!tag)return;
  let data=await get('https://dev.to/api/articles?tag='+enc(tag)+'&per_page=70');
  for(const p of data)if(p.user?.twitter_username&&!p.organization)add(p.user.twitter_username,key,p.title,p.url,4)
 }),
 source('Discussions',async key=>{
  let j=await get('https://hn.algolia.com/api/v1/search_by_date?tags=comment&query='+enc(q+' x.com')+'&hitsPerPage=100');
  for(const p of j.hits||[])if(relevant(p.comment_text))links(p.comment_text,key,p.story_title,'https://news.ycombinator.com/item?id='+p.objectID,1)
 }),
 source('Podcast',async key=>{
  let a=await get('https://itunes.apple.com/search?term='+enc(q)+'&media=podcast&entity=podcastEpisode&country=us&limit=100');
  for(const p of a.results||[]){if(!relevant(p.trackName+' '+p.collectionName+' '+p.description))continue;links(p.description||p.shortDescription,key,p.trackName,p.trackViewUrl||p.collectionViewUrl,1)}
 }),
 source('HN',async key=>{
  let a=await get('https://hn.algolia.com/api/v1/search_by_date?tags=story&query='+enc(q+' x.com')+'&hitsPerPage=60');
  for(const p of a.hits||[])if(relevant(p.title))links(p.url,key,p.title,'https://news.ycombinator.com/item?id='+p.objectID,2)
 }),
 source('GitHub',async key=>{
  let j=await get('https://api.github.com/search/repositories?q='+enc(q+' in:name,description stars:>5')+'&per_page=22');
  const repos=(j.items||[]).filter(x=>x.owner?.type==='User'&&!x.fork).slice(0,7);
  await parallel(repos,3,async p=>{
    try{let u=await get('https://api.github.com/users/'+enc(p.owner.login),2000);if(u.twitter_username)add(u.twitter_username,key,p.full_name+' · '+cut(p.description,85),p.html_url,5)}catch{}
  })
 }),
 source('Wikipedia',async key=>{
  let a=await get('https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch='+enc(q+' "is a"')+'&gsrlimit=36&prop=pageprops&ppprop=wikibase_item',3200);
  let ids=Object.values(a.query?.pages||{}).map(r=>r.pageprops?.wikibase_item).filter(id=>/^Q\d+$/.test(id));
  if(!ids.length)return;
  let entities=await get('https://www.wikidata.org/w/api.php?action=wbgetentities&props=claims%7Clabels&languages=en&format=json&ids='+ids.join('%7C'),3700);
  for(let e of Object.values(entities.entities||{})){
   const claim=k=>e.claims?.[k]?.[0]?.mainsnak?.datavalue?.value;
   if(claim('P31')?.id==='Q5'&&!claim('P570')&&claim('P2002'))add(claim('P2002'),key,e.labels?.en?.value,'https://www.wikidata.org/wiki/'+e.id,2)
  }
 })
 ]);
 let ranked=[...seen.values()].sort((a,b)=>b.weight-a.weight);
 let candidates=[],unresolved=[],out=0;const cache=new Map()
 const picked=[],bins=new Map();
 for(let a of ranked){let key=a.refs[0].key;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(a)}
 for(let i=0;i<20&&picked.length<15;i++)for(const group of bins.values())if(group[i]&&picked.length<15)picked.push(group[i])
 await parallel(picked,5,async a=>{
   let data;try{data=await get(base+'profile/'+a.h+'?about_account=1',3200)}catch(e){counts(checks,'Profile '+(e.message.startsWith('HTTP')?e.message:'unavailable'))}
   let u=data?.profile||data?.user;
   if(!u?.screen_name){
     try{
      let t=await get(base+'profile/'+a.h+'/statuses?count=45&with_replies=1',4200);
      cache.set(a.h.toLowerCase(),t);
      let own=t.results?.find(t=>t.author?.screen_name?.toLowerCase()===a.h.toLowerCase());
      u=own?.author||t.profile;
      counts(checks,u?'Author from timeline':'No author')
     }catch(e){counts(checks,'Timeline '+(e.message.startsWith('HTTP')?e.message:'unavailable'))}
   }
   if(!u?.screen_name){
     let post=a.refs.map(r=>r.url.match(/^https:\/\/x\.com\/\w+\/status\/(\d+)/)?.[1]).find(Boolean);
     if(post)try{let result=await get(base+'status/'+post,2800);u=result.status?.author;counts(checks,'Author from post')}catch(e){counts(checks,'Post unavailable')}
   }
   if(!u?.screen_name&&!cache.has(a.h.toLowerCase())){
     try{let m=await get(base+'profile/'+a.h+'/media?count=5',2300);
     u=m.results?.find(t=>t.author?.screen_name?.toLowerCase()===a.h.toLowerCase())?.author;
     if(u)counts(checks,'Author from media')}catch(e){counts(checks,'Media '+(e.message.startsWith('HTTP')?e.message:'unavailable'))}
   }
   if(!u||!Number.isInteger(u.followers)||String(u.screen_name).toLowerCase()!==a.h.toLowerCase()){unresolved.push({username:a.h,source:a.refs[0]});return}
   counts(checks,'Profiles');
   if(u.followers<min||u.followers>=max){out++;return}
   if(u.protected||['organization','government'].includes(u.verification?.type))return;
   const bio=cut(u.description,210);
   candidates.push({username:u.screen_name,name:cut(u.name,55)||u.screen_name,followers:u.followers,bio,source:a.refs[0],score:(relevant(bio)?9:0)+Math.min(8,a.weight)})
 });
 candidates.sort((a,b)=>b.score-a.score||a.username.localeCompare(b.username));
 let results=candidates.slice(0,9);
 await parallel(results,4,async a=>{
  let resp;try{resp=cache.get(a.username.toLowerCase())||await get(base+'profile/'+a.username+'/statuses?count=45&with_replies=1',4800)}catch(e){counts(checks,'Timeline '+(e.message.startsWith('HTTP')?e.message:'unavailable'))}
  let statuses=(resp?.results||[]).filter(t=>t.type==='status'&&t.author?.screen_name?.toLowerCase()===a.username.toLowerCase()&&!t.replying_to&&!t.replying_to_status&&!t.repost&&!t.retweet&&!/^RT @/.test(t.text||'')&&/^\d+$/.test(t.id));
  if(statuses.length)counts(checks,'Timelines');
  let list=[...new Map(statuses.map(p=>[p.id,p])).values()].sort((a,b)=>b.created_timestamp-a.created_timestamp);
  const video=t=>!!(t.media?.videos?.length||t.media?.all?.some(x=>x.type==='video'));
  let hits=list.filter(p=>relevant(p.text)),clip=hits.find(video)||list.find(video),example=hits[0];
  a.hits=hits.length;a.scanned=list.length;a.clip=clip?.id;a.example=example?.id;a.excerpt=cut(example?.text,160);
  a.p=list.filter(t=>Number.isFinite(t.created_timestamp)&&t.created_timestamp>0&&t.created_timestamp<=(Date.now()/1000-86400)).slice(0,15).filter(t=>Number.isInteger(t.views)&&t.views>0&&Number.isInteger(t.replies)&&t.replies>=0).map(t=>[new Date(t.created_timestamp*1000).toISOString().slice(0,10),t.views,t.replies,t.id]);
  a.good=a.p.filter(([,v,r])=>r>=11&&r*2000>=v).length;
  a.score+=a.good*2+Math.min(5,hits.length)*3+(clip?(face?16:3):0)+(a.p.length===15?4:0)
 })
 return {q,at:new Date().toISOString(),sources,checks,found:seen.size,checked:picked.length,out,results:results.sort((a,b)=>b.score-a.score),unresolved:unresolved.slice(0,9)}
}
module.exports=async (req,res)=>{
 const origin=req.headers.origin;
 if(origin==='https://bazzigar7.github.io')res.setHeader('Access-Control-Allow-Origin',origin);
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Vary','Origin');
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 const u=new URL(req.url,'https://example.org'),q=cut(u.searchParams.get('q'),75).replace(/[^\p{L}\p{N}@_.+# -]/gu,'').trim(),min=Math.max(0,Number(u.searchParams.get('min')||0)),max=Math.min(150000,Number(u.searchParams.get('max')||150000));
 if(q.length<2||!(max>min)||!Number.isInteger(max)||!Number.isInteger(min))return res.status(400).json({error:'Enter a topic or handle and a valid follower range.'});
 try{let data=await search(q,min,max,u.searchParams.get('face')==='1');res.setHeader('Cache-Control','public, max-age=120, s-maxage=1800, stale-while-revalidate=3600');return res.status(200).json(data)}
 catch{return res.status(502).json({error:'Unable to complete discovery right now.'})}
};