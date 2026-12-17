function allowedOrigins(value){return new Set(String(value||'').split(',').map(s=>s.trim()).filter(Boolean).map(s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:null}catch{return null}}).filter(Boolean))}
export function cleanManifest(data,origins){
 const label=(v,n=100)=>typeof v==='string'?v.slice(0,n):'';
 const safe=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&origins.has(u.origin)?u.href:null}catch{return null}};
 const streams=(Array.isArray(data?.streams)?data.streams:[]).slice(0,30).map(s=>{const url=safe(s?.url),format=label(s?.format).toUpperCase(),height=Number(s?.height||(/^(\d{3,4})p$/i.exec(label(s?.quality))||[])[1]);return url&&['MP4','HLS'].includes(format)?{url,format,quality:label(s.quality,40)||format,height:Number.isInteger(height)&&height>0&&height<=4320?height:0}:null}).filter(Boolean).sort((a,b)=>b.height-a.height).slice(0,12);
 const captions=(Array.isArray(data?.captions)?data.captions:[]).slice(0,20).map(c=>{const url=safe(c?.url),lang=label(c?.lang,30);return url&&label(c?.format).toUpperCase()==='VTT'&&/^[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*$/.test(lang)?{url,lang,label:label(c.label||c.langName)||lang}:null}).filter(Boolean);
 return {title:label(data?.title,200),streams,captions};
}
export async function onRequestGet({request,env}){
 const reply=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 const q=new URL(request.url).searchParams,id=q.get('id')||'',se=q.get('se'),ep=q.get('ep');
 if(!/^\d{1,30}$/.test(id)||(se===null)!==(ep===null)||(se!==null&&(!/^[1-9]\d{0,2}$/.test(se)||!/^[1-9]\d{0,3}$/.test(ep))))return reply({message:'Invalid title or episode'},400);
 if(env.PLAYBACK_AUTHORIZED!=='true'||!env.PLAYBACK_API_URL||!env.PLAYBACK_ALLOWED_ORIGINS)return reply({message:'Licensed playback is not configured'},503);
 const origins=allowedOrigins(env.PLAYBACK_ALLOWED_ORIGINS);let upstream;try{upstream=new URL(env.PLAYBACK_API_URL);if(upstream.protocol!=='https:'||upstream.username||upstream.password||upstream.search||upstream.hash||!origins.size)throw Error()}catch{return reply({message:'Playback configuration invalid'},503)}
 upstream.searchParams.set('id',id);if(se!==null){upstream.searchParams.set('se',se);upstream.searchParams.set('ep',ep)}
 const headers={Accept:'application/json'};if(env.PLAYBACK_API_TOKEN)headers.Authorization='Bearer '+env.PLAYBACK_API_TOKEN;
 try{const r=await fetch(upstream,{headers,redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)return reply({message:'Licensed playback provider unavailable'},502);const manifest=cleanManifest(await r.json(),origins);if(!manifest.streams.length)return reply({message:'No supported licensed source available'},404);return reply(manifest)}catch{return reply({message:'Playback provider connection failed'},502)}
}
