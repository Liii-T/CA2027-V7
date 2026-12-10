/* V7 beta controller: authenticated test API, local-first optimistic queue, explicit conflict resolution. */
const V7=(()=>{
 const $=id=>document.getElementById(id), H=esc, A=escAttr, M=CA_MODEL;
 const sharedRead = window.CA_CONFIG?.mode === 'shared-read';
 let snapshot = null, expiryTimer = null;
 const readOnlyMessage = '共用資料目前僅供檢視';
 const requireWritable = () => { if(sharedRead) throw apiError('READ_ONLY',readOnlyMessage); };
 const FIFTEEN=15*60*1000, LIMIT=100*1024*1024;
 const color=['#f4e3d1','#e3edda','#dbe9f6','#f1dfe9'];
 let settingsView='home',settingsScroll=0;
 let settingsReturnSelector='#global-user-btn';
 function settingsInFront(){
  return $('v7-settings').classList.contains('open')&&!document.querySelector('#v7-editor.open,#v7-detail.open');
 }
 function settingsControls(){
  const controls=$('v7-settings').querySelectorAll('button,a[href],input,select,textarea,[tabindex]');
  return [...controls].filter(el=>el.tabIndex>=0&&!el.matches(':disabled')&&!el.closest('[inert]')&&el.getClientRects().length&&getComputedStyle(el).visibility==='visible');
 }
 function focusSettings(key){
  if(!settingsInFront())return;
  const controls=settingsControls();
  const target=key&&controls.find(el=>el.dataset.settingsKey===key);
  (target||controls[0])?.focus({preventScroll:true});
 }
 function containSettingsFocus(event){
  if(settingsInFront()&&!$('v7-settings').contains(event.target))focusSettings();
 }
 function cycleSettingsFocus(event){
  if(event.key!=='Tab'||!settingsInFront())return;
  const controls=settingsControls(),first=controls[0],last=controls[controls.length-1];
  const active=document.activeElement;
  if(!controls.includes(active)||(event.shiftKey?active===first:active===last)){
   event.preventDefault();
   (event.shiftKey?last:first)?.focus();
  }
 }
 let health=null,session=null,base=null,meta=null,itinerary=null,projected=null,queue=[],seen=0,remember=true,epoch=0,busy=false,conflict='',conflictIndex=-1,lastError='',lastSync=0,lowData=true,files=new Map(),detailUrl=null;
 const access=()=>document.body.dataset.access;
 const isMember=()=>access()==='member'&&!!session&&session.expires>Date.now();
 const memberId=()=>isMember()?session.member.id:'';
 const data=()=>isMember()?projected:null;
 const actor=()=>memberId();
 const label=id=>meta?.members.find(m=>m.id===id)?.label||'—';
 const formatBytes=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':(n/1024).toFixed(1)+' KB';
 const dateLabel=t=>t?new Date(t).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'尚未同步';
 const bytes=x=>new TextEncoder().encode(JSON.stringify(x||null)).length;
 const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 function notice(msg){if(access()==='locked')$('v7-gate-error').textContent=msg;else showToast(msg)}
 function setAccess(a){document.body.dataset.access=a;$('v7-public').hidden=a!=='guest';$('v7-gate').hidden=a!=='locked';window.scrollTo(0,0)}
 function setBusy(v){busy=v;document.querySelectorAll('[data-v7-busy]').forEach(el=>el.disabled=v);status();if(settingsInFront()&&!$('v7-settings').contains(document.activeElement))focusSettings()}
 const brandAvatars=Object.freeze({'媽':'assets/avatar-mom.png','青':'assets/avatar-qing.png','婷':'assets/avatar-ting.png','佳':'assets/avatar-jia.png'});
 function avatarSrc(m){
  const name=String(typeof m==='string'?m:m?.label||'').trim();
  if(Object.prototype.hasOwnProperty.call(brandAvatars,name))return brandAvatars[name];
  return [m?.settingsAvatar,m?.avatar].find(value=>typeof value==='string'&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i.test(value))||'';
 }
 function avatar(m,i){const src=avatarSrc(m);return `<span class="v7-avatar v7-member-avatar" style="--member-color:${color[i%4]}"><span>${H(m.label||"")}</span>${src?`<img src="${H(src)}" alt="" onerror="this.remove()">`:""}</span>`}
 function memberAvatar(placement){
  const id=memberId();
  if(!id)return '';
  const member=meta?.members?.find(person=>person.id===id);
  const background=color[M.members.indexOf(id)]||'#eaeaf0';
  const source=avatarSrc(member||session?.member);
  const image=source?`<img src="${H(source)}" alt="" onerror="this.remove()">`:'';
  const variant=placement==='header'?'v7-header-avatar':'v7-settings-avatar';
  return `<span class="v7-avatar v7-member-avatar ${variant}" aria-hidden="true" style="--member-color:${background}"><span>${H(member?.label||session?.member?.label||'')}</span>${image}</span>`;
 }
 function renderGate(){setAccess('locked');$('v7-intro').textContent='私人旅行空間，請選擇旅伴。';$('v7-gate-error').textContent='';const list=health?.members||[];$('v7-gate-content').innerHTML=list.length?`<div class="v7-avatars">${list.map((m,i)=>`<button class="v7-person" data-v7-busy onclick="V7.selectMember('${A(m.id)}')">${avatar(m,i)}<span>${H(m.label)}</span></button>`).join('')}</div>${!sharedRead&&health.guestEnabled?'<button class="v7-guest-btn" data-v7-busy onclick="V7.enterGuest()"><span><strong>以訪客身分瀏覽</strong><small>不需 PIN · 僅限公開資料</small></span><span>›</span></button>':''}`:'<div class="v7-note">尚未取得旅伴名單。請檢查 V7 端點與旅伴驗證設定後重試。</div><button class="submit-btn" data-v7-busy onclick="V7.refreshGate()">重新連線</button>';$('v7-gate-tools').innerHTML=`<div class="v7-demo-tip">${CAApi.demo?'互動測試 · 全部是示意資料，不會讀寫 Google Sheet。':sharedRead?'共用試算表 · 行程與消費唯讀':'獨立測試站 · 不可存放正式旅行資料'}</div>`}
 async function refreshGate(){setBusy(true);try{const reply=await CAApi.request('health');health=sharedRead?CASharedRead.validateHealth(reply):reply;await CAStore.put('public:health',health);renderGate()}catch(e){health=sharedRead?null:await CAStore.get('public:health');renderGate();notice(e.message)}finally{setBusy(false)}}
 function selectMember(id){if(busy)return;const m=health?.members.find(x=>x.id===id);if(!m)return;const hint=CAApi.loginHint?.(id);$('v7-gate-error').textContent='';$('v7-intro').textContent=sharedRead?'輸入個人 PIN 查看共用行程與消費。':'首次啟用裝置時驗證一次即可。';$('v7-gate-content').innerHTML=`<div class="v7-pin-head"><button class="mini-btn" onclick="V7.renderGate()">‹ 返回</button><span>個人驗證</span><span style="width:42px"></span></div><div class="v7-pin-person">${avatar(m,health.members.indexOf(m))}<strong>${H(m.label)}，歡迎回來</strong></div><form class="v7-pin-form" onsubmit="event.preventDefault();V7.login('${A(id)}')"><label class="field-label" for="v7-pin">個人 6 位數 PIN</label><input id="v7-pin" class="field-input v7-pin-input" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off" placeholder="••••••">${sharedRead?'':'<label class="v7-remember"><input type="checkbox" id="v7-remember" checked>記住此裝置</label>'}<button class="submit-btn" data-v7-busy>開始使用</button></form>${hint?`<p class="v7-demo-tip">${H(hint)}</p>`:''}`;$('v7-pin').addEventListener('input',e=>e.target.value=e.target.value.replace(/\D/g,'').slice(0,6));$('v7-pin').focus()}
 function project(){projected=M.clone(base);conflict='';conflictIndex=-1;for(const [i,op] of queue.entries()){try{projected=M.apply(projected,op,session.member.id,op.localTime||Date.now())}catch(e){conflict=e.message;conflictIndex=i;break}}}
 function merge(d){
  if(d.meta){
   meta=d.meta;
   if(isMember())renderHeaderAvatar();
  }
  if(d.itinerary)itinerary=d.itinerary;base=M.merge(base,d);const accepted=new Set((d.events||[]).filter(e=>e.actor===session.member.id).map(e=>e.opId));queue=queue.filter(op=>!accepted.has(op.opId));project()}
 async function persist(){if(sharedRead||!session)return;if(remember){await CAStore.put('private:state',{session,base,meta,itinerary,queue,seen,lastSync,lowData});await CAStore.del('private:recovery')}else if(queue.length){await CAStore.put('private:recovery',{member:session.member.id,queue})}else await CAStore.del('private:recovery')}
 function updateViews(){if(!isMember())return;refreshModelViews();status();if($('v7-settings').classList.contains('open'))renderSettings()}

 async function loginShared(id){
  if(busy || session || access()!=='locked' || !health?.members.some(m=>m.id===id)) return;
  const input=$('v7-pin'), pin=input?.value;
  if(!/^\d{6}$/.test(pin||'')){notice('請輸入 6 位數 PIN');return}
  input.value='';
  const run=++epoch;
  let issued=null,installed=false;
  setBusy(true);
  try{
   issued=await CAApi.request('login',{member:id,pin});
   if(run!==epoch)return;
   if(issued?.member?.id!==id || !Number.isFinite(issued.expires) || issued.expires<=Date.now() || typeof issued.token!=='string' || !issued.token)
    throw Error('旅伴登入回應格式不符。');
   const fresh=CASharedRead.validate(await CAApi.request('sync',{since:-1},issued));
   if(run!==epoch)return;
   if(issued.expires<=Date.now())throw Error('登入已到期，請重新驗證。');
   session=issued; snapshot=fresh; meta=fresh.meta; lastSync=Date.now(); remember=false;
   setAccess('member'); v7Activate(meta,session.member);
   expiryTimer=setTimeout(checkSession,Math.max(0,Math.min(issued.expires-Date.now(),2147483647)));
   installed=true;
  }catch(e){
   if(run!==epoch)return;
   if(session){await resetPrivate(false);setBusy(false);renderGate()}
   notice(e.message);
  }finally{
   if(!installed && issued?.token && CAApi.online)CAApi.request('logout',{},issued).catch(()=>{});
   if(run===epoch)setBusy(false);
  }
 }
 async function login(id){if(sharedRead)return loginShared(id);if(busy)return;const pin=$('v7-pin')?.value,keep=$('v7-remember')?.checked;if(!/^\d{6}$/.test(pin||'')){notice('請輸入 6 位數 PIN');return}setBusy(true);let next;const run=++epoch;try{next=await CAApi.request('login',{member:id,pin,token:CAApi.token()});const d=await CAApi.request('sync',{since:-1},next);if(run!==epoch)return;if(!d.full||!d.meta||!d.itinerary)throw Error('測試資料格式錯誤');const held=await CAStore.get('private:recovery');if(held&&held.member!==id&&held.queue?.length)throw Error('此裝置另有待同步資料，請先使用原旅伴身分復原。');await CAStore.clearPrivate();session=next;remember=!!keep;base=null;queue=held?.member===id?held.queue:[];seen=0;files.clear();merge(d);lastSync=Date.now();if(queue.length&&!remember)remember=true;await persist();setAccess('member');v7Activate(meta,session.member);status();if(queue.length)showToast('已復原待同步變更，請同步確認。')}catch(e){if(next&&!session)try{await CAApi.request('logout',{},next)}catch(_){}notice(e.message)}finally{if($('v7-pin'))$('v7-pin').value='';setBusy(false)}}
 function closeDetail(){if(detailUrl)URL.revokeObjectURL(detailUrl);detailUrl=null;$('v7-detail').classList.remove('open');$('v7-detail-body').replaceChildren();document.body.style.overflow=''}
 function closeSettings(){
  const wasInFront=settingsInFront();
  document.removeEventListener('focusin',containSettingsFocus);
  document.removeEventListener('keydown',cycleSettingsFocus);
  $('v7-settings').classList.remove('open');settingsView='home';settingsScroll=0;
  $('v7-settings-body').replaceChildren();$('v7-settings-title').textContent='設定與離線資料';$('v7-settings-back').hidden=true;
  if(!document.querySelector('.modal-backdrop.open'))document.body.style.overflow='';
  if(wasInFront&&isMember())document.querySelector(settingsReturnSelector)?.focus({preventScroll:true});
 }
 async function resetPrivate(revoke=true,recovery=false){clearTimeout(expiryTimer);expiryTimer=null;snapshot=null;
 if(sharedRead){hasPickedIdentity=false;expFilter={type:'ALL',payer:'ALL'};selectedDayKey='Day1';$('v7-detail-title').textContent='詳細資訊';$('v7-editor-title').textContent='編輯';}
 const old=session,pending=queue.length?{member:old?.member.id,queue:M.clone(queue)}:null;++epoch;session=null;base=null;projected=null;meta=null;itinerary=null;queue=[];conflict='';seen=0;files.clear();lastSync=0;lastError='';closeDetail();closeSettings();v7ClearViews();MEMBERS=[];MEMBER_AVATARS={};DAY_REGION_MAP={};tripStart='';currentUser='';setAccess('locked');await CAStore.clearPrivate();if(recovery&&pending)await CAStore.put('private:recovery',pending);if(old&&revoke&&CAApi.online)try{await CAApi.request('logout',{},old)}catch(_){} }
 async function leave(){
 if(sharedRead){
  const prior=session;
  await resetPrivate(false);
  setBusy(false);renderGate();
  if(prior && CAApi.online)CAApi.request('logout',{},prior).catch(()=>{});
  return;
 }
 if(busy)return;if(queue.length){notice('有待同步變更，請先同步或在待同步管理中明確撤銷。');return}if(session&&!CAApi.online){notice('請連線後登出，才能撤銷伺服器登入憑證。');return}if(session&&!confirm('切換身分會清除私人離線資料，雲端資料不受影響。'))return;setBusy(true);try{await resetPrivate();renderGate()}finally{setBusy(false)}}
 async function enterGuest(){if(sharedRead)return;if(busy||session||access()!=='locked')return;const held=await CAStore.get('private:recovery');if(queue.length||held?.queue?.length){notice('請先處理待同步資料，再切換訪客。');return}setBusy(true);try{await resetPrivate();let p;try{p=await CAApi.request('public');await CAStore.put('public:content',p)}catch(e){if(!['OFFLINE','TRANSPORT'].includes(e.code))throw e;p=await CAStore.get('public:content');if(!p)throw e}setAccess('guest');$('v7-public-content').innerHTML=(p.items||[]).map(it=>`<article class="v7-public-card"><span class="tag">${H(it.category)}</span><h3>${H(it.title)}</h3><p>${H(it.description)}</p></article>`).join('')||'<div class="state-box">尚無公開旅遊資料。</div>'}catch(e){renderGate();notice(e.message)}finally{setBusy(false)}}
 function backToGate(){$('v7-public-content').replaceChildren();renderGate();if(CAApi.online)refreshGate()}
 function status(){if(!isMember())return;
 if(sharedRead){
  const el=$('v7-status'), text=busy?'讀取中':lastError?'更新失敗':!CAApi.online?'離線 · 上次讀取':'唯讀';
  el.innerHTML=`<button type="button" class="v7-status-button" data-status="${lastError?'error':!CAApi.online?'offline':'ok'}" aria-label="旅伴設定，${H(text)}" onclick="V7.openSettings(this)"><span class="v7-status-dot" aria-hidden="true"></span><b>${H(text)}</b></button>`;
  return;
 }
 const mode=conflict||lastError?'error':!CAApi.online?'offline':busy?'busy':queue.length?'pending':'ok',unread=base.history.filter(e=>e.seq>seen&&e.actor!==actor()).length;const label=conflict?'同步衝突':busy?'同步中':lastError?'同步失敗':queue.length?'待同步':!CAApi.online?'離線模式':'已同步';const detail=[label,!CAApi.online?'目前離線':'',queue.length?queue.length+' 筆待同步':'', '最後同步 '+dateLabel(lastSync),unread?unread+' 則新動態':'','開啟設定與離線資料'].filter(Boolean).join(' · ');const el=$('v7-status'),hadFocus=el.contains(document.activeElement);el.innerHTML=`<button type="button" class="v7-status-button" data-status="${mode}" title="${H(detail)}" aria-label="${H(detail)}" onclick="V7.openSettings(this)"><span class="v7-status-dot" aria-hidden="true"></span><b>${label}</b>${unread?`<span class="v7-unread-count" aria-hidden="true">${unread>99?'99+':unread}</span>`:''}</button>`;if(hadFocus)el.querySelector('button').focus({preventScroll:true})}
 async function sync(manual=false){if(!isMember()||busy)return;
 if(sharedRead){
  if(!manual && Date.now()-lastSync<FIFTEEN)return;
  if(!CAApi.online){status();if(manual)notice('目前離線，顯示上次讀取的資料。');return}
  const run=epoch;setBusy(true);
  try{
   const fresh=CASharedRead.validate(await CAApi.request('sync',{since:-1},session));
   if(run!==epoch||!isMember())return;
   snapshot=fresh;meta=fresh.meta;lastSync=Date.now();lastError='';
   updateTripIdentity(meta,session.member);renderMemberPills();updateViews();
   if($('v7-detail').classList.contains('open'))CASharedRead.settlement();
   if(manual)notice('✓ 已讀取最新資料');
  }catch(e){
   if(run!==epoch)return;
   if(e.code==='UNAUTHORIZED'){await resetPrivate(false);renderGate();notice('登入已到期，請重新驗證。');return}
   lastError=e.message;notice(lastError);
  }finally{if(run===epoch||!session)setBusy(false)}
  return;
 }
 if(!manual&&!queue.length&&Date.now()-lastSync<(lowData?FIFTEEN:5*60*1000))return;if(!CAApi.online){status();if(manual)notice('目前離線，使用本機資料');return}const run=epoch;setBusy(true);try{const d=await CAApi.request('sync',{since:base.seq},session);if(run!==epoch)return;merge(d);while(queue.length&&(!conflict||conflictIndex>0)){const op=queue[0];try{const r=await CAApi.request('mutate',{since:base.seq,op},session);if(run!==epoch)return;queue=queue.filter(x=>x.opId!==op.opId);merge(r);await persist()}catch(e){if(e.code==='CONFLICT'){conflict=e.message;conflictIndex=0;break}throw e}}lastSync=Date.now();lastError='';await pruneFiles();await persist();updateViews();if(manual)notice(conflict?'有變更衝突，請開啟待同步管理':queue.length?'仍有待同步變更':'✓ 已同步最新資料')}catch(e){if(run!==epoch)return;if(e.code==='UNAUTHORIZED'){await resetPrivate(false,true);renderGate();notice('登入失效，請重新驗證；未同步修改已隔離保留。');return}lastError=e.message;notice(lastError)}finally{setBusy(false);if(isMember())updateViews()}}
 async function submit(edits){requireWritable();if(!isMember())throw Error('請先登入');if(busy)throw Error('正在同步，請稍後再操作');if(conflict)throw Error('請先處理待同步衝突');if(!CAApi.online&&(!remember||!CAStore.durable)&&!CAApi.demo)throw Error('未啟用持久本機儲存，離線時只能查看');const op={opId:'op-'+uid(),edits,localTime:Date.now()};const prev=projected;const next=M.apply(projected,op,actor(),op.localTime);setBusy(true);queue.push(op);projected=next;try{await persist()}catch(e){queue.pop();projected=prev;throw Error('本機儲存失敗，未接受此次修改')}finally{setBusy(false)}updateViews();notice(CAApi.online?'已保存本機，正在同步':'已保存本機 · 待同步');if(CAApi.online)await sync(true);return true}
 function edit(kind,id,patch,remove=false){requireWritable();return {kind,id,baseRev:M.get(projected,kind,id)?.rev||0,...(remove?{remove:true}:{patch})}}
 async function undo(seq){if(sharedRead)return notice(readOnlyMessage);if(busy)return;if(queue.length){notice('請先處理待同步變更，或撤銷最後一筆本機操作。');return}if(!CAApi.online){notice('已同步的操作需連線後撤銷');return}setBusy(true);try{const r=await CAApi.request('undo',{seq,opId:'undo-'+uid(),since:base.seq},session);merge(r);await persist();updateViews();notice('✓ 已撤銷操作')}catch(e){notice(e.message)}finally{setBusy(false)}}
 async function discardLast(){if(busy||!queue.length)return;if(!confirm('撤銷最後一筆尚未確認同步的修改？若伺服器已接收，需在近期動態撤銷。'))return;queue.pop();project();await persist();updateViews();renderSettings();notice('已移除本機待同步操作')}
 async function resolveConflict(keep){if(busy||!queue.length||!conflict)return;if(conflictIndex!==0){notice('請先同步前面的待同步操作，再處理衝突');return}if(keep){if(!CAApi.online){notice('請連線後確認衝突');return}if(!confirm('確認以這筆本機修改覆寫最新版本的相關欄位？'))return;const op=queue[0],rebased={...op,opId:'op-'+uid(),edits:op.edits.map(e=>({...e,baseRev:M.get(base,e.kind,e.id)?.rev||0}))};try{M.apply(base,rebased,actor());queue[0]=rebased}catch(e){notice(e.message);return}}else{if(!confirm('捨棄第一筆衝突操作，保留其他待同步項目？'))return;queue.shift()}project();await persist();updateViews();if(CAApi.online&&!conflict)await sync(true);renderSettings()}
 function referenced(id){return ['tickets','wardrobe','expenses'].some(k=>M.active(projected,k).some(x=>x.fileId===id||x.fileIds?.includes(id)))}
 async function pruneFiles(){for(const [id,f] of [...files]){const r=M.get(projected,'files',id);if(!r||r.deleted||!referenced(id)||r.fileRevision!==f.revision){files.delete(id);await CAStore.del('private:file:'+id)}}}
 function totalBytes(){return bytes({base,queue,meta,itinerary})+[...files.values()].reduce((s,f)=>s+f.blob.size,0)}
 function fileSaved(id){const r=projected&&M.get(projected,'files',id),f=files.get(id);return !!(isMember()&&r&&f?.revision===r.fileRevision&&f.blob?.size)}
 function ticketFile(id){return M.get(projected,'tickets',id)?.fileId||''}
 function hasTicket(id){if(sharedRead)return false;return fileSaved(ticketFile(id))}
 async function fetchFile(id,save=false){if(!isMember()||!referenced(id))throw Error('找不到檔案');if(fileSaved(id))return files.get(id);if(!CAApi.online)throw Error('尚未保存離線副本');if(save&&(!remember||!CAStore.durable)&&!CAApi.demo)throw Error('需要啟用持久本機儲存');const run=epoch,r=await CAApi.request('file',{id},session);if(run!==epoch||!isMember())throw Error('身分已切換');const info=M.get(projected,'files',id);if(info.fileRevision!==r.revision||!['application/pdf','image/jpeg','image/png','image/webp'].includes(r.mime))throw Error('檔案版本或格式不正確');const arr=Uint8Array.from(atob(r.base64),c=>c.charCodeAt(0));if(arr.length>8*1048576)throw Error('單檔上限 8 MB');const f={blob:new Blob([arr],{type:r.mime}),revision:r.revision,name:r.name};if(save){if(totalBytes()+f.blob.size>LIMIT)throw Error('超過 100 MB 容量目標，請清理附件');await CAStore.put('private:file:'+id,f);files.set(id,f)}return f}
 async function toggleFile(id){if(sharedRead)return notice(readOnlyMessage);if(busy)return;setBusy(true);try{if(fileSaved(id)){if(!confirm('移除此裝置的離線副本？'))return;await CAStore.del('private:file:'+id);files.delete(id);notice('✓ 已移除離線副本')}else{await fetchFile(id,true);notice(CAStore.durable?'✓ 已保存，可離線查看':'示範暫存，本次開啟可離線查看')}updateViews()}catch(e){notice(e.message)}finally{setBusy(false)}}
 const toggleTicket=id=>sharedRead?notice(readOnlyMessage):toggleFile(ticketFile(id));
 async function downloadAll(){if(sharedRead)return notice(readOnlyMessage);if(busy||!isMember())return;const ids=[...new Set(M.active(projected,'tickets').map(t=>t.fileId).filter(id=>id&&!fileSaved(id)))];if(!ids.length){notice('所有可用憑證已保存');return}if(!confirm(`下載 ${ids.length} 份不同檔案，約 ${formatBytes(ids.reduce((s,id)=>s+(M.get(projected,'files',id)?.size||0),0))}，建議使用 Wi-Fi。`))return;setBusy(true);let n=0;try{for(const id of ids){await fetchFile(id,true);n++;notice(`已保存 ${n}/${ids.length}`)}updateViews()}catch(e){notice(e.message)}finally{setBusy(false)}}
 async function previewFile(id,title='附件'){if(sharedRead)return notice(readOnlyMessage);if(busy)return;setBusy(true);try{const f=await fetchFile(id);closeDetail();closeEditor();detailUrl=URL.createObjectURL(f.blob);$('v7-detail-title').textContent=title;$('v7-detail-body').innerHTML=`<div class="v7-note">${fileSaved(id)?'已從本機讀取 · 不使用網路':'線上預覽 · 尚未離線保存'}</div>${f.blob.type==='application/pdf'?`<iframe class="v7-preview-frame" src="${H(detailUrl)}" title="PDF 預覽"></iframe>`:`<img src="${H(detailUrl)}" alt="附件" style="width:100%;object-fit:contain;max-height:55vh;border-radius:12px">`}<a href="${H(detailUrl)}" download="${H(f.name)}" class="ticket-btn primary">${fileDownloadIcon}另存原檔</a><a href="${H(detailUrl)}" target="_blank" rel="noopener" class="ticket-btn">在新視窗開啟</a>`;$('v7-detail').classList.add('open');document.body.style.overflow='hidden'}catch(e){notice(e.message)}finally{setBusy(false)}}
 function previewTicket(id){if(sharedRead)return notice(readOnlyMessage);const r=M.get(projected,'tickets',id);if(r?.fileId)previewFile(r.fileId,r.title);else notice('尚未附檔')}
 async function prepareWardrobe(file){const url=URL.createObjectURL(file);try{const im=new Image();im.src=url;await im.decode();const draw=(max,quality)=>{const scale=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',quality)};let thumbnail=draw(256,.72);if(thumbnail.length>42000)thumbnail=draw(192,.58);if(thumbnail.length>42000)thumbnail='';const raw=draw(1600,.83);const arr=Uint8Array.from(atob(raw.split(',')[1]),x=>x.charCodeAt(0));return {file:new File([arr],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}),thumbnail}}finally{URL.revokeObjectURL(url)}}
 async function upload(kind,id,file){requireWritable();if(!file)return;if(busy||!CAApi.online||queue.length)throw Error('附件上傳需連線且先完成待同步修改');if(file.size>8*1048576||!['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type)||kind!=='tickets'&&file.type==='application/pdf')throw Error('請使用支援的檔案格式，單檔不超過 8 MB');setBusy(true);const run=epoch;try{let thumbnail='';if(kind==='wardrobe'){const optimized=await prepareWardrobe(file);file=optimized.file;thumbnail=optimized.thumbnail}const base64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(file)});if(run!==epoch)throw Error('身分已切換');const r=await CAApi.request('upload',{kind,entityId:id,baseRev:M.get(base,kind,id)?.rev||0,fileId:'file-'+uid(),opId:'upload-'+uid(),name:file.name,mime:file.type,base64,thumbnail,since:base.seq},session);merge(r);await persist();await pruneFiles();updateViews();notice('✓ 檔案已上傳')}finally{setBusy(false)}}
 async function clearFiles(){if(sharedRead)return notice(readOnlyMessage);if(busy)return;if(!confirm('清除所有本機附件？不會刪除雲端檔案或待同步修改。'))return;for(const id of [...files.keys()])await CAStore.del('private:file:'+id);files.clear();updateViews();notice('✓ 已清除附件')}
 async function markRead(){if(sharedRead)return notice(readOnlyMessage);seen=base.seq;await persist();status();renderSettings()}
 function renderSettings(){
  if(!isMember())return;
  const key=document.activeElement?.dataset.settingsKey;
  if(settingsView==='activity')renderActivity();else renderSettingsHome();
  if(settingsInFront()&&(key||!$('v7-settings').contains(document.activeElement)))focusSettings(key);
 }
 function renderSettingsHome(){
 if(sharedRead){
  $('v7-settings-title').textContent='旅伴設定';$('v7-settings-back').hidden=true;
  $('v7-settings-body').innerHTML=`<div class="v7-set-group"><div class="v7-set-row"><span><b>${H(session.member.label)}</b><small>共用試算表 · 唯讀</small></span>${memberAvatar('settings')}</div>
   <div class="v7-set-row"><span><b>${CAApi.online?'已連線':'目前離線'}</b><small>最後讀取 ${H(dateLabel(lastSync))}</small></span></div></div>
   <div class="v7-note">重新整理、離開頁面或登入到期後，請重新輸入 PIN。</div><div class="v7-set-group"><button class="v7-action danger" data-settings-key="logout" onclick="V7.logout()">登出／切換旅伴 <span>›</span></button></div>`;
  return;
 }
 $('v7-settings-title').textContent='設定與離線資料';$('v7-settings-back').hidden=true;const pending=queue.length,unread=base.history.filter(e=>e.seq>seen&&e.actor!==actor()).length; const settingsBody=$('v7-settings-body'),previousScroll=settingsBody.scrollTop;settingsBody.innerHTML=`<div class="v7-set-group"><div class="v7-set-row"><span><b>${H(session.member.label)}</b><small>個人 PIN 已驗證${remember?' · 記住裝置':''}</small></span>${memberAvatar('settings')}</div><div class="v7-set-row"><span><b>${CAApi.online?'網路已連線':'離線模式'}</b><small>最後同步 ${H(dateLabel(lastSync))}</small></span><button class="mini-btn" data-settings-key="sync" onclick="V7.sync(true)" data-v7-busy>同步</button></div>${CAApi.settingsControl?`<button class="v7-action" data-settings-key="network" onclick="CAApi.settingsControl.activate()">${H(CAApi.settingsControl.label)} <span>›</span></button>`:''}</div><div class="v7-set-group"><div class="v7-set-row"><span><b>節省流量模式</b><small>${lowData?'回到前景且超過 15 分鐘才檢查更新':'回到前景且超過 5 分鐘檢查更新'}；大型附件一律由你確認下載。</small></span><button class="mini-btn" data-settings-key="low-data" onclick="V7.toggleLowData()">${lowData?'已開啟':'已關閉'}</button></div></div><div class="v7-storage-hero"><small>本機管理容量（不含系統快取）</small><span class="v7-storage-number">${formatBytes(totalBytes())}</span><div class="v7-storage-bar"><span style="width:${Math.min(100,totalBytes()/LIMIT*100)}%"></span></div><small>100 MB 目標 · ${CAStore.durable&&remember?'持久儲存':'本次頁面暫存，不保證重開保留'}</small></div><div class="v7-set-group"><div class="v7-set-row"><span>離線附件<small>${files.size} 個不同檔案</small></span><b>${formatBytes([...files.values()].reduce((s,f)=>s+f.blob.size,0))}</b></div><button class="v7-action" data-settings-key="download" onclick="V7.downloadAll()">全部憑證離線保存 ${fileDownloadIcon}</button><button class="v7-action danger" data-settings-key="clear-files" onclick="V7.clearFiles()">清除離線附件 <span>›</span></button></div><div class="v7-set-group"><div class="v7-set-row"><span><b>待同步管理</b><small>${pending} 筆 · ${conflict?H(conflict):'變更保留在本機'}</small></span></div>${queue.map((op,i)=>`<div class="v7-set-row"><span>${i+1}. ${H(kindLabel(op.edits[0].kind))}<small>${H(op.edits[0].patch?.title||op.edits[0].patch?.name||'修改紀錄')}</small></span></div>`).join('')}${pending?'<button class="v7-action" data-settings-key="discard" onclick="V7.discardLast()">撤銷最後一筆待同步操作</button>':''}${conflict?'<div class="v7-set-row"><button class="sheet-btn-sec" data-settings-key="cloud" onclick="V7.resolveConflict(false)">採用雲端版本</button><button class="submit-btn" data-settings-key="local" onclick="V7.resolveConflict(true)">確認保留本機修改</button></div>':''}</div><div class="v7-set-group"><button type="button" class="v7-action v7-activity-entry" data-settings-key="activity" onclick="V7.openActivity()"><span><b>近期動態</b><small>${unread?unread+' 則未讀':'查看操作紀錄'}</small></span><span class="v7-activity-trailing">${unread?`<span class="v7-activity-count">${unread>99?'99+':unread}</span>`:''}<span aria-hidden="true">›</span></span></button></div><div class="v7-set-group"><button class="v7-action danger" data-settings-key="logout" onclick="V7.logout()">登出／切換旅伴 <span>›</span></button></div><div class="v7-note">測試版：私人快取未加密。重要憑證另存至 iPhone「檔案」。系統可能清理儲存資料；登出前請先完成同步。</div>`;settingsBody.scrollTop=previousScroll}
 function renderActivity(){if(!isMember())return;const unread=base.history.filter(e=>e.seq>seen&&e.actor!==actor()).length;const body=$('v7-settings-body'),top=body.scrollTop;$('v7-settings-title').textContent='近期動態';$('v7-settings-back').hidden=false;body.innerHTML=`<div class="v7-set-group"><div class="v7-set-row"><b>近期動態 · ${unread} 則未讀</b><button class="mini-btn" data-settings-key="mark-read" onclick="V7.markRead()">全部已讀</button></div>${[...base.history].reverse().slice(0,20).map(e=>`<div class="v7-set-row"><span>${e.seq>seen&&e.actor!==actor()?'● ':''}<b>${avatarSrc(label(e.actor))?`<img class="v7-inline-avatar" src="${H(avatarSrc(label(e.actor)))}" alt="" onerror="this.remove()">`:""}${H(label(e.actor))} ${H(e.undoOf?'撤銷':e.action)} ${H(kindLabel(e.kind))}</b><small>${H(e.title)} · ${H(dateLabel(e.time))}</small></span>${e.actor===actor()&&!e.undoOf&&!base.history.some(x=>x.undoOf===String(e.seq))?`<button class="mini-btn" data-settings-key="undo-${e.seq}" onclick="V7.undo(${e.seq})">撤銷</button>`:''}</div>`).join('')||'<div class="v7-set-row">尚無操作紀錄</div>'}</div>`;body.scrollTop=top}
 function openActivity(){if(sharedRead||!isMember())return;settingsScroll=$('v7-settings-body').scrollTop;settingsView='activity';renderSettings();$('v7-settings-body').scrollTop=0;focusSettings()}
 function backSettings(){if(!isMember())return;settingsView='home';renderSettings();$('v7-settings-body').scrollTop=settingsScroll;focusSettings('activity')}
 function settingsBackOrClose(){if(settingsView==='activity')backSettings();else closeSettings()}
 function openSettings(trigger){
  if(!isMember())return;
  settingsReturnSelector=trigger?.matches('.v7-status-button')?'#v7-status .v7-status-button':'#global-user-btn';
  settingsView='home';settingsScroll=0;renderSettings();
  $('v7-settings').classList.add('open');$('v7-settings-body').scrollTop=0;document.body.style.overflow='hidden';
  document.addEventListener('focusin',containSettingsFocus);
  document.addEventListener('keydown',cycleSettingsFocus);
  focusSettings();
 }
 async function toggleLowData(){if(sharedRead)return notice(readOnlyMessage);lowData=!lowData;await persist();renderSettings();notice(lowData?'已啟用節省流量':'已切換一般同步頻率')}
 function connectionChanged(){
  if ($('v7-settings').classList.contains('open')) renderSettings();
  if (CAApi.online) checkSession(); else status();
 }
 async function init(){
 if(sharedRead){
  document.body.dataset.sharedRead='true';document.body.dataset.readonly='true';
  for(const btn of document.querySelectorAll('.bottom-inner [data-group]'))btn.hidden=!['itinerary','expenses'].includes(btn.dataset.group);
  document.querySelector('.v7-overline').textContent='TRAVEL COMPANION · V7';
  document.title='加拿大 2027 · V7';
  $('global-user-btn').setAttribute('aria-label','旅伴設定');
  renderGate();await refreshGate();
  if('serviceWorker' in navigator && window.isSecureContext && !CAApi.demo)
   navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
  return;
 }
 await CAStore.ready();health=await CAStore.get('public:health');const p=await CAStore.get('private:state');if(!CAApi.demo&&p?.session?.expires>Date.now()&&p.base&&p.meta){({session,base,meta,itinerary,queue,seen,lastSync}=p);lowData=p.lowData!==false;queue=queue||[];remember=true;project();for(const k of await CAStore.keys())if(String(k).startsWith('private:file:')){const f=await CAStore.get(k);if(f?.blob instanceof Blob)files.set(String(k).slice(13),f)}setAccess('member');v7Activate(meta,session.member);status();if(CAApi.online)sync(false)}else{const recovery=p?.queue?.length?{member:p.session.member.id,queue:p.queue}:await CAStore.get('private:recovery');await CAStore.clearPrivate();if(recovery&&!CAApi.demo)await CAStore.put('private:recovery',recovery);renderGate();if(CAApi.online)await refreshGate()}if('serviceWorker'in navigator&&window.isSecureContext&&!CAApi.demo)navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('SW',e))}
 function checkSession(){
 if(sharedRead&&session&&session.expires<=Date.now()){
  resetPrivate(false).then(()=>{setBusy(false);renderGate();notice('登入已到期，請重新驗證。')});return;
 }
 if(busy)return;if(session&&session.expires<=Date.now()){resetPrivate(false,true).then(renderGate);return}status();if(isMember()&&CAApi.online)sync(false)}
 window.addEventListener('online',connectionChanged);window.addEventListener('offline',connectionChanged);document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkSession()});window.addEventListener('pageshow',checkSession);
 if(sharedRead)window.addEventListener('pagehide',()=>{
  resetPrivate(false);setBusy(false);renderGate();
 });
 return {readOnly:sharedRead,sharedRead,sharedSnapshot:()=>isMember()?snapshot:null,isMember,memberId,memberAvatar,avatarSrc,label,data,meta:()=>meta,itinerary:()=>itinerary,uid,edit,submit,init,renderGate,refreshGate,selectMember,login,enterGuest,backToGate,logout:leave,openSettings,closeSettings,openActivity,backSettings,settingsBackOrClose,closeDetail,sync,hasTicket,toggleTicket,previewTicket,downloadAll,fileSaved,toggleFile,previewFile,upload,clearFiles,discardLast,resolveConflict,undo,markRead,toggleLowData,readOnlyNotice:()=>notice(sharedRead?readOnlyMessage:'請先登入'),get busy(){return busy}};
})();
window.addEventListener('DOMContentLoaded',()=>V7.init().catch(e=>{document.getElementById('v7-gate-error').textContent=e.message||'初始化失敗'}));
