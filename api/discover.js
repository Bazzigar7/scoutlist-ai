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
function topics(s){return s.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter(t=>t.length>1&&!['and','with','for','the','from'].includes(t)).slice(0,8)}
function creatorFit(a){
 const n=a.name||'', b=a.bio||'';
 const role=/\b(?:creator|youtuber|photographer|filmmaker|writer|author|storyteller|blogger|streamer|podcaster|presenter|journalist|coach|trainer|chef|educator|engineer|researcher|athlete|olympian|developer|artist|designer|founder|teacher|student|scientist|singer|guitarist|comedian|i|my)\b/i.test(b);
 const org=/\b(?:official (?:account|page|partner|store)|brought to you by|we (?:are|build|make|help|offer|create)|our (?:team|products|mission|store|app)|bookshop|shop now|workout planner|international association|premier event|managed by|hosted by)\b/i.test(b)||/\b(?:labs?|studios?|magazine|inc|ltd|news|foundation|association|university|museum|agency|institute|corporation|network|store|books|podcast|gym)\b/i.test(n)||/(?:news|proGYM|daily)$/i.test(n);
 const personal=/^\p{Lu}[\p{L}.'-]+ (?:\p{Lu}[\p{L}.'-]* ){0,2}\p{Lu}[\p{L}.'-]+(?:\s|$|[|,(·-])/u.test(n.trim());
 if(org&&!role)return -100;
 return (role?5:0)+(personal?2:0)+(org?-6:0);
}
async function search(q,min,max,face){
 const words=topics(q),seen=new Map(),sources={},checks={};
 const groups=['robot robotics robotic roboticist humanoid mechatronics','fitness bodyweight bodybuilding bodybuilder trainer strength powerlifting workout calisthenics weightlifting cardio squat gym pullup deadlift kettlebell dumbbell hypertrophy mobility lifting','cooking cuisine cook chef recipe baking foodie culinary cookbook pastry kitchen foodie foodblogger','gaming gamer gameplay streamer esports','fashion stylist menswear womenswear outfit','photography photographer camera lens','crypto blockchain web3 defi ethereum bitcoin','skincare makeup beauty cosmetics','music musician producer guitarist singer songwriter','coding developer coder programming','agent agents agentic automation automations','ai claude openai gpt chatgpt llm gemini anthropic','video filmmaking filmmaker cinematic videography animation','editing editor edit edited premiere capcut davinci cuts edits footage seedance aftereffects','productivity workflow workflows efficiency inbox calendar scheduling tasks automating automate','running runner marathon jogging 5k 10k','nutrition dietitian nutritionist diet protein', 'yoga yogi pilates','tennis atp wta','design designer figma ux ui','travel backpacker traveller traveler wanderlust','automotive car cars motorsport supercar'];
 const parts=words.map(w=>groups.find(g=>g.split(' ').some(t=>t===w||t+'s'===w))?.split(' ')||[w]);
 const categories=new Set(parts.map(p=>p[0]));
 const broadFitness=words.length===1&&['fitness','workout','workouts','gym','trainer','trainers'].includes(words[0]);
 const relevant=s=>{const toks=new Set(String(s||'').toLowerCase().replace(/https?:\/\/\S+/g,' ').split(/[^\p{L}\p{N}+#]+/u));return parts.length>0&&parts.filter(g=>g.some(w=>toks.has(w)||toks.has(w+'s')||w.length>4&&!w.endsWith('ss')&&w.endsWith('s')&&toks.has(w.slice(0,-1)))).length>=Math.min(2,parts.length)};
 const seeds=[];
 // Public sources used only to find other accounts. Never count seeds as matches by default.
 const hubs={
  robot:['therobotreport','ieeeras','roboticsstack'],
  fitness:['MensHealthMag','bodybuildingcom','muscle_fitness'],
  cooking:['FoodNetwork','bonappetit','foodandwine','seriouseats']
 };
 if(!q.startsWith('@'))for(let category of categories)for(let h of hubs[category]||[])seeds.push({h,rank:55});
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
  let a=await get('https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch='+enc('"'+q+'" ("YouTuber" OR "influencer" OR "content creator" OR "presenter")')+'&gsrlimit=50&prop=pageprops&ppprop=wikibase_item',3200);
  let ids=Object.values(a.query?.pages||{}).map(r=>r.pageprops?.wikibase_item).filter(id=>/^Q\d+$/.test(id));
  if(!ids.length)return;
  let entities=await get('https://www.wikidata.org/w/api.php?action=wbgetentities&props=claims%7Clabels&languages=en&format=json&ids='+ids.join('%7C'),3700);
  for(let e of Object.values(entities.entities||{})){
   const claim=k=>e.claims?.[k]?.[0]?.mainsnak?.datavalue?.value;
   if(claim('P31')?.id==='Q5'&&!claim('P570')&&claim('P2002'))add(claim('P2002'),key,e.labels?.en?.value,'https://www.wikidata.org/wiki/'+e.id,2)
  }
 })
 ]);
 // Start from authors of relevant, publicly linked work. Check follower counts and recent activity again on every fresh search.
 const examples=[["thestrongdoc","2132412207963242685","Pull-up strength training and progressions","fitness"],["jimmy_drew_","2132522567952892350","Using weighted pull-ups to build strength","fitness"],["FitasaMamaBear","2132458138897154102","Ring pull-ups and shoulder positioning","fitness"],["nujoflow","2132943869201481822","Bodyweight strength and mobility drills","fitness"],["schober222","2133198218745790532","Fitness coaching and squat warm-ups","fitness"],["Hybridathlete","2133004195724955732","Coaching a 5K runner","fitness"],["KarlApexFit","2133295683524591618","Cable curls and resistance training","fitness"],["sammiebsm","2132253734277390548","Personal progress on pull-ups","fitness"],["juampitech","2133201807539126500","Making a robot dance in time to music","robot"],["nicole_maffeo","2131088747362177495","Introducing a robotics startup","robot"],["vincentslab","2124910920350749044","How to build robots faster","robot"],["HaochenShi74","2132712809981235592","A roboticist’s view of building hardware","robot"],["PYL78055244","2132524820239921553","Transferring skills between robots","robot"]];
 if(!q.startsWith('@'))for(const [h,id,label,category] of examples){
   if(!(categories.has(category)||category==='fitness'&&(categories.has('running')||categories.has('nutrition'))))continue;
   if(category==='fitness'&&!broadFitness&&!(categories.has('running')&&h==='Hybridathlete')&&!(categories.has('nutrition')&&h==='schober222')&&!words.some(w=>label.toLowerCase().includes(w)&&w!=='fitness')&&!(words.includes('calisthenics')&&/pull-up|bodyweight/i.test(label)))continue;
   if(category==='robot'&&!categories.has('robot'))continue;
   if(categories.has('ai')||categories.has('coding'))continue;
   add(h,'X example',label,'https://x.com/'+h+'/status/'+id,16);
   seeds.push({h,rank:62});
 }
 // Use linked work to discover creators and peers. Profiles still go through the live checks.
 const brief=q.trim().toLowerCase();
 const track=/^(?:ai )?(?:productivity|workflows?|automation|productivity workflows?)(?: tools?)?$/.test(brief)?0:/^(?:ai )?(?:video(?: editing| editors?| production| generation)?|editing|film(?:making)?|motion design)(?: tools?)?$/.test(brief)?1:-1;
 if(track>=0)for(const [h,id,label,kind] of [["AdemolaJoshua01","2132599615396479483","Automating a workflow in Claude",0],
   ["andreyzagoruiko","2115329907492557164","Hands-on review of Claude Duet",0],
   ["JJEnglert","2130072675301113904","Five AI agents for work and daily tasks",0],
   ["marryevan999","2128342916771045647","Planning content from an inbox with ChatGPT",0],
   ["Nowak1990P","2133144820952568139","Comparing OpenBot and Claude Code on existing projects",0],
   ["gippp69","2124465804598984807","Running scheduled work overnight with Claude Code",0],
   ["Nandakishorm1","2133290998222704674","Live offline editing in VegaFlow",1],
   ["nickvasilescu","2132322760965886059","Testing Astra for video editing",1],
   ["Tech_babby","2128075140420325568","Offering AI video editing as a service",1],
   ["iiamjeph","2132853277637452283","Producing a Seedance trailer with Pollo MCP and Claude",1],
   ["web3_tech_","2132727854479847437","Orbit camera perspective and Seedance vocal test",1],
   ["Munna00_1","2131770965348524479","Making an AI film with Pollo MCP and ChatGPT",1],
   ["dannyofcrypto","2131261901028143346","Turning one shot into multiple angles with Orbit",1]]){
   if(kind!==track)continue;
   add(h,'X example',label,'https://x.com/'+h+'/status/'+id,16);
   seeds.push({h,rank:62});
 }
 let ranked=[...seen.values()].sort((a,b)=>b.weight-a.weight);
 for(let r of ranked)if(['Wikipedia','Podcast'].includes(r.refs[0].key))seeds.push({h:r.h,rank:r.refs[0].key==='Podcast'?4:2});
 let candidates=[],unresolved=[],out=0;const cache=new Map()
 const picked=ranked.filter(a=>a.refs.some(r=>r.key==='X example')).slice(0,8),bins=new Map();
 for(let a of ranked){if(picked.includes(a))continue;let key=a.refs[0].key;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(a)}
 for(let i=0;i<20&&picked.length<20;i++)for(const group of bins.values())if(group[i]&&picked.length<20)picked.push(group[i])
 await parallel(picked,7,async a=>{
   let data;try{data=await get(base+'profile/'+a.h+'?about_account=1',3200)}catch(e){counts(checks,'Profile '+(e.message.startsWith('HTTP')?e.message:'unavailable'))}
   let u=data?.profile||data?.user;
   if(!u?.screen_name&&a.refs[0].key!=='Wikipedia'){
     try{
      let t=await get(base+'profile/'+a.h+'/statuses?count=90&with_replies=1',4200);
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
   if(!u?.screen_name&&!cache.has(a.h.toLowerCase())&&a.weight>5){
     try{let m=await get(base+'profile/'+a.h+'/media?count=5',2300);
     u=m.results?.find(t=>t.author?.screen_name?.toLowerCase()===a.h.toLowerCase())?.author;
     if(u)counts(checks,'Author from media')}catch(e){counts(checks,'Media '+(e.message.startsWith('HTTP')?e.message:'unavailable'))}
   }
   if(!u||!Number.isInteger(u.followers)||String(u.screen_name).toLowerCase()!==a.h.toLowerCase()){unresolved.push({username:a.h,source:a.refs[0]});return}
   counts(checks,'Profiles');
   if(!u.protected&&!q.startsWith('@')&&(relevant(u.description+' '+u.name)||a.refs[0].key==='Wikipedia'||a.refs[0].key==='Podcast'))seeds.push({h:a.h,rank:(relevant(u.description+' '+u.name)?50:0)+(a.refs[0].key==='Wikipedia'?3:0)+Math.log10(u.followers+1)})
   if(u.followers<min||u.followers>=max){out++;return}
   if(u.protected||['organization','government'].includes(u.verification?.type))return;
   const bio=cut(u.description,210);
   candidates.push({bioMatch:relevant(bio+' '+u.name),username:u.screen_name,name:cut(u.name,55)||u.screen_name,followers:u.followers,bio,source:a.refs[0],score:(relevant(bio)?9:0)+Math.min(8,a.weight)})
 });
 const network=new Set();
 await parallel([...new Map(seeds.sort((a,b)=>b.rank-a.rank).map(s=>[s.h.toLowerCase(),s])).values()].slice(0,6),3,async ({h})=>{
   try{
    let follow=await get(base+'profile/'+h+'/following?count=80',4500);
    counts(checks,'Public networks');
    for(let u of follow.results||[]){
     let name=u.screen_name,handle=String(name).toLowerCase();
     if(!/^\w{1,15}$/.test(name||'')||seen.has(handle)||network.has(handle)||u.protected||!Number.isInteger(u.followers)||['organization','government'].includes(u.verification?.type)||!relevant(u.description+' '+u.name))continue;
     network.add(handle);counts(sources,'X network');
     if(u.followers<min||u.followers>=max){out++;continue}
     candidates.push({bioMatch:true,username:name,name:cut(u.name,55)||name,followers:u.followers,bio:cut(u.description,210),source:{key:'X network',label:'Topic in profile · followed by @'+h,url:'https://x.com/'+h+'/following'},score:10+Math.min(4,Math.log10(u.followers+1))});
    }
   }catch(e){counts(checks,'Network unavailable')}
 })
 for(let c of candidates){
   c.score+=creatorFit(c);
   if(c.source.key==='X example')c.score+=15;
   if(categories.has('fitness')&&!categories.has('ai')&&/\b(?:ui\/ux|software|developer|vibe cod(?:er|ing)|tech stack|app developer)\b/i.test(c.bio)&&!/(?:fitness coach|trainer|athlete|lifting)/i.test(c.bio))c.score-=45;
 }
 if(!q.startsWith("@"))candidates=candidates.filter(c=>c.score>=0);
 candidates.sort((a,b)=>b.score-a.score||a.username.localeCompare(b.username));
 let results=candidates.slice(0,16);
 await parallel(results,7,async a=>{
  let resp;try{resp=cache.get(a.username.toLowerCase())||await get(base+'profile/'+a.username+'/statuses?count=90&with_replies=1',4800)}catch(e){counts(checks,'Timeline '+(e.message.startsWith('HTTP')?e.message:'unavailable'))}
  const clean=(resp)=>(resp?.results||[]).filter(t=>!t.reposted_by&&t.type==='status'&&t.author?.screen_name?.toLowerCase()===a.username.toLowerCase()&&!t.replying_to&&!t.replying_to_status&&!t.repost&&!t.retweet&&!/^RT @/.test(t.text||'')&&/^\d+$/.test(t.id));
  let statuses=clean(resp);
  if(statuses.length>0&&statuses.length<18&&resp.cursor?.bottom)try{let next=await get(base+'profile/'+a.username+'/statuses?count=90&with_replies=1&cursor='+enc(resp.cursor.bottom),3500);statuses.push(...clean(next))}catch{}
  if(statuses.length)counts(checks,'Timelines');
  let list=[...new Map(statuses.map(p=>[p.id,p])).values()].sort((a,b)=>b.created_timestamp-a.created_timestamp);
  const video=t=>!!(t.media?.videos?.length||t.media?.all?.some(x=>x.type==='video'));
  let hits=list.filter(p=>relevant(p.text)),clip=hits.find(video)||list.find(video),example=hits[0];
  a.group=/^(?:weekly |daily )?(?:podcast|newsletter|news[ :])|official account|official page|managed by|hosted by/i.test(a.bio);a.hits=hits.length;a.scanned=list.length;a.clip=clip?.id;a.example=example?.id;a.excerpt=cut(example?.text,160);
  a.p=list.filter(t=>Number.isFinite(t.created_timestamp)&&t.created_timestamp>0&&t.created_timestamp<=(Date.now()/1000-86400)).slice(0,15).filter(t=>Number.isInteger(t.views)&&t.views>0&&Number.isInteger(t.replies)&&t.replies>=0).map(t=>[new Date(t.created_timestamp*1000).toISOString().slice(0,10),t.views,t.replies,t.id]);
  a.good=a.p.filter(([,v,r])=>r>=11&&r*2000>=v).length;
  a.score-=(a.group?20:0);a.score+=Math.min(10,Math.log10(1+a.followers)*2)+a.good*2+Math.min(5,hits.length)*3+(clip?(face?16:3):0)+(a.p.length===15?4:0)
 })
 const original=results.length;
 for(let r of results){
   r.profileOnly=!r.p.length;
   if(r.profileOnly)r.score-=60;
 }
 if(!q.startsWith('@'))results=results.filter(r=>{
   if(r.source.key==='X example'&&!r.group){
     if(!r.example){r.example=r.source.url.split('/').pop();r.excerpt=r.source.label}
     return !r.scanned || r.p.some(t=>Date.parse(t[0])>Date.now()-90*86400000);
   }
   if(r.profileOnly)return r.bioMatch&&!r.group&&!r.scanned;
   return (r.bioMatch||r.hits>=2||r.hits>0&&r.source.key==='Podcast')&&r.p.some(t=>Date.parse(t[0])>Date.now()-90*86400000)
 });
 checks['Filtered for topic or recency']=original-results.length;
 return {q,at:new Date().toISOString(),sources,checks,found:seen.size+network.size,checked:picked.length+network.size,out,results:results.sort((a,b)=>b.score-a.score),unresolved:unresolved.slice(0,9)}
}
const memory=new Map(),jobs=new Map();
async function run(q,min,max,face){
 const key=JSON.stringify([q.toLowerCase(),min,max,face]);
 const hit=memory.get(key);
 if(hit&&Date.now()-Date.parse(hit.at)<1800000)return hit;
 if(jobs.has(key))return jobs.get(key);
 const job=search(q,min,max,face).then(data=>{
   if(data.results.some(r=>!r.profileOnly)){
    if(memory.size>=40)memory.delete(memory.keys().next().value);
    memory.set(key,data);
   }return data
 }).finally(()=>jobs.delete(key));
 jobs.set(key,job);return job
}
module.exports=async (req,res)=>{
 const origin=req.headers.origin;
 if(origin==='https://bazzigar7.github.io')res.setHeader('Access-Control-Allow-Origin',origin);
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Vary','Origin');
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 const u=new URL(req.url,'https://example.org'),q=cut(u.searchParams.get('q'),75).replace(/[^\p{L}\p{N}@_.+# -]/gu,'').trim(),min=Math.max(0,Number(u.searchParams.get('min')||0)),max=Math.min(150000,Number(u.searchParams.get('max')||150000));
 if(q.length<2||!(max>min)||!Number.isInteger(max)||!Number.isInteger(min))return res.status(400).json({error:'Enter a topic or handle and a valid follower range.'});
 try{let data=await run(q,min,max,u.searchParams.get('face')==='1');res.setHeader('Cache-Control',data.results.some(r=>!r.profileOnly)?'public, max-age=120, s-maxage=1800, stale-while-revalidate=3600':'public, max-age=15, s-maxage=30');return res.status(200).json(data)}
 catch{return res.status(502).json({error:'Unable to complete discovery right now.'})}
};
