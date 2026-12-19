import {mkdir,copyFile,writeFile,rm,readFile} from 'node:fs/promises';
 
// APK-only public site by default. Set ENABLE_MOVIE_WEB=true to restore the movie preview build.
if (process.env.ENABLE_MOVIE_WEB !== 'true') {
  await rm('dist',{recursive:true,force:true});
  await mkdir('dist',{recursive:true});
  const apk = (await readFile('apk.html','utf8')).replace('https://cineflixbd.net/apk"','https://cineflixbd.net/"');
  for (const id of ['android-phone-download','android-tv-download','android-phone-status','android-tv-status']) {
    if (!apk.includes('id="'+id+'"')) throw Error('Missing APK page element: '+id);
  }
  await writeFile('dist/index.html',apk);
  await writeFile('dist/apk.html',apk);
  for (const name of ['privacy.html','terms.html','_headers']) await copyFile(name,'dist/'+name);
  await writeFile('dist/_routes.json',JSON.stringify({version:1,include:['/download/*'],exclude:[]}));
  await writeFile('dist/_redirects','/watch / 302\n/watch/* / 302\n');
  await writeFile('dist/404.html','<!doctype html><html lang="en"><meta charset="utf-8"><title>Page unavailable</title><body><h1>Page unavailable</h1><p><a href="/">CineFlix APK downloads</a></p></body></html>');
  console.log('APK-only website built; same-origin APK downloads enabled; movie API disabled');
} else {
await rm('dist',{recursive:true,force:true});await mkdir('dist/watch',{recursive:true});for(const name of ['index.html','apk.html','privacy.html','terms.html','_headers','watch/index.html','watch/style.css','watch/app.js','watch/details.html','watch/details.css','watch/details.js','watch/player.html','watch/player.js','watch/player.css'])await copyFile(name,'dist/'+name);await writeFile('dist/_routes.json',JSON.stringify({version:1,include:['/api/*','/download/*'],exclude:[]}));const html=await readFile('dist/watch/index.html','utf8'),js=await readFile('dist/watch/app.js','utf8'),headers=await readFile('dist/_headers','utf8');for(const id of ['preview-play','sample-card','details','detail-content','close','status','shelves','more','query','search'])if(!html.includes('id="'+id+'"'))throw Error('Missing required DOM id: '+id);if(!headers.includes('media-src')||!headers.includes('https://storage.googleapis.com')||!js.includes('BigBuckBunny.mp4'))throw Error('Missing sample player config');const detail=await readFile('dist/watch/details.html','utf8');for(const id of ['title-info','detail-title','detail-play','season','episode-grid','rec-grid'])if(!detail.includes('id="'+id+'"'))throw Error('Missing details element: '+id);console.log('Web assets built and static checks passed');
function allowedOrigins(value){return new Set(String(value||'').split(',').map(s=>s.trim()).filter(Boolean).map(s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:null}catch{return null}}).filter(Boolean))}
const origins=[...allowedOrigins(process.env.PLAYBACK_ALLOWED_ORIGINS)];
{const original=await readFile('dist/_headers','utf8');const csp="default-src 'self'; script-src 'self' https://cdn.jsdelivr.net/npm/hls.js@1.7.5/dist/hls.min.js; style-src 'self'; img-src 'self' data: https:; connect-src 'self' https://test-streams.mux.dev "+origins.join(' ')+"; media-src 'self' blob: https://storage.googleapis.com https://test-streams.mux.dev "+origins.join(' ')+"; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'";await writeFile('dist/_headers',original+'\n'+['/watch/player','/watch/player.html'].map(p=>p+'\n  ! Content-Security-Policy\n  Content-Security-Policy: '+csp+'\n  ! Referrer-Policy\n  Referrer-Policy: no-referrer\n').join('\n'))}
const playerHtml=await readFile('dist/watch/player.html','utf8');for(const id of ['video','quality','captions','player-status','retry'])if(!playerHtml.includes('id="'+id+'"'))throw Error('Missing player element: '+id);
console.log('Dedicated web player assets checked');


}
// Optional real app screenshots: root uploads are copied into the published site.
for (const name of ["screenshot-home.webp","screenshot-movies.webp","screenshot-drama.webp","screenshot-details.webp","screenshot-player.webp","screenshot-tv-home.webp","screenshot-tv-movies.webp","screenshot-tv-series.webp","screenshot-tv-details.webp","screenshot-tv-player.webp","screenshot-tv-profile.webp","screenshot-tv-profiles.webp"]) {try {await copyFile(name, 'dist/'+name); console.log('Published screenshot: '+name);} catch (err) {if(err.code!=='ENOENT') throw err; console.log('Screenshot not uploaded: '+name);}}
