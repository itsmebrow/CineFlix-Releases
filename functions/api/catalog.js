const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const clean=(v,n=300)=>typeof v==='string'?v.slice(0,n):'';
const integer=(v,lo,hi,fallback)=>{const x=Number(v);return Number.isInteger(x)&&x>=lo&&x<=hi?x:fallback};
const image=v=>{try{const u=new URL(v);return u.protocol==='https:'?u.href:null}catch{return null}};
const subject=s=>s&&typeof s==='object'?{subjectId:clean(String(s.subjectId??''),80),title:clean(s.title,200),type:({1:'movie',2:'series',5:'education',6:'music'})[s.subjectType]||'other',releaseDate:clean(s.releaseDate,40),cover:image(s.cover?.url),description:clean(s.description,4000),genres:clean(s.genre,500).split(',').map(v=>v.trim()).filter(Boolean).slice(0,20),country:clean(s.countryName,100),durationSeconds:integer(s.duration,0,1000000,0),imdbRating:Number.isFinite(Number(s.imdbRatingValue))?Number(s.imdbRatingValue):null}:null;
const list=a=>Array.isArray(a)?a.slice(0,50).map(subject).filter(s=>s&&s.subjectId&&s.title):[];
export async function onRequestGet({request,env}){
 const u=new URL(request.url),kind=u.searchParams.get('kind')||'home',page=integer(u.searchParams.get('page'),1,100,1),perPage=24;
 if(!['home','movie','series','anime','search','detail'].includes(kind))return json({message:'Unsupported catalog request'},400);
 const keyword=(u.searchParams.get('query')||'').trim(),id=u.searchParams.get('id')||'';
 if(kind==='search'&&(!keyword||keyword.length>100))return json({message:'Enter a title between 1 and 100 characters'},400);
 if(kind==='detail'&&!/^\d{1,30}$/.test(id))return json({message:'Invalid title ID'},400);
 if(env.CATALOG_AUTHORIZED!=='true'||!env.CATALOG_API_BASE)return json({message:'Live catalog is not configured'},503);
 let base;try{base=new URL(env.CATALOG_API_BASE);if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error()}catch{return json({message:'Catalog configuration invalid'},503)}
 let path,body;
 if(kind==='home')path='/wefeed-h5api-bff/home?host='+encodeURIComponent(env.CATALOG_HOME_HOST||base.hostname);
 else if(kind==='detail')path='/wefeed-h5api-bff/detail?subjectId='+encodeURIComponent(id);
 else if(kind==='search'){path='/wefeed-h5api-bff/subject/search';body={keyword,page,perPage,subjectType:0}}
 else{path='/wefeed-h5api-bff/subject/filter';body={channelId:({movie:1,series:2,anime:1006})[kind],page,perPage}}
 const headers={Accept:'application/json','Content-Type':'application/json'};if(env.CATALOG_API_TOKEN)headers.Authorization='Bearer '+env.CATALOG_API_TOKEN;
 try{const r=await fetch(new URL(path,base),{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)return json({message:'Catalog provider unavailable or access not authorized'},502);const v=await r.json();if(v.code!==0||!v.data)return json({message:'Catalog provider rejected request'},502);const d=v.data;
 if(kind==='home')return json({sections:(Array.isArray(d.operatingList)?d.operatingList:[]).slice(0,20).map(s=>({title:clean(s.title,100),items:list(s.subjects)})).filter(s=>s.items.length)});
 if(kind==='detail'){const s=subject(d.subject);if(!s)return json({message:'Title not found'},404);let recommendations=[];try{const rr=await fetch(new URL('/wefeed-h5api-bff/subject/detail-rec?'+new URLSearchParams({subjectId:id,page:'1',perPage:'12'}),base),{headers,redirect:'error',signal:AbortSignal.timeout(4000)});if(rr.ok){const rv=await rr.json();if(rv.code===0)recommendations=list(rv.data?.items)}}catch{}return json({...s,playbackEnabled:env.PLAYBACK_AUTHORIZED==='true'&&Boolean(env.PLAYBACK_API_URL&&env.PLAYBACK_ALLOWED_ORIGINS),recommendations,seasons:(Array.isArray(d.resource?.seasons)?d.resource.seasons:[]).slice(0,100).map(s=>({season:integer(s.se,0,1000,0),maxEpisode:integer(s.maxEp,0,10000,0)}))})}
 const results=list(d.items);return json({results,hasMore:page<100&&results.length>=perPage});
 }catch{return json({message:'Catalog connection failed'},502)}
}