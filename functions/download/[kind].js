// Stream uploaded public release APKs through the CineFlix domain.
const prefix='https://github.com/itsmebrow/CineFlix-Releases/releases/download/';
const api='https://api.github.com/repos/itsmebrow/CineFlix-Releases/releases?per_page=30';
const releaseSnapshot=[{"tag_name":"tv-2026.12.19.01","published_at":"2026-12-19T10:04:29Z","draft":false,"prerelease":false,"assets":[{"name":"CineFlix.TV.2026.12.18.01.apk","state":"uploaded","size":47253106,"browser_download_url":"https://github.com/itsmebrow/CineFlix-Releases/releases/download/tv-2026.12.19.01/CineFlix.TV.2026.12.18.01.apk","download_count":0}]},{"tag_name":"android-2026.12.15.02","published_at":"2026-12-18T17:42:22Z","draft":false,"prerelease":false,"assets":[{"name":"CineFlix.2026.12.15.02.apk","state":"uploaded","size":16458405,"browser_download_url":"https://github.com/itsmebrow/CineFlix-Releases/releases/download/android-2026.12.15.02/CineFlix.2026.12.15.02.apk","download_count":15}]}];
const cdnHosts=new Set(['release-assets.githubusercontent.com','objects.githubusercontent.com','github-releases.githubusercontent.com']);
function classify(name){
  if(typeof name!=='string'||!/\.apk$/i.test(name)||/(?:^|[._-])(?:debug|unsigned|test)(?:[._-]|$)/i.test(name))return null;
  return /(?:^|[._-])(?:tv|androidtv|android-tv)(?:[._-]|$)/i.test(name)?'tv':'phone';
}
function assetUrl(value){
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.href.startsWith(prefix)&&/\.apk$/i.test(u.pathname)&&!u.search?u:null;}catch{return null;}
}
function publicReleases(data){
  if(!Array.isArray(data))throw Error('Invalid release list');
  return data.filter(r=>r&&!r.draft&&!r.prerelease&&Array.isArray(r.assets)).map(r=>({
    tag_name:r.tag_name,published_at:r.published_at,draft:false,prerelease:false,
    assets:r.assets.filter(a=>a&&a.state==='uploaded'&&classify(a.name)&&assetUrl(a.browser_download_url)).map(a=>({
      name:a.name,state:a.state,browser_download_url:a.browser_download_url,size:a.size,download_count:a.download_count
    }))
  }));
}
async function releases(context){
  const key=new Request(new URL('/download/releases',context.request.url),{method:'GET'});
  const cache=caches.default;
  const hit=await cache.match(key).catch(()=>null);
  if(hit)return hit;
  const response=await fetch(api,{headers:{Accept:'application/vnd.github+json','User-Agent':'CineFlix-Downloads'},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Release service unavailable');
  const result=Response.json(publicReleases(await response.json()),{headers:{'Cache-Control':'public, max-age=60','X-Content-Type-Options':'nosniff'}});
  context.waitUntil(cache.put(key,result.clone()).catch(()=>{}));
  return result;
}
function error(message,status=503){return new Response(message,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
export async function onRequest(context){
  const {request,params}=context;
  const kind=params.kind;
  if(request.method!=='GET')return error('Method not allowed',405);
  if(!['android','tv','releases'].includes(kind))return error('Not found',404);
  try{
    if(kind==='releases')return await releases(context);
    const target=kind==='android'?'phone':'tv';
    // The browser may supply the exact public release tag and APK name it displayed.
    // Constrain the request to a single public repository and reject non-APK/test assets.
    const q=new URL(request.url).searchParams;
    const tag=q.get('tag'),name=q.get('name');
    let asset;
    if(tag!==null||name!==null){
      if(!tag||!name||!/^[A-Za-z0-9._-]{1,150}$/.test(tag)||tag==='.'||tag==='..'||!/^[A-Za-z0-9._-]{1,200}$/.test(name)||classify(name)!==target)return error('Invalid release asset',400);
      asset={name,browser_download_url:prefix+tag+'/'+name};
    }else{
      const list=await releases(context).then(r=>r.json()).catch(()=>releaseSnapshot);
      for(const r of list){asset=r.assets.find(a=>classify(a.name)===target);if(asset)break;}
    }
    if(!asset)return error('No public APK available for this device.',404);
    let url=assetUrl(asset.browser_download_url);
    if(!url)return error('Invalid release asset');
    const headers=new Headers({'User-Agent':'CineFlix-Downloads','Accept':'application/octet-stream','Accept-Encoding':'identity'});
    const range=request.headers.get('Range');
    if(range&&/^bytes=(?:\d+-\d*|-\d+)$/.test(range))headers.set('Range',range);
    for(let i=0;i<5;i++){
      const upstream=await fetch(url.href,{headers,redirect:'manual'});
      if([301,302,303,307,308].includes(upstream.status)){
        const location=upstream.headers.get('Location');
        if(upstream.body)await upstream.body.cancel();
        if(!location)return error('Download unavailable');
        const next=new URL(location,url);
        if(next.protocol!=='https:'||next.username||next.password||next.port||(!cdnHosts.has(next.hostname)&&!assetUrl(next.href)))return error('Download host not accepted');
        url=next;continue;
      }
      if(upstream.status===416){
        const h=new Headers({'Cache-Control':'no-store'});
        const cr=upstream.headers.get('Content-Range');if(cr)h.set('Content-Range',cr);
        if(upstream.body)await upstream.body.cancel();
        return new Response(null,{status:416,headers:h});
      }
      const type=upstream.headers.get('Content-Type')||'';
      if(![200,206].includes(upstream.status)||!upstream.body||/text\/|html|json|xml/i.test(type)){
        if(upstream.body)await upstream.body.cancel();
        return error('APK download temporarily unavailable');
      }
      const name=String(asset.name).replace(/[^A-Za-z0-9._-]/g,'_');
      const out=new Headers({'Content-Type':'application/vnd.android.package-archive','Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      for(const key of ['Content-Length','Content-Range','Accept-Ranges','ETag','Last-Modified']){const value=upstream.headers.get(key);if(value)out.set(key,value);}
      return new Response(upstream.body,{status:upstream.status,headers:out});
    }
    return error('Too many download redirects');
  }catch{return error('Download service temporarily unavailable. Please retry.');}
}
