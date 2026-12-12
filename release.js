/* App-shell updates are downloaded early; only an explicit user action reloads. */
(()=>{
 const RELEASE='20261212-smart-sync-17',CHECK_INTERVAL=60000;
 window.CAUpdates=Object.freeze({release:RELEASE});
 if(window.CA_CONFIG?.mode==='demo'||!window.isSecureContext||!('serviceWorker'in navigator))return;
 const service=navigator.serviceWorker,watched=new WeakSet();
 let registration=null,registering=false,checking=null,lastCheck=0,available='',dismissed='',banner=null,attempt=0,preparing=null,prepared=false;
 function ask(worker=service.controller){try{worker?.postMessage({type:'GET_RELEASE',clientRelease:RELEASE})}catch(_){}}
 function known(worker){return !!worker&&(worker===service.controller||worker===registration?.active||worker===registration?.waiting||worker===registration?.installing)}
 function newer(release){
  const candidate=/^(\d{8})-.+-(\d+)$/.exec(release),current=/^(\d{8})-.+-(\d+)$/.exec(RELEASE);
  return !!candidate&&(candidate[1]>current[1]||candidate[1]===current[1]&&Number(candidate[2])>Number(current[2]));
 }
 function removeBanner(){
  preparing?.abort();preparing=null;
  if(prepared&&typeof V7!=='undefined')V7.cancelPageUpdate?.();
  prepared=false;banner?.remove();banner=null;
 }
 function showUpdate(release){
  if(release===RELEASE){available='';dismissed='';removeBanner();return}
  if(!newer(release))return;
  available=release;
  if(dismissed===release||banner)return;
  banner=document.createElement('aside');banner.id='ca-release-prompt';banner.className='ca-release-prompt';banner.setAttribute('aria-label','介面更新');
  banner.innerHTML='<div class="ca-release-copy" role="status" aria-live="polite"><strong>介面有更新</strong><span class="ca-release-help">完成手上的操作後，再更新介面。</span></div><button type="button" class="ca-release-apply">更新介面</button><button type="button" class="ca-release-dismiss" aria-label="稍後更新">×</button>';
  banner.querySelector('.ca-release-dismiss').onclick=()=>{dismissed=available;attempt++;removeBanner()};
  banner.querySelector('.ca-release-apply').onclick=async()=>{
   const panel=banner,button=panel.querySelector('.ca-release-apply'),help=panel.querySelector('.ca-release-help'),run=++attempt;
   if(!navigator.onLine){help.textContent='目前離線，恢復連線後再更新。';return}
   button.disabled=true;button.setAttribute('aria-busy','true');
   preparing?.abort();const controller=new AbortController();preparing=controller;
   let reported=false;help.textContent='正在準備更新，完成後會自動重新載入。';
   try{
    const ready=typeof V7!=='undefined'&&typeof V7.preparePageUpdate==='function'&&await V7.preparePageUpdate({
     signal:controller.signal,onProgress:message=>{if(run===attempt&&panel===banner){reported=true;help.textContent=message}}
    });
    if(run!==attempt||panel!==banner)return;
    if(ready===true){
     if(!navigator.onLine){V7.cancelPageUpdate?.();help.textContent='目前離線，恢復連線後再更新。';return}
     prepared=true;window.location.reload();return;
    }
    if(!reported)help.textContent='目前的操作尚未完成，稍後再試。';
   }catch(_){prepared=false;if(typeof V7!=='undefined')V7.cancelPageUpdate?.();if(panel===banner)help.textContent='目前無法安全更新，請稍後再試。'}
   finally{if(preparing===controller)preparing=null;if(panel===banner){button.disabled=false;button.removeAttribute('aria-busy')}}
  };
  document.body.append(banner);
 }
 async function check(force=false){
  if(!registration||!navigator.onLine||checking)return;
  if(!force&&Date.now()-lastCheck<CHECK_INTERVAL)return;
  lastCheck=Date.now();
  checking=registration.update().catch(()=>{}).finally(()=>{checking=null;ask();ask(registration?.waiting)});
  await checking;
 }
 function watch(value){
  registration=value;
  if(!watched.has(value)){
   watched.add(value);
   value.addEventListener('updatefound',()=>{
    const installing=value.installing;
    installing?.addEventListener('statechange',()=>{if(installing.state==='installed'||installing.state==='activated')ask(installing)});
   });
  }
  ask();ask(value.waiting);void check();
 }
 function register(){
  if(registering||!navigator.onLine)return;
  registering=true;
  service.register('./sw.js',{updateViaCache:'none'}).then(watch).catch(()=>{registering=false});
 }
 service.addEventListener('message',event=>{
  const release=event.data?.release;
  if(event.data?.type==='APP_RELEASE'&&known(event.source)&&typeof release==='string'&&release.length<100&&/^[a-zA-Z0-9._-]+$/.test(release))showUpdate(release);
 });
 service.addEventListener('controllerchange',()=>{ask()});
 window.addEventListener('focus',()=>{register();void check();ask()});
 window.addEventListener('online',()=>{register();void check(true);ask()});
 service.ready.then(watch).catch(()=>{});
 register();ask();
})();
