const $=id=>document.getElementById(id),video=$('video'),quality=$('quality'),captions=$('captions'),status=$('player-status');
const params=new URLSearchParams(location.search),id=params.get('id')||'',se=params.get('se'),ep=params.get('ep');
const sample={title:'Big Buck Bunny',streams:[{url:'https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',quality:'Original',format:'MP4'},{url:'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',quality:'Adaptive',format:'HLS'}],captions:[]};
let sources=[],tracks=[],generation=0,sourceGeneration=0,hlsInstance=null;
function stopHls(){if(hlsInstance){hlsInstance.destroy();hlsInstance=null}}
function hasHlsJs(){return Boolean(window.Hls&&window.Hls.isSupported())}
function nativeHls(){return Boolean(video.canPlayType('application/vnd.apple.mpegurl')||video.canPlayType('application/x-mpegURL'))}
function option(label,value){const o=document.createElement('option');o.textContent=label;o.value=String(value);return o}
function safeUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
function setCaption(){const index=Number(captions.value);for(let i=0;i<video.textTracks.length;i++)video.textTracks[i].mode=i===index?'showing':'disabled'}
function installCaptions(){for(const t of video.querySelectorAll('track'))t.remove();for(const c of tracks){const t=document.createElement('track');t.kind='subtitles';t.label=c.label;t.srclang=c.lang;t.src=c.url;t.addEventListener('load',setCaption);video.append(t)}setCaption()}
function selectSource(index,resume=0,autoplay=false){
 const s=sources[index];if(!s)return;const run=++sourceGeneration;video.pause();stopHls();video.onloadedmetadata=null;video.removeAttribute('src');video.load();
 status.textContent='Loading '+s.quality+'…';
 video.onloadedmetadata=()=>{if(run!==sourceGeneration)return;if(resume>0&&Number.isFinite(video.duration))video.currentTime=Math.min(resume,Math.max(0,video.duration-.1));setCaption();status.textContent='Ready · '+s.quality;if(autoplay)video.play().catch(()=>{if(run===sourceGeneration)status.textContent='Press Play to resume.'})};
 if(s.format==='HLS'&&!nativeHls()&&hasHlsJs()){
  const engine=new window.Hls({enableWorker:false,emeEnabled:false});hlsInstance=engine;
  engine.on(window.Hls.Events.ERROR,(_event,data)=>{if(run!==sourceGeneration||!data.fatal)return;stopHls();status.textContent='HLS source unavailable. Try MP4 or Retry.'});
  engine.on(window.Hls.Events.MEDIA_ATTACHED,()=>{if(run===sourceGeneration)engine.loadSource(s.url)});
  engine.attachMedia(video);
 }else{video.src=s.url;video.load()}
}
function render(data){$('player-title').textContent=data.title||'CineFlix Player';document.title=$('player-title').textContent+' | CineFlix';const hls=nativeHls()||hasHlsJs();sources=(Array.isArray(data.streams)?data.streams:[]).filter(s=>s&&safeUrl(s.url)&&(s.format==='MP4'||(s.format==='HLS'&&hls)));tracks=(Array.isArray(data.captions)?data.captions:[]).filter(c=>c&&safeUrl(c.url));quality.replaceChildren(...sources.map((s,i)=>option(s.quality+' · '+s.format,i)));captions.replaceChildren(option('Off',-1),...tracks.map((c,i)=>option(c.label||c.lang,i)));$('source-controls').hidden=false;if(!sources.length){status.textContent='No compatible source. Try a compatible MP4 or HLS source.';return}quality.disabled=sources.length<2;captions.disabled=!tracks.length;installCaptions();selectSource(0)}
async function load(){const run=++generation;sourceGeneration++;video.pause();stopHls();video.onloadedmetadata=null;video.removeAttribute('src');for(const t of video.querySelectorAll('track'))t.remove();video.load();sources=[];tracks=[];quality.replaceChildren();captions.replaceChildren(option('Off',-1));$('source-controls').hidden=false;quality.disabled=true;captions.disabled=true;status.textContent='Loading player…';if(id==='sample'){$('sample-credit').hidden=false;render(sample);return}if(!/^\d{1,30}$/.test(id)){status.textContent='Invalid title.';return}try{const q=new URLSearchParams({id});if(se!==null&&ep!==null){q.set('se',se);q.set('ep',ep)}const r=await fetch('/api/playback?'+q,{cache:'no-store',signal:AbortSignal.timeout(12000)});const data=await r.json();if(!r.ok)throw Error(data.message||'Playback unavailable');if(run===generation)render(data)}catch(e){if(run===generation)status.textContent=e.message||'Playback unavailable'}}
if(id==='sample'||/^\d{1,30}$/.test(id))$('back').href='./details.html?id='+encodeURIComponent(id);
quality.onchange=()=>selectSource(Number(quality.value),video.currentTime||0,!video.paused);captions.onchange=setCaption;$('retry').onclick=load;
video.addEventListener('waiting',()=>{if(video.src&&!video.paused)status.textContent='Buffering…'});video.addEventListener('playing',()=>{status.textContent=''});video.addEventListener('error',()=>{if(video.src&&!hlsInstance)status.textContent='Source unavailable. Try another quality or Retry.'});video.addEventListener('ended',()=>{status.textContent='Playback finished.'});window.addEventListener('pagehide',event=>{video.pause();if(!event.persisted)stopHls()});load();
