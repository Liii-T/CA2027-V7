/* V7 beta controller: authenticated test API, local-first optimistic queue, explicit conflict resolution. */
const V7=(()=>{
 const $=id=>document.getElementById(id), H=esc, A=escAttr, M=CA_MODEL;
 const ACTIVE_SYNC=30000, LOW_DATA_SYNC=300000, RETRY_SYNC=1000, LIMIT=100*1024*1024;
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
 let health=null,session=null,base=null,meta=null,itinerary=null,projected=null,queue=[],seen=0,remember=true,epoch=0,busy=false,conflict='',conflictIndex=-1,lastError='',lastSync=0,lowData=false,files=new Map(),detailUrl=null;
 let autoSyncTimer=null,lastSyncAttempt=0,viewsPending=false,metadataPending=false;
 let syncing=false,syncPromise=null,localSave=null,persistTail=Promise.resolve(),lastErrorCode='',busyRetries=0;
 let retryAt=0,refreshPending=false,lastSyncNotice='',lastSyncNoticeAt=0;
 let retrySourceBaseline=null;
 let verifyPending=false;
 let detailSerial=0,fileCacheEpoch=0;
 let activeAttachment=null;
 const wardrobePreviews=new Map();
 let gateRefresh=null,loginCandidate=null;
 let savingOffline=false,activeUploads=0,pageUpdateTask=null,pageUpdatePaused=false,pageUpdateSerial=0;
 const previewFiles=new Map(),fileReads=new Map(),fileLinks=new Map();
 const PREVIEW_LIMIT=32*1024*1024;
 let expiryTimer;
 function armExpiry(){
  clearTimeout(expiryTimer);
  if(session&&ownsPage()){
   expiryTimer=setTimeout(()=>{
    if(!session||!ownsPage())return;
    if(session.expires>Date.now()){armExpiry();return}
    if(busy){expiryTimer=setTimeout(armExpiry,500);return}
    checkSession();
   },Math.min(2147483647,Math.max(0,session.expires-Date.now())));
  }
 }
 const access=()=>document.body.dataset.access;
 const ownsPage=()=>!window.CAOwner||CAOwner.hasOwnership;
 const holdsLease=()=>!window.CAOwner||CAOwner.hasLease;
 const isMember=()=>ownsPage()&&access()==='member'&&!!session&&session.expires>Date.now();
 const memberId=()=>isMember()?session.member.id:'';
 const data=()=>isMember()?projected:null;
 const actor=()=>memberId();
 const label=id=>id==='all'?'全員':id==='sheet'?'Google Sheet':meta?.members.find(m=>m.id===id)?.label||'—';
 const formatBytes=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':(n/1024).toFixed(1)+' KB';
 const dateLabel=t=>t?new Date(t).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'尚未同步';
 const bytes=x=>new TextEncoder().encode(JSON.stringify(x||null)).length;
 const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 function notice(msg){if(access()==='locked')$('v7-gate-error').textContent=msg;else showToast(msg)}
 function syncInterval(){return lowData?LOW_DATA_SYNC:ACTIVE_SYNC}
 function syncNotice(message){
  if(message===lastSyncNotice&&Date.now()-lastSyncNoticeAt<30000)return;
  lastSyncNotice=message;lastSyncNoticeAt=Date.now();notice(message);
 }
 function deferRetry(waiting){
  busyRetries=waiting?busyRetries+1:0;
  const delay=waiting?Math.min(60000,10000*2**Math.min(busyRetries-1,3)):queue.length?ACTIVE_SYNC:syncInterval();
  // Pick once per failed attempt so focus/online events cannot move the deadline.
  retryAt=Date.now()+delay+(waiting?Math.floor(Math.random()*delay*0.2):0);
 }
 function recordFreshness(d,fallbackTime){
  refreshPending=d.refreshPending===true;
  if(refreshPending)return;
  const stamp=Object.hasOwn(d,'sourceSyncedAt')?Number(d.sourceSyncedAt):fallbackTime;
  if(Number.isFinite(stamp)&&stamp>0&&stamp<=Date.now())lastSync=Math.max(lastSync,stamp);
 }
 function intervalLabel(){
  return lowData?'每 5 分鐘更新':'每 30 秒更新';
 }
 function interactionActive(){
  return !!document.querySelector('#v7-editor.open,#v7-detail.open,#record-action-menu,.modal-backdrop.open:not(#v7-settings),.sheet-backdrop.open,.swipe-card.swiping')
   || typeof planDrag!=='undefined'&&!!planDrag
   || !!document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]');
 }
 function canAutoSync(){return !pageUpdatePaused&&isMember()&&!document.hidden&&CAApi.online}
 function stopAutoSync(){if(autoSyncTimer!==null)clearTimeout(autoSyncTimer);autoSyncTimer=null}
 function scheduleAutoSync(delay){
  stopAutoSync();
  if(!canAutoSync()||busy||syncing)return;
  const now=Date.now();
  const due=retryAt>now?retryAt-now:
   runnable()>=0||lastError||refreshPending?0:
   Math.max(0,Math.max(lastSync,lastSyncAttempt)+syncInterval()-now);
  const nextWake=queue.reduce((ms,op,i)=>{
   const after=op.undoUntil||op.photoRetryAt;
   return after>now&&!blocked.has(op.opId)&&priorDependency(i)<0?Math.min(ms,after-now):ms;
  },Infinity);
  const wait=delay??Math.min(viewsPending?RETRY_SYNC:Infinity,due,nextWake);
  autoSyncTimer=setTimeout(autoSyncTick,wait);
 }
 async function autoSyncTick(){
  autoSyncTimer=null;
  if(session&&session.expires<=Date.now()){checkSession();return}
  if(!canAutoSync())return;
  if(busy||syncing||interactionActive()&&!queue.length){scheduleAutoSync(RETRY_SYNC);return}
  if(viewsPending)updateViews();
  await sync(false);
  scheduleAutoSync();
 }
 function applyMetadata(){
  if(!isMember()||!meta)return;
  MEMBERS=meta.members.map(member=>member.label);
  MEMBER_AVATARS=Object.fromEntries(meta.members.map(member=>[member.label,member.settingsAvatar||member.avatar||'']));
  DAY_REGION_MAP=meta.days||{};
  tripStart=meta.startDate;
  const member=meta.members.find(person=>person.id===session.member.id);
  if(member){session.member={...session.member,...member};currentUser=member.label}
  metadataPending=true;
 }
 function setAccess(a){document.body.dataset.access=a;armExpiry();$('v7-public').hidden=a!=='guest';$('v7-gate').hidden=a!=='locked';window.scrollTo(0,0);scheduleAutoSync()}
 function setBusy(v){busy=v;document.querySelectorAll('[data-v7-busy]').forEach(el=>el.disabled=v);status();if(settingsInFront()&&!$('v7-settings').contains(document.activeElement))focusSettings();scheduleAutoSync()}
 function avatar(m,i){
  const src = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i.test(m.avatar||'') ? m.avatar : '';
  return `<span class="v7-avatar" style="--member-color:${color[i%4]}">${src?`<img src="${H(src)}" alt="">`:'🐷'}</span>`;
 }
 function memberAvatar(placement){
  const id=memberId();
  if(!id)return '';
  const member=meta?.members?.find(person=>person.id===id);
  const background=color[M.members.indexOf(id)]||'#eaeaf0';
  const source=[member?.settingsAvatar,member?.avatar].find(value=>
   typeof value==='string'&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i.test(value)
  );
  const image=source?`<img src="${H(source)}" alt="" onerror="this.remove()">`:'';
  const variant=placement==='header'?'v7-header-avatar':'v7-settings-avatar';
  return `<span class="v7-avatar v7-member-avatar ${variant}" aria-hidden="true" style="--member-color:${background}"><span>🐷</span>${image}</span>`;
 }
 function renderGate(){setAccess('locked');$('v7-intro').textContent='選擇你的頭像，開始規劃加拿大之旅。';$('v7-gate-error').textContent='';const list=health?.members||[];$('v7-gate-content').innerHTML=list.length?`<div class="v7-avatars">${list.map((m,i)=>`<button class="v7-person" data-person="${A(m.id)}" data-v7-busy onclick="V7.selectMember('${A(m.id)}')">${avatar(m,i)}<span>${H(m.label)}</span></button>`).join('')}</div>${health.guestEnabled?'<button class="v7-guest-btn" data-v7-busy onclick="V7.enterGuest()"><span><strong>以訪客身分瀏覽</strong><small>不需 PIN · 僅限公開資料</small></span><span>›</span></button>':''}`:'<div class="v7-note">尚未連線至 V7 資料服務。請先設定連線。</div><button class="submit-btn" data-v7-busy onclick="V7.refreshGate()">重新連線</button>';$('v7-gate-tools').innerHTML=`<div class="v7-demo-tip">${CAApi.demo?'互動測試 · 全部是示意資料，不會讀寫 Google Sheet。':health?.testOnly?'隔離測試資料，不會讀寫正式旅行表。':'共同旅行資料 · 連線至 Google Sheet'}</div>`}
 async function refreshGate(){
  if(!ownsPage()||access()!=='locked')return;
  if(gateRefresh)return gateRefresh;
  const run=epoch,blocking=!health?.members?.length;
  if(blocking)setBusy(true);
  const current=()=>run===epoch&&ownsPage()&&access()==='locked';
  const task=(async()=>{
   try{
    const next=await CAApi.request('health');
    if(!current())return;
    health=next;await CAStore.put('public:health',next);
    // A cached role gate is already usable. Its background health response must
    // not replace a PIN form or a login that started while the request ran.
    if(current()&&!$('v7-pin')&&(blocking||!busy))renderGate();
   }catch(e){
    if(!current()||$('v7-pin')||!blocking&&busy)return;
    if(blocking){health=await CAStore.get('public:health');if(!current())return;renderGate();notice(e.message)}
   }finally{if(blocking&&current())setBusy(false)}
  })();
  gateRefresh=task;
  try{return await task}finally{if(gateRefresh===task)gateRefresh=null}
 }
 function revokeUnusedLogin(candidate){
  if(!candidate?.token||candidate.token===session?.token)return;
  // Cleanup has its own captured token and never holds the role gate hostage.
  void CAApi.request('logout',{},candidate).catch(()=>{});
 }
 function clearLoginCandidate(){const candidate=loginCandidate;loginCandidate=null;revokeUnusedLogin(candidate)}
 function selectMember(id){if(busy)return;const m=health?.members.find(x=>x.id===id);if(!m)return;if(health.pinRequired===false){login(id);return;}const hint=CAApi.loginHint?.(id);$('v7-gate-error').textContent='';$('v7-intro').textContent='首次啟用裝置時驗證一次即可。';$('v7-gate-content').innerHTML=`<div class="v7-pin-head"><button class="mini-btn" onclick="V7.renderGate()">‹ 返回</button><span>個人驗證</span><span style="width:42px"></span></div><div class="v7-pin-person">${avatar(m,health.members.indexOf(m))}<strong>${H(m.label)}，歡迎回來</strong></div><form class="v7-pin-form" onsubmit="event.preventDefault();V7.login('${A(id)}')"><label class="field-label" for="v7-pin">個人 6 位數 PIN</label><input id="v7-pin" class="field-input v7-pin-input" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off" placeholder="••••••"><label class="v7-remember"><input type="checkbox" id="v7-remember" checked>記住此裝置</label><button class="submit-btn" data-v7-busy>開始使用</button></form>${hint?`<p class="v7-demo-tip">${H(hint)}</p>`:''}`;$('v7-pin').addEventListener('input',e=>e.target.value=e.target.value.replace(/\D/g,'').slice(0,6));$('v7-pin').focus()}
 function memberActivity(e){
  return M.members.includes(e.actor)&&(!e.source||e.source==='app')&&!/^(drive-import-|sheet-|import-)/.test(e.opId||'');
 }
 // Keep only original field values needed for comparing a queued edit.
 // Do not rebase destructive, ordered, monetary or cross-record changes automatically.
 function originalFields(edits,state){
  if(edits.length!==1)return null;
  const e=edits[0],row=M.get(state,e.kind,e.id);
  if(!row||row.deleted||!e.patch||row.rev!==e.baseRev||!['exp','food','hotel','todo','plans'].includes(e.kind))return null;
  const keys=Object.keys(e.patch);
  if(!keys.length||!keys.every(k=>['name','title','address','feature','note','meta','linkUrl','done','checked','priority','owner','due'].includes(k)))return null;
  return Object.fromEntries(keys.map(k=>[k,row[k]]));
 }
 function reconcileFields(op,state){
  if(!op.original||op.edits.length!==1)return op;
  const e=op.edits[0],row=M.get(state,e.kind,e.id);
  if(!row||row.deleted||row.rev<=e.baseRev||!Object.keys(e.patch).every(k=>row[k]===op.original[k]))return op;
  return {...op,edits:[{...e,baseRev:row.rev}]};
 }
 // Operations stay in their original order for projection and recovery. Only
 // independent records may pass a rejected write on the way to the server.
 const blocked=new Map();
 const queueLabels={name:'名稱',title:'標題',cad:'加幣',twd:'台幣',manualTwd:'手動台幣',priceMode:'計價方式',note:'備註',region:'地區',category:'類別',date:'日期',checked:'加入規劃',due:'期限',ticketIds:'憑證',slot:'時段',day:'日期',order:'順序',address:'地址',amount:'金額',rate:'匯率',shares:'分攤',payer:'付款人',done:'完成',meta:'詳細備註',priority:'優先度',owner:'負責人',feature:'特色',sourceId:'來源'};
 function related(a,b){
  function refs(e){
   const rows=[M.get(base,e.kind,e.id),e.patch];
   return rows.flatMap(r=>r?[r.sourceId,r.target,r.clothingId,r.planId,r.fileId,...(r.ticketIds||[]),...(r.fileIds||[])]:[]).filter(Boolean);
  }
  return a.edits.some(x=>b.edits.some(y=>
   x.kind===y.kind&&x.id===y.id||refs(x).includes(y.id)||refs(y).includes(x.id)||
   (x.kind==='plans'&&y.kind==='plans'&&[x,y].some(e=>e.remove||['day','slot','order'].some(k=>k in (e.patch||{}))))||
   (['expenses','transfers'].includes(x.kind)&&['expenses','transfers'].includes(y.kind)&&[x.kind,y.kind].includes('transfers'))));
 }
 function priorDependency(index){
  return queue.findIndex((other,j)=>j<index&&related(other,queue[index]));
 }
 function nextDependency(index){
  return queue.findIndex((other,j)=>j>index&&related(other,queue[index]));
 }
 function relatedBeyondPhoto(index,op=queue[index]){
  return queue.some((other,j)=>j>index&&related(other,op)&&
   !(other.photo&&op.edits[0].kind===other.edits[0].kind&&other.edits[0].id===op.edits[0].id));
 }
 // No later edit to this record can have been sent yet. Release just the
 // revision reserved for the cancelled attachment, preserving renames and deletes.
 function withoutPhoto(op){
  const {kind,id}=op.edits[0],index=queue.indexOf(op);
  return queue.map((other,i)=>{
   if(i<=index||!other.edits.some(e=>e.kind===kind&&e.id===id))return other;
   return {...other,edits:other.edits.map(e=>e.kind===kind&&e.id===id?{...e,baseRev:e.baseRev-1}:e)};
  }).filter(other=>other!==op);
 }
 function skipReplacedPhoto(op){
  if(!op?.photo||op.uncertain||blocked.has(op.opId))return;
  const index=queue.indexOf(op),{kind,id}=op.edits[0];
  if(index>=0&&queue.some((other,i)=>i>index&&other.edits.some(e=>e.kind===kind&&e.id===id&&(other.photo&&kind!=='expenses'||e.remove)))){
   queue=withoutPhoto(op);project();
  }
 }
 function project(){
  projected=base;conflict='';conflictIndex=-1;blocked.clear();
  for(const [i,op] of queue.entries()){
   if(queue.some((earlier,j)=>j<i&&blocked.has(earlier.opId)&&related(earlier,op))){
    blocked.set(op.opId,'等待前一筆關聯修改');continue;
   }
   try{
    const candidate=reconcileFields(op,projected);
    projected=M.apply(projected,candidate,session.member.id,op.localTime||Date.now());
    queue[i]=candidate;
   }catch(e){
    blocked.set(op.opId,e.message);
    if(conflictIndex===-1){conflict=e.message;conflictIndex=i}
   }
  }
 }
 function runnable(target='',includeFailed=false,attempted=new Set()){
  return queue.findIndex((op,i)=> (!target||target===op.opId)&&$('v7-editor-form').dataset.repair!==op.opId&&!attempted.has(op.opId)&&
   !(op.undoUntil>Date.now())&&(includeFailed||!op.failure&&!(op.photoRetryAt>Date.now()))&&!blocked.has(op.opId)&&priorDependency(i)<0);
 }
 function pendingTitle(op){
  const e=op.edits[0],row=M.get(projected,e.kind,e.id)||M.get(base,e.kind,e.id);
  return kindLabel(e.kind)+' · '+(e.patch?.name||e.patch?.title||row?.name||row?.title||row?.day||e.id)+(op.edits.length>1?' 等 '+op.edits.length+' 筆':'');
 }
 const repairEditors=()=>({exp:id=>editTrip('exp',id),food:id=>editTrip('food',id),hotel:id=>editTrip('hotel',id),plans:editPlan,todo:editTodo,expenses:editExpense,packing:editPacking,wardrobe:editWardrobe,tickets:editTicket});
 function pendingRow(op,i){
  const e=op.edits[0],wait=priorDependency(i),next=nextDependency(i);
  const message=blocked.get(op.opId)||(op.uncertain?'等待核對雲端結果':op.failure||'');
  const detail=message.replace(/^\[(\w+)\]/,(_,key)=>'欄位「'+(queueLabels[key]||key)+'」');
  const fields=Object.keys(e.patch||{}).map(f=>queueLabels[f]||f);
  const action=e.remove?'刪除':!e.baseRev?'新增':'修改';
  const description=op.photo?'上傳'+attachmentName(e.kind):action+(e.baseRev&&fields.length?' · '+fields.slice(0,5).join('、')+(fields.length>5?'…':''):'');
  const control=(key,text)=>`<button class="mini-btn" data-settings-key="${key}-${H(op.opId)}" data-op="${H(op.opId)}" onclick="V7.pendingAction(this.dataset.op,'${key}')">${text}</button>`;
  const editable=!op.photo&&op.edits.length===1&&e.patch&&repairEditors()[e.kind]&&!blocked.has(op.opId)&&wait<0&&!relatedBeyondPhoto(i)&&!op.uncertain;
  const canDiscard=next<0||op.photo&&!blocked.has(op.opId);
  return `<div class="v7-set-row pending-row"><span><b>${i+1}. ${H(pendingTitle(op))}</b><small>${H(description)}</small>
   ${message?'<small class="v7-error">'+H(detail)+'</small>':''}
   ${wait>=0?'<small>先處理第 '+(wait+1)+' 筆關聯修改</small>':''}
   ${!canDiscard?'<small>第 '+(next+1)+' 筆與此項相關，請先處理後續修改再撤銷</small>':''}</span>
   <div class="pending-actions">${wait<0?control('retry','重試'):''}${editable?control('edit','編輯'):''}${canDiscard&&!op.uncertain?control('discard','撤銷'):''}</div></div>`;
 }
 function validReplacement(list){
  let state=base;
  for(const op of list){
   if(blocked.has(op.opId))continue;
   state=M.apply(state,reconcileFields(op,state),actor(),op.localTime);
  }
 }
 async function pendingAction(id,action){
  if(!isMember()||busy||syncing){notice('正在同步或儲存，請稍候');return}
  const index=queue.findIndex(x=>x.opId===id),op=queue[index];
  if(!op)return;
  if(action==='retry'){
   if(priorDependency(index)>=0){notice('請先處理前面的關聯修改');return}
   return sync(true,false,id);
  }
  if(op.uncertain){notice('請先重試以核對雲端結果');return}
  if(action==='edit'?relatedBeyondPhoto(index):nextDependency(index)>=0&&(!op.photo||blocked.has(id))){notice('請先處理後續關聯修改');return}
  if(action==='discard'){
   if(!confirm(op.photo?'取消上傳「'+op.photo.name+'」？原有資料會保留。':'撤銷「'+pendingTitle(op)+'」的本機待同步操作？'))return;
   const rest=op.photo&&!blocked.has(id)?withoutPhoto(op):queue.filter(x=>x!==op);
   try{validReplacement(rest)}catch(e){notice('仍有關聯修改，無法撤銷：'+e.message);return}
   if(!await replaceQueue(rest))return;
   updateViews();renderSettings();notice(op.photo?'已取消附件上傳，原有資料已保留':'已撤銷指定的本機操作');scheduleAutoSync();return;
  }
  const e=op.edits[0],open=repairEditors()[e.kind];
  if(action!=='edit'||op.photo||!open||!e.patch||op.edits.length!==1||blocked.has(id)||priorDependency(index)>=0)return;
  closeSettings();open(e.id);
  const form=$('v7-editor-form');
  if(!$('v7-editor').classList.contains('open'))return;
  form.dataset.repair=id;
  form.querySelectorAll('.sheet-btn-danger,input[type=file]').forEach(el=>{el.disabled=true;el.hidden=true});
  $('v7-editor-title').textContent='編輯待同步 · '+kindLabel(e.kind);
  $('v7-editor-save').textContent='儲存並重試';
 }
 async function repairPending(id,edits){
  if(syncing)throw Error('同步中，請稍後再儲存');
  const index=queue.findIndex(x=>x.opId===id),op=queue[index],e=op?.edits[0],change=edits[0];
  if(!op||op.photo||op.uncertain||blocked.has(id)||priorDependency(index)>=0||relatedBeyondPhoto(index)||
   edits.length!==1||!change.patch||change.kind!==e.kind||change.id!==e.id||M.get(projected,e.kind,e.id)?.rev!==change.baseRev)
   throw Error('待同步狀態已變更，請關閉後重新確認');
  const edit={...e,patch:{...e.patch,...change.patch}};
  const updated={opId:'op-'+uid(),edits:[edit],original:originalFields([edit],base),localTime:Date.now()};
  const list=queue.slice();list[index]=updated;
  if(relatedBeyondPhoto(index,updated)||list.some((x,j)=>j<index&&related(x,updated)))throw Error('請先處理其他關聯修改');
  validReplacement(list);
  if(!await replaceQueue(list))throw Error('無法儲存修改，原本項目仍保留');
  updateViews();notice(CAApi.online?'已更新，正在重試':'已更新本機待同步項目');
  if(CAApi.online)void sync(true,true,updated.opId);
  return true;
 }
 function conflictDetails(){
  const edit=queue[conflictIndex]?.edits?.[0];
  if(!edit)return '';
  const row=M.get(base,edit.kind,edit.id);
  if(!row||row.deleted)return '<p>雲端已無這筆資料</p>';
  const labels={name:'名稱',title:'標題',address:'地址',note:'備註',feature:'特色',meta:'詳細備註',cad:'CAD',twd:'TWD',order:'順序',slot:'時段',checked:'加入規劃',done:'完成',amount:'金額'};
  const show=v=>H(String(typeof v==='object'?JSON.stringify(v):v??'—').slice(0,150));
  return '<div class="v7-note" style="overflow-wrap:anywhere">第 '+(conflictIndex+1)+' 筆 · '+H(row.name||row.title||kindLabel(edit.kind))+
   (edit.remove?' · 本機要求刪除':Object.entries(edit.patch||{}).map(([k,v])=>'<br>'+H(labels[k]||k)+'　手機 '+show(v)+' ／ 雲端 '+show(row[k])).join(''))+'</div>';
 }
 function validateDelta(d){
  if(!Number.isSafeInteger(d?.seq)||(!d.full||queue.length)&&d.seq<(base?.seq||0)||!d.records||typeof d.records!=='object'||Array.isArray(d.records)||
     (d.events!=null&&!Array.isArray(d.events)))throw apiError('INVALID_SYNC','同步回覆不完整或版本較舊，請稍後重新同步');
 }
 function merge(d,fallbackTime=Date.now()){
  validateDelta(d);
  if(d.meta&&JSON.stringify(meta)!==JSON.stringify(d.meta)){
   meta=d.meta;applyMetadata();
  }
  if(d.itinerary&&JSON.stringify(itinerary)!==JSON.stringify(d.itinerary))itinerary=d.itinerary;
  const events=(d.events||[]).filter(memberActivity);
  const accepted=new Set(events.filter(e=>e.actor===session.member.id).map(e=>e.opId));
  base=M.merge(base,{...d,events});
  // A timed-out upload may have committed even if its event has fallen out
  // of the activity window. Its unique file ID also proves the attachment.
  queue=queue.filter(op=>!accepted.has(op.opId)&&!(op.photo&&attached(base,op)));
  project();
  recordFreshness(d,fallbackTime);
 }
 function privateWrite(write,draining=false){
  if(!(draining?holdsLease():ownsPage()))return Promise.reject(Error('此分頁已暫停，請回到目前使用中的分頁'));
  const run=epoch;
  const task=persistTail.catch(()=>{}).then(async()=>{if(run!==epoch||!holdsLease())throw Error('身分已切換');return write()});
  persistTail=task;return task;
 }
 async function clearPrivateState(recovery=null){
  await CAStore.savePrivate(null,recovery,true);
 }
 async function persist(localOwner=false,clearPrevious=false){
  if(localSave&&!localOwner)await localSave;
  if(!session||!holdsLease())return;
  // The model and metadata are replaced, never edited in place. Freeze the queue
  // membership before waiting for IndexedDB, which clones the snapshot on put.
  const snapshot={session:{...session},base,meta,itinerary,queue:queue.slice(),seen,lastSync,lowData,refreshPending},keep=remember;
  const recovery=!keep&&snapshot.queue.length?{member:snapshot.session.member.id,queue:snapshot.queue}:null;
  return privateWrite(()=>CAStore.savePrivate(keep?snapshot:null,recovery,clearPrevious),true);
 }
 function updateViews(){
  if(!isMember())return;
  if(document.hidden||interactionActive()){viewsPending=true;status();scheduleAutoSync();return}
  viewsPending=false;
  if(metadataPending){renderMemberPills();metadataPending=false}
  refreshModelViews();pruneWardrobePreviews();status();
  if($('v7-settings').classList.contains('open'))renderSettings();
 }
 function cancelPageUpdate(){
  ++pageUpdateSerial;pageUpdatePaused=false;pageUpdateTask=null;scheduleAutoSync();
 }
 function preparePageUpdate(options={}){
  if(pageUpdateTask)return pageUpdateTask;
  const serial=++pageUpdateSerial,run=epoch,signal=options.signal;
  const progress=message=>{try{options.onProgress?.(message)}catch(_){}};
  const blocked=message=>{progress(message);if(!options.onProgress)notice(message);return false};
  const cancelled=()=>signal?.aborted||serial!==pageUpdateSerial;
  const editingSave=()=>$('v7-editor')?.classList.contains('open')&&$('v7-editor-save')?.getAttribute('aria-busy')==='true';
  const dragging=()=>typeof planDrag!=='undefined'&&!!planDrag||!!document.querySelector('.swipe-card.swiping');
  const dirty=()=>typeof editorHasUnsavedChanges==='function'?editorHasUnsavedChanges():
   !!($('v7-editor')?.classList.contains('open')&&typeof editorAction==='function');
  const working=()=>busy||syncing||savingOffline||!!localSave||activeUploads>0||editingSave();
  const changed=()=>run!==epoch||!ownsPage()||!holdsLease();
  const abort=()=>{if(serial===pageUpdateSerial)cancelPageUpdate()};
  signal?.addEventListener('abort',abort,{once:true});
  let ready=false;
  const task=(async()=>{
   if(cancelled())return false;
   if(changed())return blocked('此分頁已暫停，請回到目前使用中的分頁更新。');
   if(dragging())return blocked('請先放開正在拖拉的項目，再更新介面。');
   if(dirty()&&!editingSave()&&!activeUploads)return blocked('尚有未儲存的內容，請先儲存或關閉編輯。');
   pageUpdatePaused=true;stopAutoSync();
   const deadline=Date.now()+120000;
   progress(working()?'正在等候目前的同步或儲存完成；完成後會自動更新，可按「稍後更新」取消。':'正在保存本機資料…');
   // Existing requests have transport timeouts. Pause new polling so completing
   // one read cannot immediately start another while the update waits.
   while(true){
    if(cancelled())return false;
    if(changed())return blocked('身分或使用中的分頁已變更，已取消這次更新。');
    if(dragging())return blocked('請先放開正在拖拉的項目，再更新介面。');
    if(dirty()&&!editingSave()&&!activeUploads)return blocked('尚有未儲存的內容，請先儲存或關閉編輯。');
    if(!working())break;
    if(Date.now()>=deadline)return blocked('目前操作仍未完成，已保留資料並取消更新；請確認操作狀態後再試。');
    await new Promise(resolve=>setTimeout(resolve,100));
   }
   if(queue.length&&(!remember||!CAStore.durable))return blocked('此裝置尚未持久保存變更，請先完成同步再更新。');
   progress('正在保存本機資料…');
   try{
    await persist();
    // Follow writes appended while the preceding transaction was completing.
    let tail;
    do{tail=persistTail;await tail}while(tail!==persistTail);
   }catch(error){return blocked('本機資料尚未儲存，已取消更新，請再試一次。')}
   if(cancelled())return false;
   if(changed())return blocked('身分或使用中的分頁已變更，已取消這次更新。');
   if(working()||dirty()||dragging())return blocked('目前內容已變更，已保留資料，請完成操作後再更新。');
   ready=true;progress('資料已保存，正在更新介面…');return true;
  })();
  pageUpdateTask=task;
  const cleanup=()=>{
   signal?.removeEventListener('abort',abort);
   if(serial===pageUpdateSerial&&!ready){pageUpdateTask=null;pageUpdatePaused=false;scheduleAutoSync()}
  };
  task.then(cleanup,cleanup);
  return task;
 }
 async function login(id){
  if(busy||!ownsPage()||access()!=='locked')return;
  const pin=$('v7-pin')?.value||'',keep=health?.pinRequired===false?true:$('v7-remember')?.checked;
  if(health?.pinRequired!==false&&!/^\d{6}$/.test(pin)){notice('請輸入 6 位數 PIN');return}
  const person=[...document.querySelectorAll('.v7-person')].find(el=>el.dataset.person===id);
  const intro=$('v7-intro'),before=intro.textContent;
  if(person){
   person.setAttribute('aria-busy','true');
   intro.setAttribute('role','status');
   intro.textContent='正在載入行程…';
   $('v7-gate-error').textContent='';
  }
  setBusy(true);retrySourceBaseline=null;let next,bootstrapUsed=false;const run=++epoch;
  try{
   if(loginCandidate&&(loginCandidate.member.id!==id||loginCandidate.expires<=Date.now()))clearLoginCandidate();
   next=loginCandidate||await CAApi.request('login',{member:id,pin,token:CAApi.token(),bootstrap:true});
   if(run!==epoch||!ownsPage()){revokeUnusedLogin(next);return}
   const cached=next.bootstrap;delete next.bootstrap;
   bootstrapUsed=!!(cached?.full&&cached.meta&&cached.itinerary);
   const d=bootstrapUsed?cached:await CAApi.request('sync',{since:-1},next);
   if(run!==epoch||!ownsPage()){revokeUnusedLogin(next);return}
   if(!d.full||!d.meta||!d.itinerary)throw Error('同步資料格式錯誤');
   const held=await CAStore.get('private:recovery');
   if(held&&held.member!==id&&held.queue?.length)throw Error('此裝置另有待同步資料，請先使用原旅伴身分復原。');
   if(run!==epoch||!ownsPage()){revokeUnusedLogin(next);return}
   verifyPending=false;session=next;remember=!!keep;base=null;queue=held?.member===id?held.queue:[];seen=0;files.clear();lastSync=0;merge(d,bootstrapUsed?0:Date.now());
   // A recovery queue must not change the user's login preference.
   await persist(false,true);if(run!==epoch||!ownsPage())return;setAccess('member');v7Activate(meta,session.member);status();
   loginCandidate=null;
   if(queue.length)showToast(conflict?'復原的修改有衝突，請開啟設定確認雲端與本機內容':'已復原待同步變更，正在背景同步。');
  }catch(e){
   if(run!==epoch||!ownsPage()){revokeUnusedLogin(next);return}
   if(next&&session!==next){
    // Authentication already succeeded. A temporary initial-read failure should
    // retry that read with the same token, not mint another server session.
    if(['BUSY','TIMEOUT','TRANSPORT','OFFLINE','SERVER_ERROR'].includes(e.code)&&next.expires>Date.now())loginCandidate=next;
    else{if(loginCandidate===next)loginCandidate=null;revokeUnusedLogin(next)}
   }
   notice(e.message);
  }
  finally{
   if(run===epoch&&ownsPage()){
    if(person?.isConnected){person.removeAttribute('aria-busy');intro.textContent=before}
    if($('v7-pin'))$('v7-pin').value='';
    setBusy(false);
   }
  }
  if(run===epoch&&isMember()&&bootstrapUsed)void sync(false);
 }
 function closeDetail(){detailSerial++;if(detailUrl)URL.revokeObjectURL(detailUrl);detailUrl=null;$('v7-detail').classList.remove('open');$('v7-detail-body').replaceChildren();document.body.style.overflow=''}
 function closeSettings(){
  const wasInFront=settingsInFront();
  document.removeEventListener('focusin',containSettingsFocus);
  document.removeEventListener('keydown',cycleSettingsFocus);
  $('v7-settings').classList.remove('open');settingsView='home';settingsScroll=0;
  $('v7-settings-body').replaceChildren();$('v7-settings-title').textContent='設定與離線資料';$('v7-settings-back').hidden=true;
  if(!document.querySelector('.modal-backdrop.open'))document.body.style.overflow='';
  if(wasInFront&&isMember())(document.querySelector(settingsReturnSelector)||$('global-user-btn'))?.focus({preventScroll:true});
 }
 async function resetPrivate(revoke=true,recovery=false){clearLoginCandidate();if(localSave)await localSave;if(!ownsPage())return;pruneWardrobePreviews(true);const old=session,pending=queue.length?{member:old?.member.id,queue:queue.slice()}:null;++epoch;syncPromise=null;syncing=false;retrySourceBaseline=null;stopAutoSync();lastSyncAttempt=0;viewsPending=false;metadataPending=false;session=null;base=null;projected=null;meta=null;itinerary=null;queue=[];conflict='';seen=0;files.clear();previewFiles.clear();fileReads.clear();fileLinks.clear();fileCacheEpoch++;lastSync=0;lastError='';lastErrorCode='';busyRetries=0;retryAt=0;refreshPending=false;lastSyncNotice='';lastSyncNoticeAt=0;closeDetail();closeSettings();v7ClearViews();MEMBERS=[];MEMBER_AVATARS={};DAY_REGION_MAP={};tripStart='';currentUser='';setAccess('locked');await persistTail.catch(()=>{});if(!ownsPage())return;await privateWrite(()=>clearPrivateState(recovery&&pending?pending:null));if(old&&revoke&&CAApi.online)try{await CAApi.request('logout',{},old)}catch(_){} }
 async function leave(){if(!ownsPage()||busy)return;if(queue.length){notice('有待同步變更，請先同步或在待同步管理中明確撤銷。');return}if(session&&!CAApi.online){notice('請連線後登出，才能撤銷伺服器登入憑證。');return}if(session&&!confirm('切換身分會清除私人離線資料，雲端資料不受影響。'))return;setBusy(true);try{await resetPrivate();renderGate()}finally{setBusy(false)}}
 async function enterGuest(){if(!ownsPage()||busy||session||access()!=='locked')return;const held=await CAStore.get('private:recovery');if(queue.length||held?.queue?.length){notice('請先處理待同步資料，再切換訪客。');return}setBusy(true);try{await resetPrivate();let p;try{p=await CAApi.request('public');await CAStore.put('public:content',p)}catch(e){if(!['OFFLINE','TRANSPORT'].includes(e.code))throw e;p=await CAStore.get('public:content');if(!p)throw e}setAccess('guest');$('v7-public-content').innerHTML=(p.items||[]).map(it=>`<article class="v7-public-card"><span class="tag">${H(it.category)}</span><h3>${H(it.title)}</h3><p>${H(it.description)}</p></article>`).join('')||'<div class="state-box">尚無公開旅遊資料。</div>'}catch(e){renderGate();notice(e.message)}finally{setBusy(false)}}
 function backToGate(){$('v7-public-content').replaceChildren();renderGate();if(CAApi.online)refreshGate()}
 function syncState(){
  const failed=queue.some(op=>op.failure);
  const retry=lastError&&['BUSY','TRANSPORT','TIMEOUT','OFFLINE'].includes(lastErrorCode);
  if(conflict)return ['error','同步衝突'];
  if(failed)return ['error','同步失敗'];
  if(!CAApi.online)return ['offline','離線'];
  if(syncing)return ['busy',activeAttachment?'上傳中':'同步中'];
  if(lastError)return retry?['retry','待重試']:['error','同步失敗'];
  if(queue.length||refreshPending||!lastSync)return ['pending','待同步'];
  return ['ok',CAApi.demo?'本機示意':health?.testOnly?'測試已同步':'已同步'];
 }
 function status(){
  if(!isMember())return;
  const [mode,label]=syncState();
  const settingsLabel=$('v7-settings-sync-state');
  if(settingsLabel)settingsLabel.textContent=label;
  const syncButton=document.querySelector('.sync-btn');
  syncButton?.classList.toggle('syncing',syncing);
  syncButton?.setAttribute('aria-busy',String(syncing));
  syncButton?.setAttribute('title','立即同步 · '+label);
  syncButton?.setAttribute('aria-describedby','v7-status');
  const date=new Date(lastSync);
  const time=!lastSync?'':date.toDateString()===new Date().toDateString()
   ?date.toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
   :(date.getMonth()+1)+'/'+date.getDate();
  const count=queue.length;
  const detail=[label,lastError,!CAApi.online&&mode!=='offline'?'目前離線':'',count?count+' 筆待同步':'',lastSync?(CAApi.demo?'最後本機更新 ':'最後同步 ')+dateLabel(lastSync):'尚未完成同步','開啟設定與離線資料'].filter(Boolean).join(' · ');
  const el=$('v7-status');
  const line=count?(count>99?'99+':count)+' 筆待傳':time;
  let button=el.querySelector('button');
  if(!button){
   button=document.createElement('button');
   button.type='button';
   button.className='v7-status-button';
   button.addEventListener('click',()=>openSettings(button));
   el.replaceChildren(button);
  }
  if(button.getAttribute('aria-label')===detail&&button.dataset.status===mode&&button.dataset.line===line)return;
  button.dataset.status=mode;
  button.dataset.line=line;
  button.title=detail;
  button.setAttribute('aria-label',detail);
  button.innerHTML='<b>'+H(label)+'</b>'+(line?'<small>'+H(line)+'</small>':'')+
   (mode==='retry'?'<span class="sync-text">上次同步失敗，將自動重試</span>':'');
 }
 async function sync(manual=false,quiet=false,target=''){
  if(syncPromise){if(manual&&!quiet)syncNotice('正在同步，可繼續操作');return syncPromise}
  // Pause new reads, but let an already-started save/upload flush its accepted
  // queue before continuing to the attachment stage.
  if(pageUpdatePaused&&(!quiet||!queue.length))return;
  if(!isMember()||busy)return;
  const userRequested=manual&&!quiet;
  if(!CAApi.online){
   stopAutoSync();status();
   if(userRequested)notice(queue.length?'目前離線，請保留此裝置的資料，連線後會自動補傳':'目前離線，請連線後再同步');
   return;
  }
  if(retryAt>Date.now()&&!userRequested){
   scheduleAutoSync();return;
  }
  if(!manual){
   if(!canAutoSync()){stopAutoSync();return}
   if(interactionActive()&&!queue.length){scheduleAutoSync(RETRY_SYNC);return}
   if(!lastError&&!refreshPending&&(runnable()<0)&&Date.now()-Math.max(lastSync,lastSyncAttempt)<syncInterval()){scheduleAutoSync();return}
  }
  if(!CAApi.online){status();if(userRequested)syncNotice('目前離線，使用本機資料');return}
  const run=epoch;lastSyncAttempt=Date.now();syncing=true;status();stopAutoSync();
  const read=async body=>{
   const baseline=lastSync,request={...body};
   if(!userRequested&&retrySourceBaseline!==null)request.retryAfterSourceSyncedAt=retrySourceBaseline;
   try{
    const reply=await CAApi.request('sync',request,session);
    if(run===epoch&&ownsPage()&&reply.refreshPending!==true)retrySourceBaseline=null;
    return reply;
   }catch(error){
    // A fetch timeout does not stop Apps Script. A later automatic retry can
    // accept its verified completion, even after the ordinary cache window.
    if(run===epoch&&ownsPage()&&error.code==='TIMEOUT')retrySourceBaseline??=baseline;
    throw error;
   }
  };
  syncPromise=(async()=>{
   try{
    // Mutate already reads current Sheet values and validates revisions. Sending a
    // second full sync first only adds latency to every edit.
    if(!queue.length||conflict||verifyPending||runnable(target,userRequested)<0){
     // Refresh pre-7.6.7 ticket origins once without clearing offline edits.
     const legacy=M.active(base,'tickets').some(t=>!t.origin);
     const d=await read({since:legacy?-1:base.seq,refresh:userRequested});
     if(localSave)await localSave;
     if(run!==epoch||!ownsPage())return;
     merge(d);
     // A closed tab or lost reply may hide an already accepted operation.
     // Match its original ID against history before resending any queued edit.
     if(verifyPending)await persist();
     verifyPending=false;
    }
    const retried=new Set(),attempted=new Set();
    while(ownsPage()&&queue.length&&!busy){
     const index=runnable(target,userRequested,attempted);
     if(index<0)break;
     const op=queue[index];
     // Record a possible send before issuing the HTTP request. A lost reply
     // must be reconciled under the same operation ID, never edited/reissued.
     const previousUncertain=op.uncertain;
     if(op.photo){
      activeAttachment=op;
      if(currentTab===op.edits[0].kind)updateViews();else status();
      try{
       if(!op.photo.ready)await prepareQueuedPhoto(op);
      }catch(error){
       if(run!==epoch||!ownsPage())return;
       activeAttachment=null;
       op.failure='無法讀取'+attachmentName(op.edits[0].kind)+'，請取消後重新選擇檔案。';
       if(localSave)await localSave;
       if(run!==epoch||!ownsPage())return;
       skipReplacedPhoto(op);
       attempted.add(op.opId);await persist();continue;
      }
      if(run!==epoch||!isMember())return;
     }
     op.uncertain=true;
     try{await persist()}catch(err){op.uncertain=previousUncertain;throw err}
     if(run!==epoch||!ownsPage())return;
     try{
      const {original,failure,uncertain,photo,photoRetryAt,undoUntil,...payload}=op;
      const r=photo?await sendAttachment(op,run):await CAApi.request('mutate',{since:base.seq,op:payload},session);
      if(localSave)await localSave;
      if(run!==epoch||!ownsPage())return;
      validateDelta(r);
      const confirmed=op.edits.every(e=>r.records[e.kind]?.[e.id]?.rev>e.baseRev)&&
       (!photo||attached(r,op));
      if(!confirmed)throw apiError('INVALID_SYNC','尚未確認寫入結果，將先核對雲端再補傳，請勿重複新增');
      merge(r);
      if(queue.some(x=>x.opId===op.opId)){queue=queue.filter(x=>x.opId!==op.opId);project()}
      await persist();
     }catch(e){
      if(run!==epoch||!ownsPage())return;
      if(localSave)await localSave;
      if(run!==epoch||!ownsPage())return;
      if(op.photo&&e.code!=='UNAUTHORIZED'&&e.code!=='CONFLICT'&&e.name!=='QuotaExceededError'){
       // A slow or rejected photo must not stall writes to unrelated records.
       // Reuse the saved JPEG and both IDs even if only the reply was lost.
       const temporary=['BUSY','TIMEOUT','TRANSPORT','OFFLINE','INVALID_SYNC','SERVER_ERROR','SHEET_WRITE_FAILED'].includes(e.code);
       if(temporary){
        delete op.failure;
        op.photoRetryAt=Date.now()+ACTIVE_SYNC;
        if(e.code==='BUSY'&&!previousUncertain)delete op.uncertain;
       }else{
        delete op.uncertain;delete op.photoRetryAt;
        op.failure=String(e.message||'附件上傳失敗，請稍後重試').slice(0,240);
       }
       skipReplacedPhoto(op);
       attempted.add(op.opId);await persist();continue;
      }
      const rejected=['SHEET_CONFLICT','SHEET_WRITE_FAILED','VALIDATION','NOT_FOUND','FORMULA_CONFLICT'].includes(e.code);
      if(rejected||e.code==='CONFLICT'||(e.code==='BUSY'&&!previousUncertain))delete op.uncertain;
      else verifyPending=true;
      if(rejected){
       op.failure=String(e.message||e.code).slice(0,400);
       attempted.add(op.opId);await persist();continue;
      }
      if(e.code==='BUSY'){delete op.failure;await persist()}
      if(e.code==='CONFLICT'){
       // Keep the queued edit and fetch the version it conflicted with. Never
       // overwrite a collaborator's change automatically.
       const d=await read({since:base.seq});
       if(localSave)await localSave;
       if(run!==epoch||!ownsPage())return;
       merge(d);
       if(!queue.some(x=>x.opId===op.opId))continue;
       const current=queue.find(x=>x.opId===op.opId);
       if(!blocked.has(op.opId)&&current!==op&&!retried.has(op.opId)){retried.add(op.opId);continue}
       if(!blocked.has(op.opId))current.failure=e.message||'請確認雲端修改';
       attempted.add(op.opId);await persist();continue;
      }
      throw e;
     }finally{
      if(activeAttachment===op){
       activeAttachment=null;
       if(run===epoch&&isMember()){if(currentTab===op.edits[0].kind)updateViews();else status()}
      }
     }
    }
    lastError='';lastErrorCode='';
    if(refreshPending)deferRetry(true);else{busyRetries=0;retryAt=0;lastSyncAttempt=Date.now()}
    await pruneFiles();if(run!==epoch||!ownsPage())return;await persist();
    const failed=queue.find(op=>op.failure&&(!target||op.opId===target));
    if(target&&!queue.some(op=>op.opId===target))syncNotice(queue.length?'這筆已同步，還有 '+queue.length+' 筆待處理':'✓ 這筆已同步');
    else if(failed&&(userRequested||attempted.size))syncNotice(pendingTitle(failed)+' · '+failed.failure);
    else if(userRequested)syncNotice(conflict?'有變更衝突，請開啟待同步管理':refreshPending?'資料正在更新，稍後會自動重試。':queue.length?'變更已保留，正在背景同步':CAApi.demo?'✓ 本機示意資料已更新，未連接 Google Sheet':health?.testOnly?'✓ 測試資料已同步':'✓ 已同步 Google Sheet');
   }catch(e){
    if(run!==epoch||!ownsPage())return;
    if(e.code==='UNAUTHORIZED'){await resetPrivate(false,true);renderGate();notice('登入失效，請重新驗證；未同步修改已隔離保留。');return}
    lastErrorCode=e.name==='QuotaExceededError'?'QUOTA':e.code||'UNKNOWN';deferRetry(lastErrorCode==='BUSY');
    const message=lastErrorCode==='QUOTA'?'本機空間不足，請清理離線附件再同步，請勿重複新增。':lastErrorCode==='BUSY'?'同步正在排隊，稍後會自動重試；變更仍保留在本機。':lastErrorCode==='TIMEOUT'?'同步連線逾時，稍後會自動重試；變更仍保留在本機。':lastErrorCode==='TRANSPORT'?'目前無法連線至同步服務，稍後會自動重試；變更仍保留在本機。':e.message;
    const changed=lastError!==message;lastError=message;
    if(userRequested||changed&&!['BUSY','TRANSPORT','TIMEOUT','OFFLINE'].includes(lastErrorCode))syncNotice(lastError);
   }finally{
    if(run===epoch&&ownsPage()){activeAttachment=null;syncing=false;syncPromise=null;status();if(isMember())updateViews();scheduleAutoSync()}
   }
  })();
  return syncPromise;
 }
 // Hold only this deletion briefly. Other writes continue using the same
 // queue, including while a photo request is waiting for a response.
 async function undoLocalDelete(id){
  const index=queue.findIndex(item=>item.opId===id);
  if(!isMember()||busy||index<0||queue[index].uncertain||nextDependency(index)>=0){
   notice('這筆操作已更新，請到近期動態確認。');return;
  }
  const previous=queue;
  let release;localSave=new Promise(resolve=>release=resolve);
  setBusy(true);
  try{
   queue=previous.filter(item=>item.opId!==id);
   project();await persist(true);
   updateViews();notice('已復原刪除');
  }catch(e){
   queue=previous;project();notice('無法儲存復原操作，請稍後再試');
  }finally{localSave=null;release();setBusy(false)}
 }
 // A pending attachment reserves one revision. Keep the UX23 queue format so
 // a wardrobe photo saved by a previous installation can resume unchanged.
 const attachmentName=kind=>({wardrobe:'衣物照片',tickets:'憑證',expenses:'收據'})[kind];
 function attached(state,op){
  const e=op.edits[0],row=state.records[e.kind]?.[e.id];
  return !!row&&(row.fileId===op.photo.fileId||row.fileIds?.includes(op.photo.fileId));
 }
 async function saveAttachment(change,file){
  if(!file?.size){
   if(file)throw Error('檔案是空的，請重新選擇。');
   if(change.baseRev&&!Object.keys(change.patch).length&&!$('v7-editor-form').dataset.repair)return true;
   return submit([change]);
  }
  const {kind}=change;
  if(!isMember()||!attachmentName(kind))throw Error('無法上傳這類附件');
  if(file.size>8*1048576||!['image/jpeg','image/png','image/webp'].includes(file.type)&&!(kind==='tickets'&&file.type==='application/pdf'))
   throw Error('請選擇 8 MB 以下的 '+(kind==='tickets'?'PDF、':'')+'JPG、PNG 或 WebP 檔案。');
  if(totalBytes()+file.size>LIMIT)throw Error('本機空間不足，請清理離線附件或等待其他附件完成上傳。');
  const run=epoch;
  activeUploads++;
  try{
   // WebKit can reject Blob values in IndexedDB. Persist the original bytes
   // before closing the form, then encode and transmit outside the editor.
   const buffer=await file.arrayBuffer();
   if(run!==epoch||!isMember())throw Error('身分已切換，請重新選擇附件');
   if(buffer.byteLength!==file.size)throw Error('無法完整讀取附件，請重新選擇。');
   return await submit([change],{buffer,type:file.type,name:file.name});
  }finally{activeUploads--}
 }
 function attachmentFor(kind,id){
  if(!isMember()||kind==='wardrobe'&&M.get(projected,kind,id)?.owner!==actor())return null;
  const jobs=queue.filter(op=>op.photo&&op.edits[0].kind===kind&&op.edits[0].id===id&&op.photo.owner===actor());
  // Multiple receipts append, whereas replacing a ticket or a garment keeps
  // the most recent preview. A failed earlier file must remain actionable.
  return jobs.find(op=>op.failure||blocked.has(op.opId))||(kind==='expenses'?jobs[0]:jobs.at(-1));
 }
 function pendingAttachment(kind,id){
  const op=attachmentFor(kind,id);
  if(!op)return null;
  const state=op===activeAttachment?'uploading':op.failure||blocked.has(op.opId)?'failed':op.uncertain||op.photoRetryAt?'retry':'waiting';
  return {state,name:op.photo.name,opId:op.opId,message:op.failure||blocked.get(op.opId)||'',canCancel:!op.uncertain&&!blocked.has(op.opId)};
 }
 function wardrobePhoto(id){
  const op=attachmentFor('wardrobe',id);
  if(!op)return null;
  let url=wardrobePreviews.get(op.opId);
  if(!url&&op.photo.buffer instanceof ArrayBuffer){
   url=URL.createObjectURL(new Blob([op.photo.buffer],{type:op.photo.type}));
   wardrobePreviews.set(op.opId,url);
  }
  return {...pendingAttachment('wardrobe',id),url:url||''};
 }
 function pruneWardrobePreviews(all=false){
  for(const [key,url] of wardrobePreviews){
   if(!all&&queue.some(op=>op.opId===key))continue;
   URL.revokeObjectURL(url);wardrobePreviews.delete(key);
  }
  if(all)activeAttachment=null;
 }
 function retryWardrobePhoto(id){
  const op=attachmentFor('wardrobe',id);
  if(!op||op===activeAttachment)return;
  if(!CAApi.online){notice('恢復連線後再試，照片仍保留在本機');return}
  if(blocked.has(op.opId)||priorDependency(queue.indexOf(op))>=0){
   notice('請先在設定中確認這件衣物的待同步修改');return;
  }
  if(syncing||busy){notice('正在同步，完成後可再試');return}
  return pendingAction(op.opId,'retry');
 }
 function cancelWardrobePhoto(id){
  const op=attachmentFor('wardrobe',id);
  if(!op||op===activeAttachment)return;
  return pendingAction(op.opId,'discard');
 }
 async function submit(edits,photoFile=null){
  if(!isMember())throw Error('請先登入');
  if(busy)throw Error('上一筆操作仍在儲存，請稍後再試');
  const repair=$('v7-editor-form').dataset.repair;
  if(repair&&photoFile)throw Error('請先儲存待同步修改，再選擇照片');
  if(repair)return repairPending(repair,edits);
  if(conflict&&queue.some(op=>blocked.has(op.opId)&&related(op,{edits})))throw Error('請先處理這筆資料的同步衝突');
  if(!CAStore.durable&&!CAApi.demo)throw Error('此裝置無法保存待同步資料，請確認瀏覽器儲存權限後再試');
  if(!CAApi.online&&!remember&&!CAApi.demo)throw Error('未啟用持久本機儲存，離線時只能查看');
  for(const edit of edits){
   if(edit.kind!=='expenses'||edit.baseRev!==0||!edit.patch)continue;
   const same=row=>['date','title','currency','amount','payer'].every(k=>row[k]===edit.patch[k]);
   if(M.active(projected,'expenses').some(same)&&!confirm('同一天已有相同付款人、項目、幣別與金額的消費。仍要新增另一筆嗎？'))throw Error('已取消新增，原有消費已保留');
  }
  const op={opId:'op-'+uid(),edits,original:originalFields(edits,projected),localTime:Date.now()};
  const previous=queue,additions=[];
  const deletion=edits.length===1&&edits[0].remove&&!['votes','focus','transfers'].includes(edits[0].kind);
  // A pending file replacement can itself be removed by deleting its record.
  // Do not offer a partial undo which could leave that file behind.
  if(deletion&&!previous.some(x=>x.photo&&related(x,op)))op.undoUntil=Date.now()+5000;
  let next=projected;
  if(!photoFile||!edits[0].baseRev||Object.keys(edits[0].patch).length){
   next=M.apply(next,op,actor(),op.localTime);additions.push(op);
  }
  if(photoFile){
   const change=edits[0],kind=change.kind,row=M.get(next,kind,change.id);
   if(!attachmentName(kind)||!row||row.deleted)throw Error('紀錄已移除，無法上傳');
   if(kind==='wardrobe'&&row.owner!==actor())throw Error('只能上傳自己的衣物照片');
   if(kind==='expenses'&&row.fileIds.length+queue.filter(x=>x.photo&&x.edits[0].kind===kind&&x.edits[0].id===row.id).length>=8)
    throw Error('每筆消費最多可附 8 張收據。');
   if(!additions.length&&change.baseRev!==row.rev)throw Error('資料已更新，請重新確認後再上傳。');
   // Project the one revision the server will add to this record. Later
   // renames or deletes can now queue against exactly that revision.
   const uploadOp={opId:'upload-'+uid(),localTime:Date.now(),edits:[{kind,id:row.id,baseRev:row.rev,patch:{}}],
    photo:{...photoFile,owner:actor(),fileId:'file-'+uid()}};
   next=M.apply(next,uploadOp,actor(),uploadOp.localTime);additions.push(uploadOp);
  }
  let releaseLocal;localSave=new Promise(resolve=>releaseLocal=resolve);
  setBusy(true);queue=queue.concat(additions);projected=next;
  if(photoFile||edits.some(e=>attachmentName(e.kind)&&e.remove)){
   for(const earlier of previous)if(earlier.photo&&earlier!==activeAttachment)skipReplacedPhoto(earlier);
  }
  try{await persist(true)}
  catch(e){queue=previous;project();try{await persist(true)}catch(_){}throw Error(e.name==='QuotaExceededError'?'本機空間不足，請先清理離線附件再儲存。此次修改未送出':'本機儲存失敗，未接受此次修改')}
  finally{localSave=null;releaseLocal();setBusy(false)}
  updateViews();
  if(op.undoUntil)showToast('已刪除'+kindLabel(edits[0].kind),()=>undoLocalDelete(op.opId),Math.max(100,op.undoUntil-Date.now()-100));
  else if(photoFile)notice(CAApi.online?'已儲存，'+attachmentName(edits[0].kind)+'將在背景上傳':'已存到本機，連線後自動上傳');
  else if(!CAApi.online)notice('已保存本機 · 待同步');
  if(CAApi.online&&!op.undoUntil)void sync(true,true);
  else scheduleAutoSync();
  return true;
 }
 function edit(kind,id,patch,remove=false){return {kind,id,baseRev:M.get(projected,kind,id)?.rev||0,...(remove?{remove:true}:{patch})}}
 async function undo(seq){if(!isMember())return;const run=epoch;if(busy||syncing){notice('這筆操作仍在同步，請完成後再撤銷');return;}if(queue.length){notice('請先到待同步管理處理本機變更。');return}if(!CAApi.online){notice('已同步的操作需連線後撤銷');return}setBusy(true);try{const r=await CAApi.request('undo',{seq,opId:'undo-'+uid(),since:base.seq},session);if(run!==epoch||!ownsPage())return;merge(r);await persist();updateViews();notice('✓ 已撤銷操作')}catch(e){notice(e.message)}finally{setBusy(false)}}
 async function replaceQueue(next){
  const previous=queue,run=epoch;
  setBusy(true);
  try{
   queue=next;project();await persist();
   return run===epoch&&ownsPage();
  }catch(error){
   if(run===epoch&&ownsPage()){
    queue=previous;project();notice('無法保存變更，原本的待同步操作已保留。請確認本機空間後再試');
   }
   return false;
  }finally{if(run===epoch)setBusy(false)}
 }
 async function discardLast(){
  if(queue.length)await pendingAction(queue[queue.length-1].opId,'discard');
 }
 async function resolveConflict(keep){
  if(!isMember()||busy||syncing||!conflict)return;
  const index=conflictIndex,op=queue[index];
  if(!op)return;
  if(!keep)return pendingAction(op.opId,'discard');
  if(!CAApi.online||op.uncertain||priorDependency(index)>=0){notice('請先連線核對前面的關聯操作');return}
  if(!confirm('確認以本機修改覆寫「'+pendingTitle(op)+'」的相關欄位？'))return;
  const rebased={edits:op.edits.map(e=>({...e,baseRev:M.get(base,e.kind,e.id)?.rev||0})),opId:'op-'+uid(),localTime:Date.now()};
  if(op.photo)rebased.photo=op.photo;
  const list=queue.slice();list[index]=rebased;
  try{validReplacement(list);if(!await replaceQueue(list))return}catch(e){notice(e.message);return}
  updateViews();await sync(true,true,rebased.opId);renderSettings();
 }
 function referenced(id,state=projected){return ['tickets','wardrobe','expenses'].some(k=>M.active(state,k).some(x=>x.fileId===id||x.fileIds?.includes(id)))}
 function currentFile(id,file,state=projected){const record=state&&M.get(state,'files',id);return !!(isMember()&&record&&!record.deleted&&referenced(id,state)&&record.fileRevision===file?.revision)}
 async function pruneFiles(){
  if(!ownsPage())return;
  // Reversible local deletions must not remove a downloaded file before commit.
  const removed=[...files].filter(([id,file])=>!currentFile(id,file,base)).map(([id])=>id);
  if(removed.length)await privateWrite(async()=>{for(const id of removed)await CAStore.del('private:file:'+id)});
  if(!ownsPage())return;
  for(const id of removed)files.delete(id);
  for(const [id,file]of previewFiles)if(!currentFile(id,file))previewFiles.delete(id);
  for(const [id,file]of fileLinks)if(!currentFile(id,file))fileLinks.delete(id);
 }
 function totalBytes(){return bytes({base,queue,meta,itinerary})+queue.reduce((n,op)=>n+(op.photo?.buffer?.byteLength||0),0)+[...files.values()].reduce((s,f)=>s+f.blob.size,0)}
 function validBlob(info,blob){
  return blob instanceof Blob&&blob.size>0&&blob.size<=8*1048576&&
   ['application/pdf','image/jpeg','image/png','image/webp'].includes(blob.type)&&
   (!info.mime||info.mime===blob.type)&&(!(Number(info.size)>0)||Number(info.size)===blob.size);
 }
 async function digest(blob){
  const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }
 function fileSaved(id){
  const file=files.get(id);
  return !!file&&currentFile(id,file)&&validBlob(M.get(projected,'files',id),file.blob);
 }
 async function checkSpace(size){
  const total=totalBytes()+size;
  if(total>LIMIT)throw Error('超過 100 MB 容量目標，請清理附件');
  let free=Infinity;
  try{const estimate=await navigator.storage.estimate();free=estimate.quota-estimate.usage}catch(_){}
  if(free<size)throw Error('裝置剩餘空間不足，請清理離線附件再下載');
 }

 function ticketFile(id){return M.get(projected,'tickets',id)?.fileId||''}
 function hasTicket(id){return fileSaved(ticketFile(id))}
 function rememberPreview(id,file){
  previewFiles.delete(id);previewFiles.set(id,file);
  let total=[...previewFiles.values()].reduce((sum,item)=>sum+item.blob.size,0);
  while(total>PREVIEW_LIMIT&&previewFiles.size){const oldest=previewFiles.keys().next().value;total-=previewFiles.get(oldest).blob.size;previewFiles.delete(oldest)}
 }
 async function fetchFile(id,save=false){
  const info=projected&&M.get(projected,'files',id);
  if(!isMember()||!info||info.deleted||!referenced(id))throw Error('找不到檔案');
  if(fileSaved(id))return files.get(id);
  if(save&&(!remember||!CAStore.durable)&&!CAApi.demo)throw Error('需要啟用持久本機儲存');
  const run=epoch,revision=info.fileRevision,cacheRun=fileCacheEpoch;
  let file=previewFiles.get(id);
  if(!currentFile(id,file))file=null;
  if(!file){
   if(!CAApi.online)throw Error('尚未保存離線副本');
   let read=fileReads.get(id);
   if(!read||read.revision!==revision||read.epoch!==run){
    read={revision,epoch:run};
    read.promise=(async()=>{
     const reply=await CAApi.request('file',{id},session);
     if(run!==epoch||!isMember())throw Error('身分已切換');
     if(reply.revision!==revision||!currentFile(id,reply)||!['application/pdf','image/jpeg','image/png','image/webp'].includes(reply.mime))throw Error('檔案版本或格式已更新，請重新預覽');
     const bytes=Uint8Array.from(atob(reply.base64),char=>char.charCodeAt(0));
     if(bytes.length>8*1048576)throw Error('單檔上限 8 MB');
     const loaded={blob:new Blob([bytes],{type:reply.mime}),revision:reply.revision,name:reply.name};
     if(!validBlob(info,loaded.blob))throw Error('附件大小或格式與雲端紀錄不符，請同步後重新下載');
     if(cacheRun===fileCacheEpoch)rememberPreview(id,loaded);
     return loaded;
    })().finally(()=>{if(fileReads.get(id)===read)fileReads.delete(id)});
    fileReads.set(id,read);
   }
   file=await read.promise;
  }else rememberPreview(id,file);
  if(run!==epoch||!currentFile(id,file))throw Error('身分或檔案版本已更新');
  if(save&&!fileSaved(id)){
   await checkSpace(file.blob.size);
   file={...file,checksum:await digest(file.blob)};
   if(run!==epoch||!currentFile(id,file))throw Error('身分或檔案版本已更新');
   // WebKit may reject Blob/File writes to IndexedDB even when space is available.
   const {blob,...rest}=file,bytes=await blob.arrayBuffer();
   const write=persistTail.catch(()=>{}).then(async()=>{
    if(run!==epoch||!holdsLease()||cacheRun!==fileCacheEpoch||!currentFile(id,file))throw Error('身分或檔案版本已更新');
    await CAStore.put('private:file:'+id,{...rest,bytes,mime:blob.type});
   });
   persistTail=write;await write;
   if(run!==epoch||!ownsPage())throw Error('身分已切換');
   files.set(id,file);
  }
  return file;
 }
 async function toggleFile(id){if(!isMember())return;if(savingOffline){notice('正在保存其他離線附件');return}const run=epoch;savingOffline=true;try{if(fileSaved(id)){if(!confirm('移除此裝置的離線副本？'))return;await privateWrite(()=>CAStore.del('private:file:'+id));if(!ownsPage())return;files.delete(id);notice('✓ 已移除離線副本')}else{await fetchFile(id,true);notice(CAStore.durable?'✓ 已保存，可離線查看':'示範暫存，本次開啟可離線查看')}updateViews()}catch(e){if(run===epoch)notice(e.message)}finally{savingOffline=false}}
 const toggleTicket=id=>toggleFile(ticketFile(id));
 async function downloadAll(){if(!isMember())return;if(savingOffline){notice('正在保存離線附件');return}const ids=[...new Set(M.active(projected,'tickets').map(t=>t.fileId).filter(id=>id&&!fileSaved(id)))];if(!ids.length){notice('所有可用憑證已保存');return}if(!confirm(`下載 ${ids.length} 份不同檔案，約 ${formatBytes(ids.reduce((s,id)=>s+(M.get(projected,'files',id)?.size||0),0))}，建議使用 Wi-Fi。`))return;savingOffline=true;let n=0,lastFailure='';
 const run=epoch;
 try{
  for(const id of ids){
   if(run!==epoch||!isMember())return;
   try{await fetchFile(id,true);n++}catch(e){lastFailure=e.message;if(!CAApi.online||!remember||!CAStore.durable)break}
  }
  if(run!==epoch||!isMember())return;
  updateViews();
  notice(n===ids.length?'已保存全部憑證':`已保存 ${n}/${ids.length}，再次下載只會補齊缺少的檔案。${lastFailure}`);
 }finally{savingOffline=false}}
 async function previewFile(id,title='附件',options={}){
  if(!isMember()){notice('請先登入');return}
  closeDetail();closeEditor();const serial=detailSerial,run=epoch;
  const cached=currentFile(id,previewFiles.get(id));
  $('v7-detail-title').textContent=title;
  $('v7-detail-body').innerHTML='<div class="state-box" role="status"><div class="spinner"></div>正在載入附件，可隨時關閉。</div>';
  $('v7-detail').classList.add('open');document.body.style.overflow='hidden';
  const stillOpen=()=>run===epoch&&serial===detailSerial&&isMember()&&$('v7-detail').classList.contains('open');
  try{
   const file=await fetchFile(id);
   if(!stillOpen())return;
   detailUrl=URL.createObjectURL(file.blob);
   $('v7-detail-body').innerHTML=`<div class="v7-note">${fileSaved(id)?'已從離線副本讀取':cached?'已從本次預覽快取讀取':'線上預覽 · 尚未離線保存'}</div>${file.blob.type==='application/pdf'?`<iframe class="v7-preview-frame" src="${H(detailUrl)}" title="PDF 預覽"></iframe>`:`<img src="${H(detailUrl)}" alt="${H(title)}" style="width:100%;height:auto;object-fit:contain;border-radius:12px">`}${options.imageOnly?'':`<a href="${H(detailUrl)}" download="${H(file.name)}" class="ticket-btn primary">${fileDownloadIcon}另存原檔</a><a href="${H(detailUrl)}" target="_blank" rel="noopener" class="ticket-btn">在新視窗開啟</a>`}`;
  }catch(error){
   if(stillOpen())$('v7-detail-body').innerHTML=`<p class="v7-error" role="alert">${H(error.message)}</p><button type="button" class="ticket-btn" onclick="V7.previewFile('${A(id)}','${A(title)}',{imageOnly:${options.imageOnly===true}})">重新載入</button>`;
  }
 }
 function previewTicket(id){const r=M.get(projected,'tickets',id);if(r?.fileId)previewFile(r.fileId,r.title);else notice('尚未附檔')}
 async function prepareWardrobe(file){
  const url=URL.createObjectURL(file);
  try{
   const im=new Image();
   im.src=url;await im.decode();
   const draw=max=>{
    const scale=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(im.width*scale));
    c.height=Math.max(1,Math.round(im.height*scale));
    const ctx=c.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    ctx.drawImage(im,0,0,c.width,c.height);
    return c;
   };
   let thumbnail=draw(256).toDataURL('image/jpeg',.72);
   if(thumbnail.length>42000)thumbnail=draw(192).toDataURL('image/jpeg',.58);
   if(thumbnail.length>42000)thumbnail='';
   const raw=await new Promise((resolve,reject)=>draw(1600).toBlob(
    b=>b?resolve(b):reject(Error('無法處理衣物照片')),'image/jpeg',.83));
   return {file:new File([raw],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}),thumbnail};
  }finally{URL.revokeObjectURL(url)}
 }
 function originalFileUrl(id){
  const file=projected&&M.get(projected,'files',id);
  if(!isMember()||!file||file.deleted||!referenced(id))return '';
  const held=fileLinks.get(id);if(currentFile(id,held))return held.url;
  if(CAApi.demo||health?.source!=='google-sheets'||health?.testOnly!==false)return '';
  // Live SheetBridge writes this exact revision format from Drive metadata.
  // Older/unknown formats fall back to the authenticated fileLink endpoint.
  const match=/^([A-Za-z0-9_-]{20,150})-([0-9]{13})$/.exec(file.fileRevision||'');
  if(!match||id.startsWith('drive-file-')&&id.slice(11)!==match[1])return '';
  return 'https://drive.google.com/file/d/'+match[1]+'/view';
 }
 function ticketOriginalUrl(id){const ticket=projected&&M.get(projected,'tickets',id);return ticket&&!ticket.deleted?originalFileUrl(ticket.fileId):''}
 async function openTicketOriginal(id){
  const ticket=M.get(projected,'tickets',id);
  if(!isMember()||!ticket?.fileId){notice('尚未附檔');return}
  if(CAApi.demo){await previewFile(ticket.fileId,ticket.title+' · 本機原檔');return}
  const direct=ticketOriginalUrl(id);
  if(direct){window.open(direct,'_blank','noopener,noreferrer');return}
  closeDetail();closeEditor();const run=epoch,serial=detailSerial,revision=M.get(projected,'files',ticket.fileId)?.fileRevision;
  $('v7-detail-title').textContent='開啟原檔';
  $('v7-detail-body').innerHTML='<div class="state-box" role="status"><div class="spinner"></div>正在取得 Google Drive 原檔連結…</div>';
  $('v7-detail').classList.add('open');document.body.style.overflow='hidden';
  try{
   const reply=await CAApi.request('fileLink',{id:ticket.fileId},session);
   if(run!==epoch||!currentFile(ticket.fileId,{revision}))throw Error('身分或檔案版本已更新');
   if(!/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+\/view$/.test(reply?.url||''))throw Error('原檔連結格式不正確');
   fileLinks.set(ticket.fileId,{revision,url:reply.url});
   if(serial===detailSerial&&$('v7-detail').classList.contains('open')){
    $('v7-detail-body').innerHTML=`<a class="ticket-btn primary" href="${H(reply.url)}" target="_blank" rel="noopener noreferrer">在 Google Drive 開啟原檔</a>`;
   }
  }catch(error){if(run===epoch&&serial===detailSerial&&$('v7-detail').classList.contains('open'))$('v7-detail-body').innerHTML=`<p class="v7-error" role="alert">${H(error.message)}</p>`}
 }
 // Preserve ticket originals. Reduce large JPEG receipts only when encoding
 // actually saves space, retaining enough resolution for small printed text.
 async function receiptImage(file){
  if(file.type!=='image/jpeg'||file.size<1024*1024)return file;
  const url=URL.createObjectURL(file);
  try{
   const img=new Image();img.src=url;await img.decode();
   const scale=Math.min(1,2560/Math.max(img.width,img.height));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(img.width*scale));
   canvas.height=Math.max(1,Math.round(img.height*scale));
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
   if(blob?.size&&blob.size<file.size)return new File([blob],file.name,{type:blob.type});
  }catch(_){}finally{URL.revokeObjectURL(url)}
  return file;
 }
 async function prepareQueuedPhoto(op){
  const photo=op.photo;
  if(!(photo.buffer instanceof ArrayBuffer)||!photo.buffer.byteLength)throw Error('找不到待上傳照片');
  const source=new File([photo.buffer],photo.name,{type:photo.type}),kind=op.edits[0].kind;
  const {file,thumbnail}=kind==='wardrobe'?await prepareWardrobe(source):
   {file:kind==='expenses'?await receiptImage(source):source,thumbnail:''};
  // Persist these exact encoded bytes before the first HTTP request. A retry
  // after reload must not encode the same photo differently on another browser.
  op.photo={...photo,buffer:file===source?photo.buffer:await file.arrayBuffer(),type:file.type,name:file.name,thumbnail,ready:true};
 }
 async function sendAttachment(op,run){
  const {photo,opId}=op,edit=op.edits[0];
  const base64=await new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(String(reader.result).split(',')[1]);
   reader.onerror=reader.onabort=()=>reject(apiError('VALIDATION','附件無法讀取，請重新選擇'));
   reader.readAsDataURL(new Blob([photo.buffer],{type:photo.type}));
  });
  if(run!==epoch||!isMember()||actor()!==photo.owner)throw apiError('UNAUTHORIZED','請重新登入');
  const row=M.get(base,edit.kind,edit.id);
  if(!row||row.deleted||edit.kind==='wardrobe'&&row.owner!==actor()||row.rev!==edit.baseRev)throw apiError('CONFLICT','紀錄已變更，請確認最新資料');
  return CAApi.request('upload',{kind:edit.kind,entityId:edit.id,baseRev:edit.baseRev,since:base.seq,
   opId,fileId:photo.fileId,name:photo.name,mime:photo.type,thumbnail:photo.thumbnail,base64},session);
 }
 async function upload(kind,id,file){
  if(!file)return;
  return saveAttachment(edit(kind,id,{}),file);
 }
 async function clearFiles(){if(!isMember()||busy)return;if(savingOffline){notice('請等離線附件保存完成');return}if(!confirm('清除所有本機附件？不會刪除雲端檔案或待同步修改。'))return;await privateWrite(async()=>{for(const key of await CAStore.keys())if(String(key).startsWith('private:file:'))await CAStore.del(key)});if(!ownsPage())return;files.clear();previewFiles.clear();fileReads.clear();fileCacheEpoch++;updateViews();notice('✓ 已清除附件')}
 async function markRead(){if(!isMember())return;seen=base.seq;await persist();status();renderSettings()}
 function renderSettings(){
  if(!isMember())return;
  const key=document.activeElement?.dataset.settingsKey;
  if(settingsView==='activity')renderActivity();else renderSettingsHome();
  if(settingsInFront()&&(key||!$('v7-settings').contains(document.activeElement)))focusSettings(key);
 }
 function renderSettingsHome(){$('v7-settings-title').textContent='設定與離線資料';$('v7-settings-back').hidden=true;const pending=queue.length,unread=base.history.filter(e=>e.seq>seen&&e.actor!==actor()).length; const settingsBody=$('v7-settings-body'),previousScroll=settingsBody.scrollTop;const used=totalBytes(),keepStorage=settingsBody.querySelector('.local-storage-panel')?.open??used>=LIMIT*.8;
  settingsBody.innerHTML=`<div class="v7-set-group"><div class="v7-set-row"><span><b>${H(session.member.label)}</b><small>${health?.pinRequired===false?'角色登入':'個人 PIN 已驗證'}${remember?' · 記住裝置':''}</small></span>${memberAvatar('settings')}</div><div class="v7-set-row"><span><b id="v7-settings-sync-state">${H(syncState()[1])}</b><small>${CAApi.demo?'本機示意資料 · 最後更新':health?.testOnly?'隔離測試資料 · 最後同步':'Google Sheet · 最後同步'} ${H(dateLabel(lastSync))}</small></span><button class="mini-btn" data-settings-key="sync" onclick="V7.sync(true)" data-v7-busy>同步</button></div>${refreshPending&&!lastError?'<div class="v7-set-row"><p class="v7-note" role="status">正在更新雲端資料，目前顯示上次已確認的內容。</p></div>':''}${lastError?`<div class="v7-set-row"><p class="${lastErrorCode==='BUSY'?'v7-note':'v7-error'}" role="status">${H(lastError)}</p></div>`:''}${CAApi.settingsControl?`<button class="v7-action" data-settings-key="network" onclick="CAApi.settingsControl.activate()">${H(CAApi.settingsControl.label)} <span>›</span></button>`:''}</div>
  <div class="v7-set-group"><div class="v7-set-row"><span><b>節省流量模式</b><small id="v7-low-data-description">${intervalLabel()}。可隨時手動同步。</small></span><button type="button" class="v7-toggle" role="switch" aria-label="節省流量模式" aria-checked="${lowData}" aria-describedby="v7-low-data-description" data-settings-key="low-data" onclick="V7.toggleLowData()"><span class="v7-toggle-track" aria-hidden="true"><span class="v7-toggle-thumb"></span></span></button></div></div>
  <div class="v7-set-group"><div class="v7-set-row"><span>離線附件<small>${files.size} 份檔案</small></span><b>${formatBytes([...files.values()].reduce((s,f)=>s+f.blob.size,0))}</b></div><button class="v7-action" data-settings-key="download" onclick="V7.downloadAll()">全部憑證離線保存 ${fileDownloadIcon}</button></div>${pending||conflict?`<div class="v7-set-group"><div class="v7-set-row"><span><b>待同步管理</b><small>${pending} 筆 · ${conflict?H(conflict):'變更保留在本機'}</small></span></div>${conflict?conflictDetails():''}${queue.map(pendingRow).join('')}${conflict?'<div class="v7-set-row"><button class="sheet-btn-sec" data-settings-key="cloud" onclick="V7.resolveConflict(false)">採用雲端版本</button><button class="submit-btn" data-settings-key="local" onclick="V7.resolveConflict(true)">確認保留本機修改</button></div>':''}</div>`:''}<div class="v7-set-group"><button type="button" class="v7-action v7-activity-entry" data-settings-key="activity" onclick="V7.openActivity()"><span><b>近期動態</b><small>${unread?unread+' 則未讀':'查看操作紀錄'}</small></span><span class="v7-activity-trailing">${unread?`<span class="v7-activity-count">${unread>99?'99+':unread}</span>`:''}<span aria-hidden="true">›</span></span></button></div><details class="v7-set-group local-storage-panel" ${keepStorage?'open':''}>
 <summary data-settings-key="storage"><b>儲存空間</b><span>${formatBytes(used)} / 100 MB</span></summary>
 <div class="v7-storage-hero"><small>本機管理容量（不含系統快取）</small>${used>=LIMIT*.8?'<p class="v7-error">已使用至少 80% 的本機容量目標，建議清理不常用的離線附件。</p>':''}<div class="v7-storage-bar"><span style="width:${Math.min(100,used/LIMIT*100)}%"></span></div><small>100 MB 目標 · ${CAStore.durable&&remember?'持久儲存':'本次頁面暫存，不保證重開保留'}</small></div><button class="v7-action danger" data-settings-key="clear-files" onclick="V7.clearFiles()">清除離線附件 <span>›</span></button></details><div class="v7-set-group"><button class="v7-action danger" data-settings-key="logout" onclick="V7.logout()">登出／切換旅伴 <span>›</span></button></div><div class="v7-note">${CAApi.demo?'本機示意資料，不會讀寫 Google Sheet。':health?.testOnly?'隔離測試資料，不會讀寫正式旅行表。':''}重要憑證另存至 iPhone「檔案」。系統可能清理儲存資料，登出前請先完成同步。${window.CAUpdates?.release?`<br>介面版本 ${H(window.CAUpdates.release)}`:''}</div>`;settingsBody.scrollTop=previousScroll}
 let activityLimit=20;
 function moreActivity(){
  activityLimit+=20;renderActivity();
  $('v7-settings-body').querySelector('[data-settings-key="more"]')?.focus({preventScroll:true});
 }
 function renderActivity(){if(!isMember())return;const unread=base.history.filter(e=>e.seq>seen&&e.actor!==actor()).length;const body=$('v7-settings-body'),top=body.scrollTop;$('v7-settings-title').textContent='近期動態';$('v7-settings-back').hidden=false;body.innerHTML=`<div class="v7-set-group"><div class="v7-set-row"><b>近期動態 · ${unread} 則未讀</b><button class="mini-btn" data-settings-key="mark-read" onclick="V7.markRead()">全部已讀</button></div>${[...base.history].reverse().slice(0,activityLimit).map(e=>`<div class="v7-set-row"><span>${e.seq>seen&&e.actor!==actor()?'● ':''}<b>${H(label(e.actor))} ${H(e.undoOf?'撤銷':e.action)} ${H(kindLabel(e.kind))}</b><small>${H(e.title)} · ${H(dateLabel(e.time))}</small></span>${e.actor===actor()&&!e.undoOf&&!base.history.some(x=>x.undoOf===String(e.seq))?`<button class="mini-btn" data-settings-key="undo-${e.seq}" onclick="V7.undo(${e.seq})">撤銷</button>`:''}</div>`).join('')||'<div class="v7-set-row">尚無操作紀錄</div>'}${base.history.length>activityLimit?'<button class="sheet-btn-sec" data-settings-key="more" onclick="V7.moreActivity()">載入更多</button>':''}</div>`;body.scrollTop=top}
 function openActivity(){activityLimit=20;if(!isMember())return;settingsScroll=$('v7-settings-body').scrollTop;settingsView='activity';renderSettings();$('v7-settings-body').scrollTop=0;focusSettings()}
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
 async function toggleLowData(){
  if(!isMember())return;
  const next=!lowData;
  if(!confirm(next?'開啟節省流量模式？每 5 分鐘更新一次，仍可點上方的同步按鈕立即更新。':'關閉節省流量模式？將恢復每 30 秒更新一次。'))return;
  const previous=lowData;lowData=next;
  try{await persist();renderSettings();scheduleAutoSync();notice(lowData?'已開啟省流模式 · 每 5 分鐘更新':'每 30 秒更新')}
  catch(error){lowData=previous;renderSettings();notice('無法儲存設定，請再試一次')}
 }
 function connectionChanged(){
  if(isMember()&&currentTab==='tickets')refreshModelViews(true);
  if ($('v7-settings').classList.contains('open')) renderSettings();
  if(CAApi.online){
   if(['TRANSPORT','TIMEOUT','OFFLINE'].includes(lastErrorCode))retryAt=0;
   checkSession();
  }else {stopAutoSync();status()}
 }
 async function init(){
  if(window.CAOwner&&!await CAOwner.acquire())return;
  clearLoginCandidate();gateRefresh=null;
  // A resumed page must not expose its previous account while IndexedDB loads.
  session=null;base=null;projected=null;meta=null;itinerary=null;queue=[];conflict='';conflictIndex=-1;files.clear();
  await CAStore.ready();health=await CAStore.get('public:health');const p=await CAStore.get('private:state');if(!ownsPage())return;
  retryAt=0;retrySourceBaseline=null;lastError='';lastErrorCode='';busyRetries=0;
  if(!CAApi.demo&&p?.session?.expires>Date.now()&&p.base&&p.meta){
   ({session,base,meta,itinerary,queue,seen,lastSync}=p);lowData=p.lowData===true;refreshPending=p.refreshPending===true;queue=queue||[];verifyPending=queue.length>0;remember=true;base.history=base.history.filter(memberActivity);project();
   let damaged=0;
   const run=epoch;
   for(const k of await CAStore.keys())if(String(k).startsWith('private:file:')){
    const f=await CAStore.get(k),id=String(k).slice(13),info=M.get(projected,'files',id);
    if(run!==epoch||!ownsPage())return;
    if(!info||info.deleted||!f||info.fileRevision!==f.revision)continue;
    // Accept both pre-UX24 blob snapshots and byte-backed files.
    if(!f.blob&&f.bytes instanceof ArrayBuffer){
     f.blob=new Blob([f.bytes],{type:f.mime});delete f.bytes;
    }
    let valid=validBlob(info,f.blob);
    if(valid&&f.checksum){try{valid=f.checksum===await digest(f.blob)}catch(_){valid=false}}
    if(run!==epoch||!ownsPage())return;
    if(valid)files.set(id,f);else damaged++;
   }
   if(!ownsPage())return;
   setAccess('member');v7Activate(meta,session.member);status();if(damaged)notice(damaged+' 份離線附件檢查失敗，請連線重新下載');if(CAApi.online)sync(false);
  }else{
   const recovery=p?.queue?.length?{member:p.session.member.id,queue:p.queue}:await CAStore.get('private:recovery');if(!ownsPage())return;
   await privateWrite(()=>clearPrivateState(recovery&&!CAApi.demo?recovery:null));if(!ownsPage())return;
   seen=0;lastSync=0;refreshPending=false;lowData=false;v7ClearViews();MEMBERS=[];MEMBER_AVATARS={};DAY_REGION_MAP={};tripStart='';currentUser='';
   renderGate();if(CAApi.online)await refreshGate();
  }
 }

 function checkSession(){if(!ownsPage()||busy)return;if(session&&session.expires<=Date.now()){resetPrivate(false,true).then(renderGate);return}status();if(canAutoSync()){if(viewsPending&&!interactionActive())updateViews();sync(false)}scheduleAutoSync()}
 window.CAOwner?.setLifecycle({beforeRelease:async()=>{clearLoginCandidate();gateRefresh=null;stopAutoSync();if(localSave)await localSave;await persistTail.catch(()=>{});pruneWardrobePreviews(true);++epoch;syncPromise=null;syncing=false;retrySourceBaseline=null;busy=false;lastSyncAttempt=0;viewsPending=false;metadataPending=false;closeDetail();closeSettings();previewFiles.clear();fileReads.clear();fileLinks.clear();fileCacheEpoch++},onResume:init});
 window.addEventListener('online',connectionChanged);window.addEventListener('offline',connectionChanged);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAutoSync();else checkSession()});window.addEventListener('pageshow',checkSession);window.addEventListener('pagehide',stopAutoSync);
 return {readOnly:false,preparePageUpdate,cancelPageUpdate,refreshViews:updateViews,isMember,memberId,memberAvatar,label,data,meta:()=>meta,itinerary:()=>itinerary,uid,edit,submit,saveAttachment,saveWardrobe:saveAttachment,pendingAttachment,wardrobePhoto,retryWardrobePhoto,cancelWardrobePhoto,init,renderGate,refreshGate,selectMember,login,enterGuest,backToGate,logout:leave,openSettings,closeSettings,openActivity,moreActivity,backSettings,settingsBackOrClose,closeDetail,sync,hasTicket,toggleTicket,previewTicket,ticketOriginalUrl,openTicketOriginal,downloadAll,fileSaved,toggleFile,previewFile,upload,clearFiles,discardLast,pendingAction,resolveConflict,undo,markRead,toggleLowData,readOnlyNotice:()=>notice('請先登入'),get busy(){return busy},get syncing(){return syncing}};
})();
window.addEventListener('DOMContentLoaded',()=>V7.init().catch(e=>{document.getElementById('v7-gate-error').textContent=e.message||'初始化失敗'}));
