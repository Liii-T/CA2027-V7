/* V7 feature layer. All writes go through validated versioned operations. */
const $v=id=>document.getElementById(id), M=CA_MODEL;
const active=k=>V7.isMember()?M.active(V7.data(),k):[];
const rec=(k,id)=>V7.isMember()?M.get(V7.data(),k,id):null;
const money=n=>Number(n||0).toLocaleString('zh-TW',{maximumFractionDigits:2});
const kindLabel=k=>({plans:'行程',exp:'體驗',food:'食物',hotel:'住宿',todo:'待辦',wardrobe:'衣物',expenses:'消費',tickets:'憑證',packing:'行李',votes:'投票',focus:'目前行程',transfers:'轉帳',files:'附件'}[k]||'資料');
const mLabel=id=>V7.label(id);
const newId=k=>k+'-'+V7.uid();
const editRec=(k,r,patch,id)=>({kind:k,id:r?.id||id||newId(k),baseRev:r?.rev||0,patch:r?Object.fromEntries(Object.entries(patch).filter(([key,value])=>JSON.stringify(r[key])!==JSON.stringify(value))):patch});
const removeRec=(k,r)=>({kind:k,id:r.id,baseRev:r.rev,remove:true});
const time24Field=(name,label,value='',opts={})=>`<div class="v7-field"><label class="field-label" for="vf-${name}">${esc(label)} · 24小時制</label><input id="vf-${name}" name="${name}" class="field-input time-24-input" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" placeholder="HH:mm" title="請輸入 24 小時制時間，例如 07:00 或 21:30" value="${esc(value??'')}" ${opts.required?'required':''} oninput="formatTime24(this)"></div>`;
function formatTime24(el){const digits=el.value.replace(/[^0-9]/g,'').slice(0,4);const next=digits.length>2?digits.slice(0,2)+':'+digits.slice(2):digits;if(el.value!==next)el.value=next}
const textField=(name,label,value='',opts={})=>opts.type==='time'?time24Field(name,label,value,opts):`<div class="v7-field"><label class="field-label" for="vf-${name}">${esc(label)}</label>${opts.area?`<textarea id="vf-${name}" name="${name}" class="field-textarea" ${opts.required?'required':''} maxlength="2000">${esc(value||'')}</textarea>`:`<input id="vf-${name}" name="${name}" class="field-input" type="${opts.type||'text'}" value="${esc(value??'')}" ${opts.required?'required':''} ${opts.type==='number'?`min="${opts.min??0}" step="${opts.step||'0.01'}"`:''} ${opts.type==='text'||!opts.type?'maxlength="180"':''} ${opts.placeholder?`placeholder="${esc(opts.placeholder)}"`:''}>`}</div>`;
const selectField=(name,label,value,opts)=>`<div class="v7-field"><label class="field-label" for="vf-${name}">${esc(label)}</label><select id="vf-${name}" name="${name}" class="field-select">${opts.map(x=>{const [v,t]=Array.isArray(x)?x:[x,x];return `<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(t)}</option>`}).join('')}</select></div>`;
const checkField=(name,label,checked)=>`<label class="v7-check"><input type="checkbox" name="${name}" ${checked?'checked':''}>${esc(label)}</label>`;
const multiField=(name,label,opts,selected=[])=>`<fieldset class="v7-fieldset"><legend>${esc(label)}</legend>${opts.length?opts.map(([v,t])=>`<label class="v7-check"><input type="checkbox" name="${name}" value="${esc(v)}" ${selected.includes(v)?'checked':''}>${esc(t)}</label>`).join(''):'<small>目前沒有可選項目</small>'}</fieldset>`;
const row2=(a,b)=>`<div class="form-row-2">${a}${b}</div>`;
const memberOpts=(blank=false)=>[...(blank?[['','未指定']]:[]),...M.members.map(id=>[id,mLabel(id)])];
const dayOpts=()=>Object.keys(DAY_REGION_MAP).map(d=>[d,d+' · '+fixedItineraryDate(d)+' '+DAY_REGION_MAP[d].display]);
const ticketOpts=()=>active('tickets').map(t=>[t.id,t.title]);
const getv=(f,k)=>String(f.get(k)||'').trim();
const getn=(f,k)=>Number(f.get(k)||0);
let editorSerial=0,editorAction=null,editorBaseline=null;
function editorFieldSnapshot(form){
 return JSON.stringify([...form.querySelectorAll('input,textarea,select')].filter(field=>!['button','submit','reset','image'].includes(field.type)).map(field=>({
  name:field.name,id:field.id,type:field.type,value:field.value,
  ...(['checkbox','radio'].includes(field.type)?{checked:field.checked}:{}),
  ...(field.tagName==='SELECT'?{selected:[...field.selectedOptions].map(option=>option.value)}:{}),
  ...(field.type==='file'?{files:[...field.files].map(file=>({name:file.name,type:file.type,size:file.size,lastModified:file.lastModified}))}:{})
 })));
}
function editorHasUnsavedChanges(){
 const form=$v('v7-editor-form');
 return !!(editorBaseline!==null&&$v('v7-editor')?.classList.contains('open')&&form&&editorFieldSnapshot(form)!==editorBaseline);
}
function requestCloseEditor(){
 if($v('v7-editor-save').getAttribute('aria-busy')==='true'){showToast('正在儲存，請稍候');return}
 if(editorHasUnsavedChanges()&&!confirm('尚有未儲存的內容，確定放棄修改？'))return;
 closeEditor();
 V7.refreshViews();
}
let editorOpener;
document.addEventListener('keydown',event=>{
 const modal=$v('v7-editor');
 if(!modal.classList.contains('open')||document.querySelector('#trip-photo-viewer.open,#v7-detail.open'))return;
 if(event.key==='Escape'){event.preventDefault();requestCloseEditor();return}
 if(event.key!=='Tab')return;
 const fields=[...modal.querySelectorAll('button,input,textarea,select,summary,a[href],[tabindex]')]
  .filter(el=>el.tabIndex>=0&&!el.disabled&&el.getClientRects().length);
 if(!fields.length)return;
 const first=fields[0],last=fields[fields.length-1];
 if(!modal.contains(document.activeElement)||document.activeElement===(event.shiftKey?first:last)){
  event.preventDefault();(event.shiftKey?last:first).focus();
 }
});
function closeEditor(){
 delete $v('v7-editor-form').dataset.repair;
 const back=editorOpener;editorOpener=null;
 if(back)queueMicrotask(()=>{
  if($v('v7-editor').classList.contains('open')||!V7.isMember())return;
  const target=back.el.isConnected?back.el:[...document.querySelectorAll('#app [data-card-menu]')].find(el=>el.dataset.recordId===back.id);
  target?.focus({preventScroll:true});
 });
 editorSerial++;editorAction=null;editorBaseline=null;const el=$v('v7-editor');el?.classList.remove('open');if($v('v7-editor-form')){$v('v7-editor-form').oninput=null;$v('v7-editor-form').onsubmit=null;$v('v7-editor-form').replaceChildren();}$v('v7-editor-error').textContent='';document.body.style.overflow=''}
function editor(title,body,save=null,actionLabel='儲存',after=null){
 if(!V7.isMember())return;
 const el=document.activeElement;
 const origin=editorOpener||{el,id:el.closest('[data-record-id]')?.dataset.recordId};
 closeEditor();V7.closeDetail();editorOpener=origin;
 const serial=editorSerial,form=$v('v7-editor-form'),button=$v('v7-editor-save');
 let saving=false;
 editorAction=save;$v('v7-editor-title').textContent=title;form.innerHTML=body;
 editorBaseline=editorFieldSnapshot(form);
 button.hidden=!save;button.disabled=false;button.textContent=actionLabel;
 button.removeAttribute('aria-busy');button.classList.remove('cancel-confirm');
 $v('v7-editor-error').textContent='';$v('v7-editor').classList.add('open');document.body.style.overflow='hidden';
 delete form.dataset.categoryChosen;
 form.scrollTop=0;
 form.closest('.modal-card').scrollTop=0;
 $v('v7-editor').querySelector('.form-close').focus({preventScroll:true});
 form.onsubmit=async e=>{
  e.preventDefault();
  if(!save||saving||serial!==editorSerial)return;
  saving=true;button.disabled=true;button.textContent='處理中…';button.setAttribute('aria-busy','true');
  $v('v7-editor-error').textContent='';
  try{
   // The write API reports a concrete error if saving is unavailable. A background
   // sync must never make a form silently ignore its confirmation button.
   const fixing=form.dataset.repair;
   const result=await save(new FormData(form),form);
   if(serial===editorSerial){
    closeEditor();
    // The local write is already durable. Show it even if a Sheet request is
    // still running; submit() deliberately postpones renders while typing.
    if(V7.isMember())V7.refreshViews();
    if(after&&!fixing)after(result);
   }
  }catch(err){
   if(serial===editorSerial)$v('v7-editor-error').textContent=err.message||String(err);
   else showToast(err.message||String(err));
  }finally{
   saving=false;
   // A previous editor may finish after another form has opened on this button.
   if(serial===editorSerial){button.disabled=false;button.textContent=actionLabel;button.removeAttribute('aria-busy')}
  }
 };
 return form;
}
function showUndo(message,callback){
 const member=V7.memberId();
 showToast(message,()=>{if(V7.isMember()&&V7.memberId()===member)return callback()});
}
async function doEdits(edits,after){try{await V7.submit(edits);after?.()}catch(e){showToast(e.message)}}
function askRemove(kind,id){
 const r=rec(kind,id),serial=editorSerial;
 if(!r||r.deleted||!confirm('確定刪除「'+(r.title||r.name||kindLabel(kind))+'」？'))return;
 doEdits([removeRec(kind,r)],()=>{if(serial===editorSerial)closeEditor();V7.refreshViews()});
}
const deleteButton=(kind,r)=>r?`<button type="button" class="sheet-btn-danger" onclick="askRemove('${kind}','${r.id}')">刪除${kindLabel(kind)}</button>`:'';
function zoneFor(d){const main=DAY_REGION_MAP[d]?.main;return main==='flight'&&d==='Day13'?'Asia/Taipei':['banff','calgary','yellowknife'].includes(main)?'America/Edmonton':'America/Vancouver'}
function localDate(zone,now=new Date()){if(!zone){
 const day=todayDay(now);
 zone=day?zoneFor(day):'Asia/Taipei';
}
const parts=new Intl.DateTimeFormat('en-CA',{timeZone:effectiveTravelZone(zone,now),year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')}
function todayDay(now=new Date()){return Object.keys(DAY_REGION_MAP).find(d=>fixedItineraryDate(d)===localDate(zoneFor(d),now))||''}
function goToday(){
 const d=todayDay(),keys=Object.keys(DAY_REGION_MAP);
 if(d){selectCalendarDay(d);return}
 const upcoming=localDate('America/Vancouver')<tripStart;
 selectCalendarDay(upcoming?keys[0]:keys.at(-1));
 showToast(upcoming?'旅程尚未開始，已顯示第一天':'旅程已結束，已顯示最後一天');
}
const travelClockFormat = zone => new Intl.DateTimeFormat('zh-TW-u-ca-gregory-nu-latn', {
 timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit', weekday:'short',
 hour:'2-digit', minute:'2-digit', hourCycle:'h23'
});
const vancouverClock = travelClockFormat('America/Vancouver');
const taiwanClock = travelClockFormat('Asia/Taipei');
const mountainClock = travelClockFormat('America/Edmonton');
// IANA 2026b removed the November 2026 rollback. Older browser data still predicts it.
const obsoleteVancouverRules = vancouverClock.formatToParts(Date.UTC(2026,11,1,12))
 .some(part=>part.type==='hour' && part.value==='04');
const permanentPacificZone = 'Etc/GMT+7';
const permanentPacificClock = obsoleteVancouverRules ? travelClockFormat(permanentPacificZone) : null;
function effectiveTravelZone(zone,now){
 return zone==='America/Vancouver' && obsoleteVancouverRules && now>=Date.UTC(2026,10,1,9) ? permanentPacificZone : zone;
}
function renderClocks(now=new Date()){
 if(!V7.isMember() || currentTab!=='itinerary')return;
 const el=$v('travel-clocks');
 if(!el)return;
 const taiwanDate=localDate('Asia/Taipei',now);
 const cell=(city,formatter)=>{
  const parts=Object.fromEntries(formatter.formatToParts(now).map(part=>[part.type,part.value]));
  const time=`${parts.hour}:${parts.minute}`, date=`${parts.year}-${parts.month}-${parts.day}`;
  const relative=date===taiwanDate?'今天':date<taiwanDate?'昨天':'明天';
  return `<div class="v7-clock-cell"><span class="v7-clock-place">${esc(city)}</span>
   <strong><time datetime="${date}T${time}" aria-label="${esc(city)} ${parts.month}月${parts.day}日 ${time}">${time}</time></strong>
   <small class="v7-clock-date">${parts.month}/${parts.day} ${relative}</small></div>`;
 };
 const pacific=effectiveTravelZone('America/Vancouver',now)===permanentPacificZone ? permanentPacificClock : vancouverClock;
 const zone=zoneFor(selectedDayKey),main=DAY_REGION_MAP[selectedDayKey]?.main;
 const canada=zone==='America/Edmonton'?cell(REGION_STYLES[main].label,mountainClock):cell('溫哥華',pacific);
 const taiwan=cell('台灣',taiwanClock);
 el.innerHTML=zone==='Asia/Taipei'?taiwan+canada:canada+taiwan;
}
// Legacy start/end values remain in the model, but no longer determine the
// current itinerary or constrain the user's morning/afternoon/evening ordering.
function autoCurrentPlan(){return ''}
function refreshCurrentPlan(now=new Date()){if(!V7.isMember()||currentTab!=='itinerary')return;const id=autoCurrentPlan(selectedDayKey,now);document.querySelectorAll('.it-card[data-plan-id]').forEach(card=>{const badge=card.querySelector('.plan-auto-current'),on=!!badge&&card.dataset.planId===id;card.classList.toggle('plan-current',on);if(badge)badge.hidden=!on})}
function refreshTravelTime(){renderClocks();refreshCurrentPlan()}
setInterval(refreshTravelTime,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshTravelTime()});window.addEventListener('pageshow',refreshTravelTime);
function v7ClearViews(){resetTabState();if(typeof resetPackingView==='function')resetPackingView();lastView=null;if(planDrag)finishPlanDrag(null,true);closeEditor();for(const k of Object.keys(cache))delete cache[k];plannerMap={};document.querySelectorAll('.modal-backdrop,.sheet-backdrop').forEach(el=>el.classList.remove('open'));for(const id of ['app','top-panel','filters','global-user-name','global-user-avatar','v7-settings-body','v7-detail-body','toast','v7-status','v7-public-content'])$v(id)?.replaceChildren();$v('toast')?.classList.remove('show');document.body.style.overflow=''}
function v7Activate(meta,member,keepTab=false){v7ClearViews();MEMBERS=meta.members.map(x=>x.label);MEMBER_AVATARS=Object.fromEntries(meta.members.map(x=>[x.label,x.settingsAvatar||x.avatar||'']));DAY_REGION_MAP=meta.days||{};tripStart=meta.startDate;currentUser=member.label;hasPickedIdentity=true;if(!keepTab){currentTab='itinerary';selectedDayKey=todayDay()||(localDate('Asia/Taipei')>fixedItineraryDate('Day13')?'Day13':'Day1')}document.querySelector('.brand-copy span').textContent='2/24 - 3/8';updatePageChrome();renderMemberPills();refreshModelViews()}
// Track the last actually displayed projection, including changes deferred while editing.
let lastView=null;
function changedRows(before,after){
 if(before===after)return [];
 const ids=new Set([...Object.keys(before),...Object.keys(after)]);
 return [...ids].filter(id=>{
  const a=before[id],b=after[id];
  if(a===b)return false;
  if(!a||!b)return true;
  // An acknowledged optimistic edit may change only the server cursor.
  return Object.keys(a).length!==Object.keys(b).length||
   Object.keys(a).some(k=>k!=='seq'&&a[k]!==b[k]&&JSON.stringify(a[k])!==JSON.stringify(b[k]));
 });
}
function patchReactions(ids){
 for(const card of document.querySelectorAll('#app .trip-list-card')){
  if(!ids.has(card.dataset.recordId))continue;
  const thumb=card.querySelector('.thumb-wrap');
  thumb.querySelector('.trip-reaction-stack')?.remove();
  thumb.insertAdjacentHTML('beforeend',tripCardReactions(card.dataset.recordId));
 }
}
function patchChecks(before,after,ids){
 if(todoFilter.onlyPending||!ids.every(id=>{
  const a=before[id],b=after[id];
  return a&&b&&!a.deleted&&!b.deleted&&Object.keys({...a,...b}).every(k=>
   ['rev','seq','done'].includes(k)||a[k]===b[k]);
 }))return false;
 renderTodoSummary(cache.todo);
 const groups=new Set();
 for(const card of document.querySelectorAll('#app .todo-card')){
  if(!ids.includes(card.dataset.recordId))continue;
  const item=after[card.dataset.recordId],button=card.querySelector('.todo-check');
  card.classList.toggle('done',item.done);
  button.classList.toggle('checked',item.done);
  button.setAttribute('aria-pressed',String(item.done));
  button.textContent=item.done?'✓':'';
  card.querySelector('.overdue')?.remove();
  if(isOverdue(item))card.querySelector('.todo-title').insertAdjacentHTML('afterend','<span class="tag overdue">已逾期</span>');
  groups.add(card.closest('.region-section'));
 }
 for(const group of groups){
  const done=group.querySelectorAll('.todo-card.done').length;
  group.querySelector('.region-count').textContent='已完成 '+done+' / '+group.querySelectorAll('.todo-card').length;
 }
 return true;
}
function refreshModelViews(force=false){
 if(!V7.isMember())return;
 const m=V7.data(),r=m.records,meta=V7.meta(),itinerary=V7.itinerary(),old=lastView;
 const all=!old||old.meta!==meta;
 const previous=old?.records||{};
 const diff={};
 for(const k of M.kinds)diff[k]=changedRows(previous[k]||{},r[k]);
 const dirty=(...keys)=>all||keys.some(k=>diff[k].length);
 const days=new Set(all?Object.keys(DAY_REGION_MAP):[]);
 for(const id of diff.plans){
  for(const p of [previous.plans?.[id],r.plans[id]])if(p)days.add(p.day);
 }
 if(all)plannerMap={};
 if(days.size){
  const byDay=new Map([...days].map(day=>[day,[]]));
  for(const p of active('plans'))byDay.get(p.day)?.push({...p,editor:mLabel(p.editor)==='—'?p.editor||'':mLabel(p.editor)});
  for(const [day,rows]of byDay)plannerMap[day]=rows.sort((a,b)=>
   ['早','午','晚'].indexOf(a.slot)-['早','午','晚'].indexOf(b.slot)||a.order-b.order||a.id.localeCompare(b.id));
 }
 const scheduleChanged=all||itinerary!==old.itinerary;
 if(scheduleChanged)cache.itinerary=parseItinerary(itinerary);
 for(const k of ['exp','food','hotel'])if(dirty(k)){
  cache[k]={items:active(k).map((row,i)=>({...row,rowIndex:i+1,regionShort:row.region,region:'📍 區域：'+row.region}))};
 }
 if(dirty('todo'))cache.todo={items:active('todo').map((row,i)=>({...row,rowIndex:i+1,ownerId:row.owner,owner:row.owner?mLabel(row.owner):'',linkText:'開啟連結'}))};
 if(dirty('wardrobe'))cache.wardrobe=active('wardrobe').map(row=>({...row,owner:mLabel(row.owner),borrowers:row.borrowers.map(mLabel)}));
 if(dirty('tickets','files'))cache.tickets=active('tickets').map(row=>({...row,uploader:mLabel(row.uploader),offlineFile:!!row.fileId,fileSize:r.files[row.fileId]?.size||0,fileRevision:r.files[row.fileId]?.fileRevision||''}));
 if(dirty('expenses','transfers')){
  const stats=M.totals(m);
  cache.expenses={
   memberStats:Object.fromEntries(M.members.map(id=>[mLabel(id),{spent:stats.s[id].spent/100,settle:stats.s[id].settle/100}])),
   items:active('expenses').map((row,i)=>({...row,rowIndex:i+1,cad:row.currency==='CAD'?row.amount:0,twd:M.expenseCents(row)/100,payer:mLabel(row.payer),split:expenseParticipants(row.shares).map(mLabel).join('、'),attachments:row.fileIds}))
  };
 }
 const saved=currentTab==='tickets'?cache.tickets.map(t=>Number(V7.hasTicket(t.id))).join(''):'';
 // Local photo progress can change without a new Sheet revision.
 const uploads=currentTab==='wardrobe'?JSON.stringify(cache.wardrobe.map(item=>V7.wardrobePhoto(item.id))):
  ['tickets','expenses'].includes(currentTab)?JSON.stringify(active(currentTab).map(item=>V7.pendingAttachment(currentTab,item.id))):'';
 const date=currentTab==='todo'?localDate('Asia/Taipei'):'';
 let render=force||all||old.tab!==currentTab;
 if(!render)switch(currentTab){
  case 'itinerary':
   render=scheduleChanged||days.has(selectedDayKey)||dirty('tickets','exp','food','hotel','focus');
   if(!render&&days.size)for(const cell of document.querySelectorAll('.cal-cell.trip-day')){
    const key=cell.querySelector('.cal-day-num').textContent;
    if(!days.has(key))continue;
    const count=plannerMap[key]?.length||0,el=cell.querySelector('.cal-count');
    el.textContent=count+' 項';el.setAttribute('aria-label',count+' 項行程');
   }
   break;
  case 'tickets':render=dirty('tickets','plans','hotel','files')||saved!==old.saved||uploads!==old.uploads;break;
  case 'todo':render=date!==old.date||dirty('todo')&&!patchChecks(previous.todo,r.todo,diff.todo);break;
  case 'expenses':render=dirty('expenses','transfers','files')||uploads!==old.uploads;break;
  case 'wardrobe':render=dirty('wardrobe','files','packing')||uploads!==old.uploads;break;
  case 'packing':render=dirty('packing','wardrobe');break;
  default:
   render=dirty(currentTab,'plans')||!!(tripFilter.vote&&tripFilter.vote!=='ALL'&&diff.votes.length);
   if(!render&&diff.votes.length)patchReactions(new Set(diff.votes.flatMap(id=>[previous.votes[id]?.target,r.votes[id]?.target])));
 }
 if(render){
  const y=window.scrollY;
  renderCurrentTab();renderClocks();
  if(!force&&old?.tab===currentTab&&window.scrollY!==y)window.scrollTo({top:y,behavior:'instant'});
 }
 lastView={records:r,meta,itinerary,tab:currentTab,saved,date,uploads};
}
function loadTab(){refreshModelViews(true)}
function navigateTo(address){if(!String(address||'').trim()){showToast('尚未設定地址');return}window.open('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address),'_blank','noopener,noreferrer')}
function scheduledDays(id){return [...new Set(active('plans').filter(x=>x.sourceId===id&&x.state!=='cancelled').map(x=>x.day))].sort((a,b)=>Number(a.slice(3))-Number(b.slice(3))).map(d=>d+' '+DAY_REGION_MAP[d]?.dateShort).join(' · ')}
function ticketDays(id){
 const plans=active('plans').filter(x=>x.ticketIds.includes(id)).map(x=>x.day+' · '+x.title);
 const hotels=active('hotel').filter(x=>x.ticketIds.includes(id)).map(x=>'住宿 · '+x.name);
 return [...new Set([...plans,...hotels])].join('、');
}
function isOverdue(item){return !item.done&&/^\d{4}-\d\d-\d\d(?: · |$)/.test(item.due)&&item.due.slice(0,10)<localDate('Asia/Taipei')}
function planDefaults(day,slot){return {day,slot,title:'',meta:'',source:'自訂',sourceId:'',address:'',start:'',end:'',timezone:'',state:'pending',reason:'',ticketIds:[],order:Math.max(-1,...active('plans').filter(p=>p.day===day&&p.slot===slot).map(p=>p.order))+1}}
function openAddSheet(slot){editPlan(null,{day:selectedDayKey,slot})}
function openEditSheet(day,idx){const p=plannerMap[day]?.[idx];if(p)editPlan(p.id)}
// Only direct imports from a planning card receive suggestions. Adding to a
// chosen day and binding a source in the editor keep their existing behavior.
function tripImportSuggestion(record){
 const region=normalizeRegionKey(record.region);
 const days=Object.keys(DAY_REGION_MAP);
 const inRegion=days.filter(key=>{
  const meta=DAY_REGION_MAP[key];
  return region==='other'?record.region&&meta.display===record.region:
   meta.main===region||meta.match?.includes(region);
 });
 const explicit=record.checkIn&&days.find(key=>matchesItineraryDate(record.checkIn,key));
 const day=explicit||(record.checkIn?'':inRegion.includes(selectedDayKey)?selectedDayKey:inRegion.length===1?inRegion[0]:'');
 function period(value){
  if(!value)return '';
  const hint=String(value),time=hint.match(/(?:^|\D)([01]?\d|2[0-3])[:：][0-5]\d/);
  if(/晚上|晚餐|夜間|夜晚|傍晚|宵夜|晚間|夜遊/.test(hint))return '晚';
  if(/下午|午後|午間|午餐|中午|午茶/.test(hint))return '午';
  if(/早上|清晨|早晨|早餐|上午/.test(hint))return '早';
  if(time)return Number(time[1])<11?'早':Number(time[1])<17?'午':'晚';
  return '';
 }
 const slot=period(record.checkInTime)||period(record.time)||period(record.name)||period(record.category);
 const options=days.map(key=>{
  const meta=DAY_REGION_MAP[key],date=meta.dateShort||fixedItineraryDate(key);
  return [key,key+' · '+date+' '+meta.display+(inRegion.includes(key)?'（同區）':'')];
 });
 if(!day)options.unshift(['',inRegion.length?'請選日期（可參考同區標示）':'請選擇導入日期']);
 return {day,slot,options};
}
function editPlan(id,preset={},copy=false){
 const old=id?rec('plans',id):null;
 const d={...planDefaults(preset.day||selectedDayKey,preset.slot||'早'),...(old?M.fields('plans',old):{}),...preset};
 const pickDay=!!old||!!preset.pickDay||copy;
 const importing=!old&&preset.pickDay&&preset.sourceId&&['exp','food','hotel'].map(kind=>rec(kind,preset.sourceId)).find(Boolean);
 const suggestion=importing?tripImportSuggestion(importing):null;
 delete d.pickDay;
 if(copy){d.state='pending';d.reason=''}
 const sources=['exp','food','hotel'].flatMap(k=>active(k).filter(r=>r.checked||r.id===d.sourceId).map(r=>({id:r.id,context:[kindLabel(k),r.region].filter(Boolean).join(' · '),name:r.name,label:[kindLabel(k),r.region,r.name].filter(Boolean).join(' · ')})));
 const selected=sources.find(x=>x.id===d.sourceId);
 const nameField=`<div class="plan-name-row">${textField('title','行程名稱',d.title,{required:true})}<button type="button" class="sheet-btn-sec plan-source-toggle" aria-expanded="false" aria-controls="plan-source-menu">匯入已勾選行程</button></div>`;
 const picker=`<div class="plan-source-field" ${selected?'':'hidden'}><input type="hidden" name="sourceId" value="${esc(d.sourceId)}"><small class="plan-source-label" ${selected?'':'hidden'}>${selected?'已綁定：'+esc(selected.label):''}</small><div id="plan-source-menu" class="plan-source-menu" hidden><button type="button" data-source="">手動輸入</button>${sources.map(x=>`<button type="button" data-source="${esc(x.id)}"><small>${esc(x.context)}</small><span>${esc(x.name)}</span></button>`).join('')||'<small>尚無已勾選的規劃項目</small>'}</div></div>`;
 const tickets=`<div class="plan-ticket-field"><button type="button" class="sheet-btn-sec plan-ticket-toggle" aria-expanded="false" aria-controls="plan-ticket-options">${d.ticketIds.length?'憑證 '+d.ticketIds.length+' 份':'＋ 加入憑證'}</button><div id="plan-ticket-options" hidden>${multiField('ticketIds','選擇憑證',ticketOpts(),d.ticketIds)}</div></div>`;
 const title=copy?'複製行程':old?'編輯行程':'新增行程';
 const html=nameField+picker+(pickDay?selectField('day',old?'行程日期':'導入日期',suggestion?.day??d.day,suggestion?.options||dayOpts()):'')+segmentedField('slot','主要時段',suggestion?.slot??d.slot,[['早','早'],['午','中'],['晚','晚']])+textField('address','地址／導航目的地',d.address)+textField('meta','詳細備註',d.meta,{area:true,placeholder:'交通方式、注意事項，或需要補充的時間'})+tickets+(d.state==='cancelled'?`<div class="v7-note">已取消 · ${esc(d.reason)}（可於行程卡片恢復）</div>`:d.state==='done'?'<div class="v7-note">✓ 已完成（可於行程卡片切換）</div>':'')+(!copy&&old?deleteButton('plans',old):'');
 const form=editor(title,html,async f=>{
  const day=pickDay?getv(f,'day'):d.day,slot=getv(f,'slot'),src=getv(f,'sourceId'),sKind=['exp','food','hotel'].find(k=>rec(k,src));
  if(!day||!slot)throw Error(!day?'請選擇導入日期':'請選擇主要時段');
  const r={...d,day,slot,title:getv(f,'title'),meta:getv(f,'meta'),source:src?kindLabel(sKind):old?.sourceId?'自訂':d.source,sourceId:src,address:getv(f,'address'),timezone:d.timezone,state:d.state,reason:d.state==='cancelled'?d.reason:'',ticketIds:f.getAll('ticketIds')};
  if(copy||!old||day!==old.day||slot!==old.slot)r.order=planDefaults(day,slot).order;
  const target=copy||!old?newId('plan'):old.id;
  const edits=[editRec('plans',copy?null:old,r,target)];await V7.submit(edits);selectedDayKey=day;if(currentTab==='itinerary')renderItinerary()
 },'儲存行程');
 if(!form)return;
 const toggle=form.querySelector('.plan-source-toggle'),menu=form.querySelector('.plan-source-menu'),label=form.querySelector('.plan-source-label'),sourceField=form.querySelector('.plan-source-field');
 const show=open=>{
  sourceField.hidden=!open&&label.hidden;
  menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
  if(open){
   const current=form.elements.sourceId.value;
   for(const option of menu.querySelectorAll('[data-source]'))option.setAttribute('aria-pressed',String(option.dataset.source===current));
   menu.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }
 };
 toggle.addEventListener('click',()=>show(menu.hidden));
 menu.addEventListener('click',e=>{const btn=e.target.closest('[data-source]');if(!btn)return;const src=btn.dataset.source;const k=['exp','food','hotel'].find(k=>rec(k,src));if(k){const x=rec(k,src);form.elements.title.value=x.name;form.elements.address.value=x.address||'';form.elements.meta.value=[x.time,x.note].filter(Boolean).join('\n');label.textContent='已綁定：'+(sources.find(y=>y.id===src)?.label||x.name)}else{label.textContent=''}label.hidden=!src;form.elements.sourceId.value=src;show(false);toggle.focus()});
 const ticketToggle=form.querySelector('.plan-ticket-toggle'),ticketOptions=form.querySelector('#plan-ticket-options');
 ticketToggle.addEventListener('click',()=>{const open=ticketOptions.hidden;ticketOptions.hidden=!open;ticketToggle.setAttribute('aria-expanded',String(open))});
 ticketOptions.addEventListener('change',()=>{const count=ticketOptions.querySelectorAll('input:checked').length;ticketToggle.textContent=count?'憑證 '+count+' 份':'＋ 加入憑證'});
}
function quickPlanStatus(id){const r=rec('plans',id);if(!r||r.state==='cancelled')return;doEdits([editRec('plans',r,{state:r.state==='done'?'pending':'done',reason:''})])}
function cancelPlan(id){const r=rec('plans',id);if(!r||r.state==='cancelled')return;editor('取消行程',`<div class="plan-cancel-context"><strong>${esc(r.title)}</strong><small>${esc(fixedItineraryDate(r.day))} · ${esc(r.slot)}</small></div>`+textField('reason','取消理由','',{area:true,required:true,placeholder:'例如：天候不佳'}),async f=>{const reason=getv(f,'reason');if(!reason)throw Error('請輸入取消理由');if(reason.length>500)throw Error('取消理由最多 500 字');await V7.submit([editRec('plans',r,{state:'cancelled',reason})])},'確認取消行程');const input=$v('vf-reason');if(input){input.maxLength=500;input.placeholder='例如：天候不佳、臨時更改行程'}$v('v7-editor-save')?.classList.add('cancel-confirm')}
function restorePlan(id){const r=rec('plans',id);if(!r||r.state!=='cancelled'||!confirm('恢復為未開始的行程？'))return;doEdits([editRec('plans',r,{state:'pending',reason:''})])}
function movePlan(id,delta){const r=rec('plans',id);if(!r)return;const list=plannerMap[r.day].filter(p=>p.slot===r.slot);const i=list.findIndex(p=>p.id===id),j=i+delta;if(j<0||j>=list.length)return;[list[i],list[j]]=[list[j],list[i]];doEdits(list.map((p,n)=>editRec('plans',rec('plans',p.id),{order:n})),closeEditor)}
function planOrderStamp(rows=[]){
 return JSON.stringify(rows.map(p=>[p.id,p.rev,p.slot,p.order]).sort(([a],[b])=>a.localeCompare(b)));
}
function applyPlanDrop(d){
 if(d.initialOrder!==planOrderStamp(active('plans').filter(p=>p.day===d.day))){
  V7.refreshViews();showToast('當日行程已更新，請確認後再拖曳');return;
 }
 const list=plannerMap[d.day]||[],item=list[d.idx];if(!item||!d.target)return;const next=['早','午','晚'].flatMap(slot=>{const entries=list.map((it,idx)=>({it,idx})).filter(x=>x.idx!==d.idx&&x.it.slot===slot);if(slot===d.target.slot){let at=d.target.before===null?entries.length:entries.findIndex(x=>x.idx===d.target.before);if(at<0)at=entries.length;entries.splice(at,0,{it:{...item,slot},idx:d.idx})}return entries.map((x,n)=>({...x.it,order:n}))});const edits=next.filter(p=>{const old=rec('plans',p.id);return old.slot!==p.slot||old.order!==p.order}).map(p=>editRec('plans',rec('plans',p.id),{slot:p.slot,order:p.order}));if(edits.length)doEdits(edits)}
function showPlanTickets(id){
 const plan=rec('plans',id);
 if(!plan||plan.deleted)return;
 const tickets=plan.ticketIds.map(key=>rec('tickets',key)).filter(t=>t&&!t.deleted);
 if(!tickets.length){showToast('目前沒有可用的憑證');return}
 if(tickets.length===1){V7.previewTicket(tickets[0].id);return}
 const form=editor('選擇憑證',`<div class="plan-ticket-list">${tickets.map(t=>{
  const saved=V7.hasTicket(t.id);
  const status=!t.fileId?'尚無附件':saved?'已離線保存':CAApi.online?'尚未離線保存':'未保存，需連線';
  return `<button type="button" data-ticket="${esc(t.id)}" ${!t.fileId||(!saved&&!CAApi.online)?'disabled':''}>
   <span><small>${esc(t.category)} · ${status}</small><strong>${esc(t.title)}</strong></span><span aria-hidden="true">›</span>
  </button>`;
 }).join('')}</div>`);
 form?.addEventListener('click',e=>{
  const button=e.target.closest('button[data-ticket]');
  if(button){closeEditor();V7.previewTicket(button.dataset.ticket)}
 });
}
function editTicket(id){
 const old=id?rec('tickets',id):null;
 const d=old||{title:'',category:'✈️ 機票',date:'',bookingCode:'',note:'',uploader:V7.memberId(),fileId:'',createdAt:localDate()};
 const categories=[...new Set(['✈️ 機票','🏨 住宿','🚅 交通','🎟️ 門票','🛡️ 保險','📄 其他',d.category])];
 const fileField=`<div class="v7-field ticket-file-field">
  <label class="field-label" for="vf-ticket-file">${d.fileId?'更換附件':'憑證附件'}（選填）</label>
  <input id="vf-ticket-file" type="file" name="file" class="field-input" accept="application/pdf,image/jpeg,image/png,image/webp" aria-describedby="ticket-attachment-help">
  <small id="ticket-attachment-help">PDF、JPG、PNG 或 WebP，單檔上限 8 MB。${d.fileId?'選取新檔會取代目前附件。':'儲存後會在背景上傳。'}</small>
 </div>`;
 const body=fileField+textField('title','憑證名稱',d.title,{required:true})
  +row2(selectField('category','類別',d.category,categories),textField('date','日期',d.date,{type:'date'}))
  +textField('bookingCode','訂位代號／訂單編號',d.bookingCode)
  +textField('note','備註／座位',d.note,{area:true})+deleteButton('tickets',old);
 const form=editor(old?'編輯憑證':'新增憑證',body,async f=>{
  const file=f.get('file'),target=old?.id||newId('ticket');
  const current=old&&rec('tickets',target);
  if(old&&(!current||current.deleted))throw Error('這份憑證已刪除，請關閉後重新新增。');
  const fileOnly=old&&current.fileId!==old.fileId&&Object.entries(M.fields('tickets',old))
   .every(([key,value])=>key==='fileId'||value===current[key]);
  const change=editRec('tickets',fileOnly?current:old,{
   ...(old?{}:M.fields('tickets',d)),category:getv(f,'category'),title:getv(f,'title'),date:getv(f,'date'),
   bookingCode:getv(f,'bookingCode'),note:getv(f,'note')
  },target);
  if(file?.name&&!file.size)throw Error('無法讀取空白檔案，請重新選擇。');
  if(file?.size||Object.keys(change.patch).length||form.dataset.repair)await V7.saveAttachment(change,file?.size?file:null);
 },'儲存憑證');
 if(!form)return;
 let suggestion='';
 form.elements.file.addEventListener('change',e=>{
  const title=form.elements.namedItem('title'),file=e.target.files?.[0];
  if(!title.value.trim()||title.value===suggestion){
   suggestion=file?file.name.replace(/\.[^.]+$/,'').slice(0,180):'';
   title.value=suggestion;
  }
 });
}
function bindTicket(id){const r=rec('tickets',id);if(!r)return;const all=active('plans'),opts=all.map(p=>[p.id,p.day+' · '+p.slot+' '+p.title]);editor('綁定行程 · '+r.title,multiField('plans','可選擇多筆行程',opts,all.filter(p=>p.ticketIds.includes(id)).map(p=>p.id)),async f=>{const chosen=f.getAll('plans');const edits=all.filter(p=>p.ticketIds.includes(id)!==chosen.includes(p.id)).map(p=>editRec('plans',p,{ticketIds:chosen.includes(p.id)?[...p.ticketIds,id]:p.ticketIds.filter(x=>x!==id)}));if(edits.length)await V7.submit(edits)},'保存關聯')}
function segmentedField(name,label,value,options){
 return `<fieldset class="segmented-field"><legend class="field-label">${esc(label)}</legend><div class="segmented-options">${options.map(option=>{
  const [key,title]=Array.isArray(option)?option:[option,option];
  return `<label><input type="radio" name="${esc(name)}" value="${esc(key)}" ${String(key)===String(value)?'checked':''}><span>${esc(title)}</span></label>`;
 }).join('')}</div></fieldset>`;
}
function tripRegions(current='',kind='exp'){
 const configured=V7.meta()?.regions?.[kind];
 if(Array.isArray(configured)&&configured.length)return [...new Set([...configured,current].filter(Boolean))];
 const regions=['exp','food','hotel'].flatMap(kind=>active(kind).map(item=>item.region));
 for(const day of Object.values(V7.meta()?.days||{})){
  for(const key of day.match||[])if(REGION_STYLES[key]?.label)regions.push(REGION_STYLES[key].label);
 }
 if(current)regions.push(current);
 return [...new Set(regions.filter(region=>typeof region==='string'&&region.trim()))];
}
function parseTripRating(value){
 const text=String(value??'').trim();
 if(!text)return null;
 const number=/^[★☆]{1,5}$/.test(text)?[...text].filter(star=>star==='★').length:Number.parseFloat(text);
 return Number.isFinite(number)?Math.max(0,Math.min(5,number)):null;
}
function tripRatingTag(value){
 const number=parseTripRating(value);
 if(number===null)return value?`<span class="tag">${esc(value)}</span>`:'';
 const filled=Math.floor(number),stars='★'.repeat(filled)+'☆'.repeat(5-filled);
 return `<span class="tag" aria-label="評分 ${number} / 5"><span aria-hidden="true">${stars}</span>${Number.isInteger(number)?'':` <span>${number} / 5</span>`}</span>`;
}
function setTripRating(value){
 const form=$v('v7-editor-form');
 form.elements.rating.value=value;
 form.querySelectorAll('.rating-star').forEach(label=>{
  const input=label.querySelector('input');
  input.checked=input.value===value;
  label.classList.toggle('filled',Number(input.value)<=Number(value));
 });
 $v('trip-rating-value').textContent=value?value+' / 5':'尚未評分';
}
function ratingField(value){
 const number=parseTripRating(value);
 return `<fieldset class="star-rating"><legend class="field-label">評分</legend><input type="hidden" name="rating" id="vf-rating" value="${esc(value)}"><div class="rating-options">${[1,2,3,4,5].map(star=>`<label class="rating-star ${star<=number?'filled':''}"><input type="radio" name="ratingChoice" value="${star}" aria-label="${star} 星" ${number===star?'checked':''} onchange="setTripRating(this.value)"><span aria-hidden="true">★</span></label>`).join('')}</div><div class="rating-caption"><small id="trip-rating-value" class="rating-value">${number!==null?number+' / 5':value?esc(value):'尚未評分'}</small><button type="button" class="field-reset" onclick="setTripRating('')">清除</button></div></fieldset>`;
}
function tripRate(){
 const value=V7.meta()?.cadTwdRate;
 return Number.isFinite(value)&&value>0&&value<=10000?value:null;
}
// The shared V7 schema normalizes blanks to zero. Reserve an explicit note line for free entries.
const freeLine='【免費】';
function tripNote(note,mode){if(mode)return String(note||'');return String(note||'').replace(/^【免費】(?:\r?\n|$)/,'')}
function tripMode(r){
 if(r.priceMode)return r.priceMode==='manual'?'CAD':r.priceMode;
 if(r.cad>0)return 'CAD';
 if(r.twd>0)return 'TWD';
 return tripNote(r.note)!==(r.note||'')?'free':'unknown';
}
function connectTripPrice(form,original,rate){
 const {cad,twd,priceMode,manualPrice,checkIn,checkOut,nights}=form.elements;
 const hint=form.querySelector('[data-price-hint]');
 let manualTwd=original.cad?'':twd.value,override=original.priceMode==='manual'?twd.value:undefined,previous='';
 function refresh(){
  const mode=priceMode.value,auto=mode==='CAD'&&!manualPrice?.checked;
  if(previous==='TWD')manualTwd=twd.value;
  if(previous==='override')override=twd.value;
  previous=mode==='CAD'&&!auto?'override':mode;
  cad.disabled=mode!=='CAD';
  twd.disabled=mode!=='TWD'&&mode!=='CAD';
  cad.closest('.v7-field').hidden=cad.disabled;
  twd.closest('.v7-field').hidden=twd.disabled;
  if(manualPrice)manualPrice.closest('label').hidden=mode!=='CAD';
  form.querySelector('[data-price-fields]').hidden=twd.disabled;
  twd.readOnly=auto;
  if(auto)twd.value=Number(cad.value)===original.cad&&original.priceMode!=='manual'?(original.twd||''):
    cad.value&&rate?Math.round(Number(cad.value)*rate):'';
  else if(mode==='TWD')twd.value=manualTwd;
  else if(mode==='CAD')twd.value=override??twd.value;
  const stale=V7.meta()?.cadTwdRateStale||!CAApi.online;
  hint.textContent=mode==='free'?(V7.meta()?.priceColumns?'免費 · 不計入金額':'免費 · 試算表備註會標記【免費】'):mode==='unknown'?'價格待確認，暫不計入金額':
   !auto?(V7.meta()?.priceColumns?'採用手動台幣報價，保留原換算公式':'台幣直填需無公式欄，請更新同步服務'):
   (rate?'體驗 E2 · 1 CAD ≈ NT$ '+Number(rate.toFixed(6))+(stale?'（上次匯率）':''):'暫無匯率')+(cad.value&&!twd.value?' · 台幣待換算':' · 試算表公式優先');
 }
 cad.oninput=refresh;
 for(const radio of priceMode)radio.onchange=refresh;
 if(manualPrice){manualPrice.checked=original.priceMode==='manual';manualPrice.onchange=refresh;}
 refresh();
 if(nights){
  const calculate=()=>{
   nights.readOnly=!!(checkIn.value&&checkOut.value);
   if(nights.readOnly)nights.value=Math.max(0,(Date.parse(checkOut.value)-Date.parse(checkIn.value))/86400000);
  };
  checkIn.oninput=checkOut.oninput=calculate;
  calculate();
 }
 editorBaseline=editorFieldSnapshot(form);
}
function editTrip(kind,id){
 if(!['exp','food','hotel'].includes(kind))return;
 const old=id?rec(kind,id):null;
 const regions=tripRegions(old?.region,kind);
 const d=old||{name:'',region:regions[0]||'其他',category:kindLabel(kind),time:'',address:'',feature:'',note:'',cad:0,twd:0,rating:'',images:[],linkUrl:'',checked:false,...(kind==='hotel'?{nights:'',checkIn:'',checkOut:'',checkInTime:'15:00',checkOutTime:'11:00',ticketIds:[]}: {})};
 const rate=tripRate();
 let body=textField('name','名稱',d.name,{required:true})
  +selectField('region','地區',d.region,regions.length?regions:[d.region])
  +(kind==='exp'?'':textField('category','類別',d.category,{required:true}))
  +textField('time','時間／營業時間',d.time)+textField('address','地址',d.address)
  +textField('feature','推薦特色',d.feature,{area:true})+textField('note','備註',tripNote(d.note,d.priceMode),{area:true})
  +segmentedField('priceMode','計價方式',tripMode(d),['CAD','TWD',['free','免費'],['unknown','待確認']])
  +'<div data-price-fields>'+row2(textField('cad','CAD 預估費用',d.cad||'',{type:'number'}),textField('twd','TWD 預估費用',d.twd||'',{type:'number'}))+'</div>'
  +'<div class="v7-note" data-price-hint aria-live="polite"></div>'
  +(kind==='exp'?'':'<label class="v7-check"><input type="checkbox" name="manualPrice" data-manual-price>使用手動台幣報價</label>')
  +ratingField(d.rating)+textField('linkUrl','外部網址',d.linkUrl,{type:'url'})+checkField('checked','已加入規劃',d.checked);
 if(kind==='hotel')body+=row2(textField('checkIn','入住日期',d.checkIn,{type:'date'}),textField('checkOut','退房日期',d.checkOut,{type:'date'}))
  +row2(textField('checkInTime','入住時間',d.checkInTime,{type:'time'}),textField('checkOutTime','退房時間',d.checkOutTime,{type:'time'}))
  +textField('nights','住宿晚數',d.nights,{type:'number',step:'1'})+multiField('ticketIds','住宿憑證',ticketOpts(),d.ticketIds);
 const priceForm=editor((old?'編輯':'新增')+kindLabel(kind),body+deleteButton(kind,old),async form=>{
  const patch={...M.fields(kind,d),...Object.fromEntries(['name','region','time','address','feature','note','rating','linkUrl'].map(key=>[key,getv(form,key)])),category:kind==='exp'?d.category:getv(form,'category'),cad:getn(form,'cad'),twd:getn(form,'twd'),checked:form.has('checked')};
  const mode=getv(form,'priceMode');
  if(mode!=='CAD')patch.cad=0;
  if(mode==='unknown'||mode==='free')patch.twd=0;
  if(V7.meta()?.priceColumns){
   const manual=mode==='CAD'&&form.has('manualPrice');
   if(manual&&!patch.twd)throw Error('請填寫手動台幣報價');
   const nextMode=manual?'manual':mode;
   if(!old||d.priceMode||patch.cad!==d.cad||patch.twd!==d.twd||nextMode!==tripMode(d)||mode==='free')patch.priceMode=nextMode;
  }else if(mode==='free')patch.note=[freeLine,patch.note].filter(Boolean).join('\n');
  if(!V7.meta()?.priceColumns&&mode==='unknown'&&tripNote(patch.note)!==patch.note)throw Error('備註首行【免費】為免費標記，請移除或改選免費');
  if(patch.note.length>2000)throw Error('備註最多 2000 字');
  if((mode==='CAD'&&!patch.cad)||(mode==='TWD'&&!patch.twd))throw Error('請輸入正數金額，或改選免費、待確認');
  if(kind==='hotel'){
   if(getv(form,'checkIn')&&getv(form,'checkOut')&&getv(form,'checkOut')<=getv(form,'checkIn'))throw Error('退房日須晚於入住日');
   Object.assign(patch,Object.fromEntries(['checkIn','checkOut','checkInTime','checkOutTime','nights'].map(key=>[key,getv(form,key)])),{ticketIds:form.getAll('ticketIds')});
   if(patch.checkIn&&patch.checkOut)patch.nights=String(Math.round((Date.parse(patch.checkOut)-Date.parse(patch.checkIn))/86400000));
  }
  if(patch.cad>0&&!form.has('manualPrice')){
   if(patch.cad===d.cad&&d.priceMode!=='manual')patch.twd=d.twd;
   else if(rate)patch.twd=Math.round(patch.cad*rate);
   else if(kind==='exp')patch.twd=0;
   else throw Error('尚無 E2 匯率，請先同步或選擇手動台幣報價');
  }
  const change=editRec(kind,old,patch);
  if(patch.priceMode&&('cad' in change.patch||'twd' in change.patch))change.patch.priceMode=patch.priceMode;
  await V7.submit([change]);
 });
 if(priceForm)connectTripPrice(priceForm,d,rate);
}
function onToggleTrip(idx){const r=cache[currentTab]?.items[idx];if(r)doEdits([editRec(currentTab,rec(currentTab,r.id),{checked:!r.checked})])}
function openTripLightbox(idx){const r=cache[currentTab]?.items[idx];if(r)showTripDetail(currentTab,r.id)}
function tripPhotoSources(kind,record){
 if(kind==='wardrobe'&&record?.id){
  // Only this device's pending upload can supply a blob URL.
  const pending=V7.wardrobePhoto(record.id);
  if(pending?.url)return [pending.url];
 }
 const sources=kind==='wardrobe'?[record?.image]:record?.images;
 return (Array.isArray(sources)?sources:[]).filter(src=>typeof src==='string'&&(/^https:\/\/[^\s<>"']+$/.test(src)||/^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[a-zA-Z0-9+/=]+$/.test(src)));
}
function planSourcePhoto(plan){
 if(!plan||plan.deleted||!plan.sourceId)return null;
 for(const kind of ['exp','food','hotel']){
  const source=rec(kind,plan.sourceId);if(!source||source.deleted)continue;
  const image=tripPhotoSources(kind,source)[0];
  return image?{kind,id:source.id,name:source.name,image}:null;
 }
 return null;
}
function openPlanPhoto(id,opener){
 const photo=planSourcePhoto(rec('plans',id));
 if(photo)TripPhotos.open(photo.kind,photo.id,0,opener,{firstOnly:true});
}
const TripPhotos=(()=>{
 let state=null;
 const icon=paths=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
 function controls(){return [...state.viewer.querySelectorAll('button:not(:disabled),[tabindex="0"]')]}
 function focusInside(event){if(state&&!state.viewer.contains(event.target))state.viewer.querySelector('[data-photo-close]').focus({preventScroll:true})}
 function keydown(event){
  if(!state)return;
  if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();return}
  if(state.mode==='fit'&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();event.stopPropagation();move(event.key==='ArrowLeft'?-1:1);return}
  if(event.key!=='Tab')return;
  const items=controls(),first=items[0],last=items[items.length-1],focused=document.activeElement;
  if(!items.includes(focused)||(event.shiftKey?focused===first:focused===last)){event.preventDefault();(event.shiftKey?last:first)?.focus()}
 }
 function render(){
  if(!state)return;
  const viewer=state.viewer,photo=viewer.querySelector('.trip-photo-image');
  viewer.dataset.mode=state.mode;
  viewer.querySelector('#trip-photo-counter').textContent=`${state.index+1} / ${state.images.length}`;
  viewer.querySelector('[data-photo-prev]').disabled=state.index===0;
  viewer.querySelector('[data-photo-next]').disabled=state.index===state.images.length-1;
  viewer.querySelectorAll('[data-photo-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.photoMode===state.mode)));
  const source=state.images[state.index];
  if(photo.getAttribute('src')!==source){
   photo.hidden=false;viewer.classList.remove('photo-failed');
   photo.alt=state.name+' · 照片 '+(state.index+1);
   photo.src=source;
  }
  viewer.querySelector('.trip-photo-stage').scrollTo(0,0);
 }
 function move(direction){if(state){state.index=Math.max(0,Math.min(state.images.length-1,state.index+direction));render()}}
 function mode(value){if(state&&['fit','width','zoom'].includes(value)){state.mode=value;render()}}
 function close(restoreFocus=true){
  if(!state)return;
  const previous=state;state=null;
  document.removeEventListener('keydown',keydown,true);
  document.removeEventListener('focusin',focusInside,true);
  previous.viewer.remove();
  for(const [element,inert]of previous.background)if(element.isConnected)element.inert=inert;
  document.body.style.overflow=document.body.dataset.access==='member'?previous.overflow:'';
  if(restoreFocus&&previous.opener?.isConnected)previous.opener.focus({preventScroll:true});
  if(document.body.dataset.access==='member')window.scrollTo(previous.scrollX,previous.scrollY);
 }
 function open(kind,id,index=0,opener=document.activeElement,options={}){
  if(!['exp','food','hotel','wardrobe'].includes(kind))return;
  const record=rec(kind,id);
  if(!record||record.deleted)return;
  // Images come from the validated record, never from an arbitrary HTML URL.
  const images=tripPhotoSources(kind,record).slice(0,options.firstOnly?1:undefined);
  if(!images.length)return;
  close(false);if(typeof CardActions!=='undefined')CardActions.close();
  const viewer=document.createElement('div');viewer.id='trip-photo-viewer';viewer.className='modal-backdrop open';
  viewer.innerHTML=`<section class="trip-photo-dialog" role="dialog" aria-modal="true" aria-labelledby="trip-photo-title">
   <div class="trip-photo-header"><h2 id="trip-photo-title">${esc(record.name)}</h2><button type="button" class="trip-photo-icon" data-photo-close aria-label="關閉照片">${icon('<path d="m6 6 12 12M18 6 6 18"/>')}</button></div>
   <div class="trip-photo-toolbar"><div class="trip-photo-pages"><button type="button" class="trip-photo-icon" data-photo-prev aria-label="上一張照片">${icon('<path d="m14 6-6 6 6 6"/>')}</button><span id="trip-photo-counter" role="status" aria-live="polite" aria-atomic="true"></span><button type="button" class="trip-photo-icon" data-photo-next aria-label="下一張照片">${icon('<path d="m10 6 6 6-6 6"/>')}</button></div><div class="trip-photo-modes" role="group" aria-label="照片檢視方式"><button type="button" data-photo-mode="fit">符合畫面</button><button type="button" data-photo-mode="width">滿寬檢視</button><button type="button" data-photo-mode="zoom">放大</button></div></div>
   <div class="trip-photo-stage" tabindex="0" role="region" aria-label="照片，可捲動查看"><div class="trip-photo-canvas"><img class="trip-photo-image" referrerpolicy="no-referrer" draggable="false"><p class="trip-photo-error" role="status">照片暫時無法載入</p></div></div>
  </section>`;
  const background=[...document.body.children].filter(element=>element instanceof HTMLElement&&!element.matches('script')).map(element=>[element,element.inert]);
  state={viewer,images,name:record.name,index:Math.max(0,Math.min(images.length-1,Number(index)||0)),mode:'fit',opener,background,overflow:document.body.style.overflow,scrollX:window.scrollX,scrollY:window.scrollY};
  document.body.append(viewer);for(const [element]of background)element.inert=true;document.body.style.overflow='hidden';
  viewer.querySelector('[data-photo-close]').onclick=()=>close();
  viewer.querySelector('[data-photo-prev]').onclick=()=>move(-1);
  viewer.querySelector('[data-photo-next]').onclick=()=>move(1);
  viewer.querySelectorAll('[data-photo-mode]').forEach(button=>button.onclick=()=>mode(button.dataset.photoMode));
  viewer.querySelector('.trip-photo-image').onerror=event=>{event.target.hidden=true;viewer.classList.add('photo-failed')};
  document.addEventListener('keydown',keydown,true);document.addEventListener('focusin',focusInside,true);
  render();viewer.querySelector('[data-photo-close]').focus({preventScroll:true});
 }
 new MutationObserver(()=>{if(document.body.dataset.access!=='member')close(false)}).observe(document.body,{attributes:true,attributeFilter:['data-access']});
 return {open,close};
})();
function openTripPhotos(kind,id,index=0,opener){TripPhotos.open(kind,id,index,opener)}
const VOTE_OPTIONS=[['yes','❤️','想去'],['maybe','🆒','都可以'],['no','💩','不想去']];
function voteCounts(id){const result={yes:0,maybe:0,no:0};for(const v of active('votes'))if(v.target===id&&Object.prototype.hasOwnProperty.call(result,v.choice))result[v.choice]++;return result}
function voteSummary(id){const counts=voteCounts(id);if(!Object.values(counts).some(Boolean))return '';return `<div class="v7-vote-summary" aria-label="${VOTE_OPTIONS.map(([k,e,l])=>l+' '+counts[k]+' 票').join('、')}">${VOTE_OPTIONS.map(([k,e,l])=>`<span class="v7-vote-count" title="${l} ${counts[k]} 票"><span aria-hidden="true">${e}</span><span>${counts[k]}</span></span>`).join('')}</div>`}
function votePanel(kind,id,votes,my){
 return `<div class="v7-vote-panel"><div class="v7-vote-head"><span class="v7-vote-label">旅伴意願</span><div class="v7-vote-actions">${VOTE_OPTIONS.map(([choice,emoji,label])=>{
  const members=votes.filter(vote=>vote.choice===choice).map(vote=>vote.owner);
  const people=members.length>3?`<b>${members.length}</b>`:members.length?`<span class="v7-reaction-avatars" aria-hidden="true">${members.map(memberAvatarHtml).join('')}</span>`:'<b>0</b>';
  return `<button type="button" class="v7-reaction ${my?.choice===choice?'active':''}" aria-label="${label}，${members.length} 人${members.length?'，'+esc(members.map(mLabel).join('、')):''}" aria-pressed="${my?.choice===choice}" title="${label} · ${members.length} 人" onclick="voteTrip('${kind}','${id}','${choice}')"><span aria-hidden="true">${emoji}</span>${people}</button>`;
 }).join('')}</div></div></div>`;
}
function showTripDetail(kind,id){
 const record=rec(kind,id);
 if(!record)return;
 const votes=active('votes').filter(vote=>vote.target===id);
 const my=votes.find(vote=>vote.owner===V7.memberId());
 const html=`${record.images.length?`<div class="v7-gallery">${record.images.map((src,index)=>`<button type="button" class="trip-gallery-photo" aria-label="放大${esc(record.name)}的第 ${index+1} 張照片" onclick="openTripPhotos('${kind}','${escAttr(id)}',${index},this)"><img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="trip-photo-enlarge" aria-hidden="true">放大查看</span></button>`).join('')}</div>`:''}
  <div class="tags"><span class="tag">${esc(record.region)}</span><span class="tag">${esc(record.category)}</span>${tripRatingTag(record.rating)}</div>
  <h3 class="modal-title">${esc(record.name)}</h3>${buildMetaHtml(record)}
  ${kind==='hotel'?`<div class="v7-note">入住 ${esc(record.checkIn||'待確認')} ${esc(record.checkInTime)}<br>退房 ${esc(record.checkOut||'待確認')} ${esc(record.checkOutTime)} · ${esc(record.nights||'—')} 晚</div>${record.ticketIds.map(ticket=>`<button type="button" class="ticket-btn" onclick="V7.previewTicket('${ticket}')">查看住宿憑證</button>`).join('')}`:''}
  <div class="price-block">${buildPriceHtml(record)}</div>
  ${record.linkUrl?`<a class="todo-link" href="${esc(record.linkUrl)}" target="_blank" rel="noopener noreferrer">開啟公開資訊 ↗</a>`:''}
  ${record.address?`<button type="button" class="sheet-btn-sec" onclick="navigateTo('${escAttr(record.address)}')">Google Maps 導航 ↗</button>`:''}
  <div class="v7-note">${esc(scheduledDays(id)||'尚未安排到旅程')}</div>${votePanel(kind,id,votes,my)}
  <div class="trip-detail-actions">
   <button type="button" class="record-edit-btn edit-icon-button" aria-label="編輯資訊" title="編輯資訊" onclick="editTrip('${kind}','${id}')">${EDIT_PENCIL_ICON}</button>
   <button type="button" class="sheet-btn-sec" aria-pressed="${record.checked}" onclick="toggleTripDetail('${kind}','${id}')">${record.checked?'已加入預排':'加入預排'}</button>
   <button type="button" class="submit-btn" onclick="editPlan(null,{sourceId:'${id}',title:'${escAttr(record.name)}',source:'${kindLabel(kind)}',address:'${escAttr(record.address)}',meta:'${escAttr(record.time)}',pickDay:true})">導入總行程</button>
  </div>`;
 editor('詳細資訊',html);
}
function voteTrip(kind,id,choice,showDetail=true){
 if(!['exp','food','hotel'].includes(kind)||!rec(kind,id)||!VOTE_OPTIONS.some(option=>option[0]===choice))return;
 const owner=V7.memberId(),key=id+'-'+owner,old=rec('votes',key);
 const cancel=old&&!old.deleted&&old.choice===choice;
 const edit=V7.edit('votes',key,{target:id,owner,choice},cancel);
 const serial=editorSerial;
 return doEdits([edit],showDetail?()=>{
  if(serial!==editorSerial)return;
  const form=$v('v7-editor-form'),panel=form.querySelector('.v7-vote-panel');
  if(!panel)return;
  const top=form.scrollTop,focus=panel.contains(document.activeElement);
  const votes=active('votes').filter(vote=>vote.target===id);
  panel.outerHTML=votePanel(kind,id,votes,votes.find(v=>v.owner===owner));
  if(focus)form.querySelectorAll('.v7-reaction')[VOTE_OPTIONS.findIndex(option=>option[0]===choice)]?.focus({preventScroll:true});
  form.scrollTop=top;
 }:undefined);
}
function toggleTripDetail(k,id){
 const r=rec(k,id),serial=editorSerial;
 doEdits([editRec(k,r,{checked:!r.checked})],()=>{
  if(serial!==editorSerial)return;
  const button=$v('v7-editor-form').querySelector('.trip-detail-actions [aria-pressed]');
  if(button){button.setAttribute('aria-pressed',String(!r.checked));button.textContent=r.checked?'加入預排':'已加入預排'}
 });
}
function onToggleTodo(idx){
 const item=cache.todo.items[idx],row=item&&rec('todo',item.id);
 if(!row||row.deleted)return;
 doEdits([editRec('todo',row,{done:!row.done})],()=>{
  if(row.done)return;
  const name=row.title.length>24?row.title.slice(0,24)+'…':row.title;
  showUndo('已完成「'+name+'」',()=>{
   const latest=rec('todo',row.id);
   if(!latest?.done||latest.deleted||latest.rev!==row.rev+1){showToast('待辦狀態已變更，請重新確認');return}
   doEdits([editRec('todo',latest,{done:false})]);
  });
 });
}
function chooseTodoOwner(button,id){
 const picker=button.closest('.member-picker');
 const input=$v('vf-owner');
 input.value=id;
 picker.querySelector('.member-choice-label').innerHTML=id==='all'?'全員':id?memberAvatarHtml(id)+esc(mLabel(id)):'未指定';
 picker.querySelectorAll('[data-member]').forEach(option=>option.setAttribute('aria-pressed',String(option.dataset.member===id)));
 picker.open=false;
 picker.querySelector('summary').focus();
}
function todoOwnerField(owner){
 return `<div class="v7-field"><label class="field-label" id="todo-owner-label">負責人</label><input type="hidden" name="owner" id="vf-owner" value="${esc(owner)}"><details class="member-picker"><summary aria-labelledby="todo-owner-label"><span class="member-choice-label">${owner==='all'?'全員':owner?memberAvatarHtml(owner)+esc(mLabel(owner)):'未指定'}</span><span aria-hidden="true">⌄</span></summary><div class="member-picker-options" role="group" aria-label="選擇負責人">${[['all','全員'],...memberOpts(true)].map(([id,label])=>`<button type="button" data-member="${id}" aria-pressed="${id===owner}" onclick="chooseTodoOwner(this,'${id}')">${id&&id!=='all'?memberAvatarHtml(id):''}<span>${esc(label)}</span></button>`).join('')}</div></details></div>`;
}
function editTodo(id){
 const old=id?rec('todo',id):null;
 const configured=V7.meta()?.todoSections;
 const sections=[...new Set([...(Array.isArray(configured)?configured:[]),...active('todo').map(item=>item.section)].filter(Boolean))];
 if(old?.section&&!sections.includes(old.section))sections.push(old.section);
 if(!sections.length)sections.push('一般待辦');
 const record=old||{title:'',section:sections[0],priority:'中',owner:V7.memberId(),due:'',budget:'',note:'',linkUrl:'',done:false};
 const [,date='',description='']=/^(\d{4}-\d\d-\d\d)(?: · (.*))?$/.exec(record.due)||[];
 const body=textField('title','待辦事項',record.title,{required:true})
  +selectField('section','分類',record.section,sections)
  +segmentedField('priority','優先度',record.priority,['高','中','低'])
  +todoOwnerField(record.owner)
  +textField('due','期限日期',date,{type:'date'})+textField('dueText','完成時間／條件',date?description:record.due)+textField('budget','費用／預算',record.budget)
  +textField('note','詳細說明',record.note,{area:true})+textField('linkUrl','連結',record.linkUrl,{type:'url'})
  +checkField('done','已完成',record.done)+deleteButton('todo',old);
 editor(old?'編輯待辦':'新增待辦',body,async form=>{
  const due=[getv(form,'due'),getv(form,'dueText')].filter(Boolean).join(' · ');
  if(due.length>180)throw Error('期限和說明合計最多 180 字');
  form.set('due',due);
  await V7.submit([editRec('todo',old,{...Object.fromEntries(['title','section','priority','owner','due','budget','note','linkUrl'].map(key=>[key,getv(form,key)])),done:form.has('done')})]);
 });
}
function openUploadModal(){editWardrobe()}
function previewWardrobePhoto(input){
 const file=input.files?.[0],preview=$v('wardrobe-photo-preview');
 input.setCustomValidity('');
 if(!file){preview.hidden=!preview.dataset.original;preview.src=preview.dataset.original||'';return;}
 if(file.size>8*1048576||!['image/jpeg','image/png','image/webp'].includes(file.type)){
  input.setCustomValidity('請選擇 8 MB 以下的 JPG、PNG 或 WebP 圖片。');
  input.reportValidity();
  return;
 }
 const reader=new FileReader();
 reader.onload=()=>{if(input.isConnected&&input.files?.[0]===file){preview.src=String(reader.result);preview.hidden=false;}};
 reader.readAsDataURL(file);
}
function editWardrobe(id){
 const old=id?rec('wardrobe',id):null;
 const record=old||{name:'',owner:V7.memberId(),category:'外套',note:'',borrowers:[],image:'',fileId:'',createdAt:localDate()};
 if(record.owner!==V7.memberId()){showToast('只有衣物擁有者可編輯');return;}
 const target=old?.id||newId('wardrobe');
 const photo=tripPhotoSources('wardrobe',record)[0]||'';
 const body=textField('name','衣物名稱',record.name,{required:true})
  +selectField('category','衣物類別',record.category,[...new Set(['外套','上衣','下著','洋裝','配件','鞋靴','其他',record.category])])
  +`<div class="wardrobe-photo-field"><label class="field-label" for="vf-wardrobe-photo">衣物照片</label><input id="vf-wardrobe-photo" name="photo" class="field-input" type="file" accept="image/jpeg,image/png,image/webp" onchange="previewWardrobePhoto(this)"><small>JPG、PNG 或 WebP，單張上限 8 MB</small><img id="wardrobe-photo-preview" class="wardrobe-photo-preview" alt="衣物照片預覽" data-original="${esc(photo)}" ${photo?`src="${esc(photo)}"`:'hidden'}></div>`
  +textField('note','尺寸／穿搭備註',record.note,{area:true})+deleteButton('wardrobe',old);
 editor(old?'編輯衣物':'新增衣物',body,async form=>{
  const file=form.get('photo');
  const current=rec('wardrobe',target);
  if(old&&(!current||current.deleted))throw Error('這件衣物已刪除，請關閉後重新新增。');
  // An upload may finish while this editor is open. Never restore the previous
  // photo or discard a collaborator's intervening change to a different field.
  const photoOnly=old&&current.rev===old.rev+1&&(current.image!==old.image||current.fileId!==old.fileId)
   &&Object.entries(M.fields('wardrobe',old)).every(([field,value])=>
    ['image','fileId'].includes(field)||JSON.stringify(value)===JSON.stringify(current[field]));
  const patch={...(old?{}:M.fields('wardrobe',record)),name:getv(form,'name'),category:getv(form,'category'),note:getv(form,'note')};
  const change=editRec('wardrobe',photoOnly?current:old,patch,target);
  if(file?.size||Object.keys(change.patch).length||$v('v7-editor-form').dataset.repair)await V7.saveWardrobe(change,file?.size?file:null);
 },'儲存衣物');
}
function onDeleteClothing(id){askRemove('wardrobe',id)}
function onToggleWear(id){
 const row=rec('wardrobe',id),me=V7.memberId();
 if(!row||row.deleted||row.owner===me)return;
 const leaving=row.borrowers.includes(me);
 const borrowers=leaving?row.borrowers.filter(x=>x!==me):[...row.borrowers,me];
 doEdits([editRec('wardrobe',row,{borrowers})],()=>{
  if(leaving||V7.memberId()!==me||active('packing').some(p=>p.owner===me&&p.clothingId===id))return;
  if(confirm('已登記一起穿。要將「'+row.name+'」也加入我的行李清單嗎？')){
   doEdits([editRec('packing',null,{title:row.name,owner:me,category:'衣物',packed:false,clothingId:id})]);
  }
 });
}
function openWardrobeLightbox(id,opener=document.activeElement){
 const r=rec('wardrobe',id);if(!r||r.deleted)return;
 if(tripPhotoSources('wardrobe',r).length){TripPhotos.open('wardrobe',id,0,opener);return}
 if(r.fileId)V7.previewFile(r.fileId,r.name,{imageOnly:true});
}
function packingCategoryLabel(category){return ({'盥洗用具':'盥洗','雜物':'其他'})[category]||category;}
let onlyUnpacked=false;
const collapsedBags=new Set();
function resetPackingView(){onlyUnpacked=false;collapsedBags.clear()}
function renderPacking(){
 const items=active('packing').filter(item=>item.owner===V7.memberId());
 const done=items.filter(item=>item.packed).length;
 $v('top-panel').innerHTML=`<section class="packing-summary" aria-label="打包進度"><div><span>已打包</span><strong>${done} / ${items.length}</strong></div><progress value="${done}" max="${items.length||1}" aria-label="打包進度"></progress></section>`;
 if(!$v('packing-add'))$v('filters').innerHTML=`<div class="packing-toolbar"><button type="button" class="upload-cta" id="packing-add" onclick="addPacking()" aria-label="新增行李項目">＋ 新增<span>行李項目</span></button>
  <button type="button" id="packing-pending" class="chip" onclick="onlyUnpacked=!onlyUnpacked;renderPacking()" aria-label="只看未打包">未打包</button></div>`;
 $v('packing-pending').classList.toggle('active',onlyUnpacked);
 $v('packing-pending').setAttribute('aria-pressed',String(onlyUnpacked));
 const app=$v('app'),focused=app.contains(document.activeElement)?document.activeElement.id:'';
 const groups=new Map();
 for(const item of items){
  const category=packingCategoryLabel(M.packingCategory(item));
  if(!groups.has(category))groups.set(category,[]);
  groups.get(category).push(item);
 }
 const packingRow=item=>{
  const title=esc(item.title),id=escAttr(item.id);
  return `<li class="packing-row">
   <button type="button" id="pack-check-${id}" class="packing-check" role="checkbox" aria-checked="${item.packed}" aria-labelledby="pack-title-${id}" aria-describedby="pack-category-${id}" onclick="togglePacking('${id}')">
    <span class="packing-mark" aria-hidden="true">${item.packed?'✓':''}</span>
    <span class="packing-item"><span id="pack-title-${id}">${title}</span><small id="pack-category-${id}">${esc(packingCategoryLabel(M.packingCategory(item)))}</small></span>
   </button>
   <div class="packing-row-actions"><button type="button" id="pack-edit-${id}" class="packing-edit record-edit-btn edit-icon-button" aria-label="編輯${title}" title="編輯" onclick="editPacking('${id}')">${EDIT_PENCIL_ICON}</button>
   <button type="button" id="pack-remove-${id}" class="packing-remove" aria-label="刪除${title}" title="刪除" onclick="removePacking('${id}')"><svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button></div>
  </li>`;
 };
 const groupsHtml=[...groups].map(([label,rows])=>{
  const visible=onlyUnpacked?rows.filter(item=>!item.packed):rows;
  if(!visible.length)return '';
  const finished=rows.filter(item=>item.packed).length;
  return `<details class="packing-group" data-category="${esc(label)}" ${!onlyUnpacked&&collapsedBags.has(label)?'':'open'}>
   <summary><span>${esc(label)}</span><small>${finished===rows.length?'✓ 已完成':finished+' / '+rows.length}</small></summary>
   <ul class="packing-list" aria-label="${esc(label)}行李項目">${visible.map(packingRow).join('')}</ul>
  </details>`;
 }).join('');
 app.innerHTML=groupsHtml||(onlyUnpacked&&items.length?'<div class="state-box">全部打包完成</div>':'<div class="state-box">還沒有行李項目</div>');
 app.querySelectorAll('.packing-group').forEach(group=>{
  group.ontoggle=()=>{
   if(!group.isConnected||onlyUnpacked)return;
   if(group.open)collapsedBags.delete(group.dataset.category);else collapsedBags.add(group.dataset.category);
  };
 });
 if(focused)($v(focused)||$v('packing-pending')).focus({preventScroll:true});
}
function updatePackingCategory(form){
 const custom=form.elements.category.value==='custom';
 form.querySelector('#packing-custom-category').hidden=!custom;
 form.elements.customCategory.disabled=!custom;
}
function choosePackingClothing(button,id){
 const form=button.closest('form'),clothing=rec('wardrobe',id);
 form.elements.clothingId.value=id;
 const title=form.elements.title;
 form.querySelector('[data-use-name]')?.remove();
 if(clothing&&!title.value.trim())title.value=clothing.name;
 if(clothing&&title.value!==clothing.name){
  const use=document.createElement('button');use.type='button';use.className='mini-btn';use.dataset.useName='';
  use.textContent='改用衣物名稱';use.onclick=()=>{title.value=clothing.name;use.remove()};
  title.after(use);
 }
 if(form.dataset.categoryChosen!=='true'&&clothing)form.elements.category.value='衣物';
 updatePackingCategory(form);
 const picker=button.closest('.form-picker');
 picker.querySelector('.form-picker-value').textContent=clothing?'已選 '+clothing.name:'從共享衣櫥選擇';
 picker.open=false;
 picker.querySelector('summary').focus();
}
function addPacking(){editPacking();}
function editPacking(id){
 const old=id?rec('packing',id):null;
 if(old&&(old.deleted||old.owner!==V7.memberId()))return;
 const clothes=active('wardrobe').filter(item=>item.owner===V7.memberId()||item.borrowers.includes(V7.memberId()));
 const record=old||{title:'',category:'衣物',owner:V7.memberId(),packed:false,clothingId:''};
 const category=M.packingCategory(record);
 const selectedClothing=rec('wardrobe',record.clothingId);
 // Read existing member categories from the local Sheet snapshot, including
 // deleted rows when still retained, without storing names across logins.
 const savedCategories=[...new Set(Object.values(V7.data().records.packing||{})
  .filter(row=>row.owner===record.owner).map(M.packingCategory).filter(label=>label&&!M.packingCategories.includes(label)))];
 const options=[...M.packingCategories.map(key=>[key,packingCategoryLabel(key)]),...savedCategories.map((label,i)=>['saved-'+i,label]),['custom','自訂類別']];
 const defaultCategory=M.packingCategories.includes(category)?category:'saved-'+savedCategories.indexOf(category);
 const body=(old?textField('title','名稱',record.title,{required:true}):`<div class="v7-field"><label class="field-label" for="vf-title">名稱</label><textarea name="title" id="vf-title" rows="2" required class="field-textarea" placeholder="每行一件，可一次新增多項"></textarea></div>`)
  +selectField('category','類別',defaultCategory,options)
  +`<div class="v7-field" id="packing-custom-category" hidden><label class="field-label" for="vf-customCategory">類別名稱</label><input class="field-input" id="vf-customCategory" name="customCategory" maxlength="${M.packingCategoryLimit}" required disabled value=""></div>
   <input type="hidden" name="clothingId" id="vf-clothingId" value="${esc(record.clothingId)}">
   <details class="form-picker"><summary><span class="form-picker-value">${selectedClothing?'已選 '+esc(selectedClothing.name):'從共享衣櫥選擇'}</span><span aria-hidden="true">⌄</span></summary><div class="form-picker-options"><button type="button" onclick="choosePackingClothing(this,'')">自訂項目</button>${clothes.map(item=>`<button type="button" onclick="choosePackingClothing(this,'${item.id}')">${item.image?`<img src="${esc(item.image)}" alt="">`:''}<span>${esc(item.name)}</span></button>`).join('')}</div></details>`;
 const form=editor(old?'編輯行李項目':'新增行李項目',body,async data=>{
  const selection=getv(data,'category');
  const nextCategory=selection==='custom'?getv(data,'customCategory'):
   selection.startsWith('saved-')?savedCategories[Number(selection.slice(6))]:selection;
  const names=old?[getv(data,'title')]:getv(data,'title').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const clothingId=getv(data,'clothingId');
  if(!names.length)throw Error('請輸入行李名稱');
  if(names.length>50)throw Error('一次最多新增 50 個項目');
  if(names.some(name=>name.length>180))throw Error('每件行李的名稱最多 180 字');
  if(names.length>1&&clothingId)throw Error('連結衣物時只能加入一項，請先改選「自訂項目」');
  await V7.submit(names.map(title=>editRec('packing',old,{title,category:nextCategory,owner:record.owner,packed:record.packed,clothingId})));
 },old?'儲存行李':'加入行李');
 if(!form)return;
 if(!old){
  const count=()=>{
   const n=form.elements.title.value.split(/\r?\n/).filter(name=>name.trim()).length;
   $v('v7-editor-save').textContent=n>1?'加入 '+n+' 項行李':'加入行李';
  };
  form.elements.title.addEventListener('input',count);
 }
 form.dataset.categoryChosen=String(!!old);
 form.elements.category.addEventListener('change',()=>{form.dataset.categoryChosen='true';updatePackingCategory(form);});
}
function togglePacking(id){const row=rec('packing',id);if(row&&!row.deleted&&row.owner===V7.memberId())doEdits([editRec('packing',row,{packed:!row.packed})])}
function removePacking(id){const row=rec('packing',id);if(row&&!row.deleted&&row.owner===V7.memberId()&&confirm('移除此行李項目？'))doEdits([removeRec('packing',row)])}
// Sheet formulas include zeroes for nonparticipants. Payers are independent.
function expenseParticipants(shares){
 return M.members.filter(id=>shares[id]>0);
}
function editExpense(id){
 const old=id?rec('expenses',id):null;
 const fallbackRate=tripRate()?Number(tripRate().toFixed(4)):'';
 const d=old?{...old,rate:old.currency==='TWD'?fallbackRate:old.rate}:
  {title:'',type:'餐飲',card:'信用卡',date:localDate(),currency:'CAD',amount:0,rate:fallbackRate,payer:V7.memberId(),shares:{},note:'',fileIds:[]};
 const selected=old?expenseParticipants(old.shares):M.members;
 // Keep Sheet participants and exact cents when editing only the description.
 const equalShares=M.shares(M.expenseCents(old||d),selected);
 const equal=!old||selected.every(member=>d.shares[member]===equalShares[member]);
 const body=`<div class="quick-expense">
  <div class="quick-total">
   <div class="quick-money">${selectField('currency','幣別',d.currency,['CAD','TWD'])}
    ${textField('amount','消費金額',d.amount||'',{type:'number',required:true,min:0.01,placeholder:'0.00'})}</div>
   <details id="expense-rate" class="quick-details" ${d.rate?'':'open'}>
    <summary><strong id="expense-converted"></strong><span id="expense-rate-label"></span></summary>
    ${textField('rate','交易匯率（1 CAD 換算台幣）',d.rate,{type:'number',min:0.0001,step:'any'})}
    <small id="expense-rate-source"></small>
   </details>
  </div>
  ${textField('title','消費項目',d.title,{required:true})}
  <fieldset class="quick-payer"><legend class="field-label">付款人</legend>
   <input type="hidden" name="payer" id="vf-payer" value="${esc(d.payer)}">
   <div>${M.members.map(m=>`<button type="button" data-payer="${m}" aria-pressed="${m===d.payer}">${memberAvatarHtml(m)}<span>${esc(mLabel(m))}</span></button>`).join('')}</div>
  </fieldset>
  <div class="quick-dates">${selectField('splitMode','分攤方式',equal?'equal':'custom',[['equal','平均分攤'],['custom','自訂金額']])}
   ${textField('date','消費日期',d.date,{type:'date',required:true})}</div>
  <details id="expense-people" class="quick-details quick-fold" ${equal&&selected.length===M.members.length?'':'open'}>
   <summary><span>分攤對象</span><strong id="expense-who"></strong></summary>
   <div id="expense-shares" class="v7-split">${M.members.map(m=>`<div><label class="v7-check"><input type="checkbox" name="who" value="${m}" ${selected.includes(m)?'checked':''}>${esc(mLabel(m))}</label>
    <input aria-label="${esc(mLabel(m))} 分攤台幣" class="field-input split-amount" name="share-${m}" type="number" inputmode="decimal" min="0" step="0.01" value="${(d.shares[m]||0)/100}"><small data-share="${m}"></small></div>`).join('')}</div>
   <div id="expense-balance" class="v7-note"></div>
  </details>
  <details class="quick-details quick-fold" id="expense-more" ${old?'open':''}>
   <summary><span>更多資訊</span><strong id="expense-context"></strong></summary>
   ${row2(selectField('type','類型',d.type,[...new Set(['餐飲','交通','住宿','機票','體驗','購物','保險','其他',d.type])]),textField('card','付款方式',d.card))}
   ${textField('note','備註',d.note,{area:true})}
  </details>
  <div class="quick-file">
   <input id="vf-receipt" type="file" name="receipt" accept="image/jpeg,image/png,image/webp" aria-label="附加收據">
   <label for="vf-receipt">＋ 附加收據</label>
   <span id="receipt-name">圖片上限 8 MB</span><button type="button" id="receipt-clear" hidden>移除</button>
  </div>
  ${deleteButton('expenses',old)}
 </div>`;
 const form=editor(old?'編輯消費':'快速記帳',body,async data=>{
  const currency=getv(data,'currency'),amount=getn(data,'amount'),rate=currency==='TWD'?1:getn(data,'rate'),total=Math.round(amount*rate*100);
  const {who,shares}=expenseSplit(data,total);
  if(!(rate>0)){$v('expense-rate').open=true;throw Error('請填寫交易匯率')}
  if(!who.length||Object.values(shares).reduce((s,v)=>s+v,0)!==total){
   $v('expense-people').open=true;throw Error('請確認分攤對象和金額');
  }
  const unchanged=old&&M.members.every(m=>(old.shares[m]??0)===(shares[m]??0));
  const savedShares=unchanged?old.shares:Object.fromEntries(expenseParticipants(shares).map(m=>[m,shares[m]]));
  const patch={title:getv(data,'title'),type:getv(data,'type'),card:getv(data,'card'),date:getv(data,'date'),currency,amount,rate,payer:getv(data,'payer'),shares:savedShares,note:getv(data,'note'),fileIds:d.fileIds};
  const change=editRec('expenses',old,patch,old?.id||newId('expense')),file=data.get('receipt');
  await V7.saveAttachment(change,file?.name?file:null);
 },'儲存消費');
 if(!form)return;
 function expenseSplit(data,total){
  const who=data.getAll('who'),custom=data.get('splitMode')==='custom';
  const shares=custom?Object.fromEntries(who.map(m=>[m,Math.round(getn(data,'share-'+m)*100)])):M.shares(total,who);
  return {who,custom,shares};
 }
 function update(event){
  const fields=form.elements,cad=fields.currency.value==='CAD';
  fields.rate.disabled=!cad;
  $v('expense-rate').hidden=!cad;
  const rate=Number(fields.rate.value);
  if(cad&&!rate)$v('expense-rate').open=true;
  const source=old&&old.currency==='CAD'?'原交易匯率':V7.meta()?.cadTwdRateStale||!CAApi.online?'體驗 E2 · 上次匯率':'體驗 E2';
  $v('expense-rate-source').textContent=!cad?'台幣直接記帳':!rate?'請輸入交易匯率':(rate===Number(d.rate)?source:'手動輸入')+' · 儲存後固定本筆匯率';
  $v('expense-rate-label').textContent=!rate?'輸入匯率':'匯率 '+rate;
  for(const person of form.querySelectorAll('[name="who"]')){
   const field=fields['share-'+person.value];
   field.hidden=fields.splitMode.value!=='custom';
   field.disabled=field.hidden||!person.checked;
  }
  const data=new FormData(form),total=Math.round(getn(data,'amount')*(cad?rate:1)*100);
  const {who,custom,shares}=expenseSplit(data,total);
  if(event?.target===fields.splitMode&&custom)$v('expense-people').open=true;
  $v('expense-converted').textContent=cad&&!rate?'台幣待換算':'NT$ '+money(total/100);
  for(const m of M.members)form.querySelector('[data-share="'+m+'"]').textContent=who.includes(m)?'NT$ '+money((shares[m]||0)/100):'不參與分攤';
  const sum=Object.values(shares).reduce((a,b)=>a+b,0);
  $v('expense-balance').textContent=cad&&!rate?'請補上匯率':!who.length?'請選擇分攤對象':sum===total?'分攤金額已平衡':(sum>total?'已超出 NT$ ':'尚差 NT$ ')+money(Math.abs(total-sum)/100)+'，請確認分攤對象及金額';
  const invalid=!who.length||sum!==total;
  $v('expense-who').textContent=invalid?'請確認分攤':who.length===M.members.length?'全員 · '+who.length+' 人':who.map(mLabel).join('、');
  $v('expense-who').classList.toggle('unbalanced',invalid);
  $v('expense-context').textContent=[fields.type.value,fields.card.value].filter(Boolean).join(' · ');
  $v('receipt-name').textContent=fields.receipt.files[0]?.name||'圖片上限 8 MB';
  $v('receipt-clear').hidden=!fields.receipt.files.length;
 }
 form.querySelectorAll('[data-payer]').forEach(button=>button.addEventListener('click',()=>{
  form.elements.payer.value=button.dataset.payer;
  form.querySelectorAll('[data-payer]').forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
 }));
 form.elements.amount.inputMode='decimal';
 form.elements.rate.inputMode='decimal';
 $v('receipt-clear').onclick=()=>{form.elements.receipt.value='';update()};
 form.oninput=update;
 update();
}
function showSettlement(){
 const totals=M.totals(V7.data()),history=active('transfers').sort((a,b)=>b.date.localeCompare(a.date));
 const person=m=>`<span class="settle-person">${memberAvatarHtml(m)}<span>${esc(mLabel(m))}</span></span>`;
 const transferRow=(t,saved)=>`<div class="v7-set-row">
  <span><span class="settle-pair">${person(t.from)} <span aria-label="轉給">→</span> ${person(t.to)}</span>
  <small>${saved?esc(t.date)+' · ':''}NT$ ${money(t.amount/100)}</small></span>
  ${[t.from,t.to].includes(V7.memberId())?saved?`<button type="button" class="del-btn" onclick="removeTransfer('${t.id}')">移除</button>`:
   `<button type="button" class="mini-btn" onclick="recordTransfer('${t.from}','${t.to}',${t.amount})">記錄已轉帳</button>`:''}
 </div>`;
 editor('旅費分帳與結算',`<div class="settlement">
  <div class="v7-note">只記錄已完成的轉帳，並更新每人的應收與應付金額。</div>
  <div class="v7-set-group">${M.members.map(m=>{
   const {spent,settle}=totals.s[m];
   return `<div class="v7-set-row"><span>${person(m)}<small>個人花費 NT$ ${money(spent/100)}</small></span>
    <b class="${settle>0?'settle-pos':settle<0?'settle-neg':'settle-zero'}">${settle?(settle>0?'應收':'應付')+' NT$ '+money(Math.abs(settle)/100):'已結清'}</b></div>`;
  }).join('')}</div>
  <h3 class="modal-title">建議轉帳</h3>${totals.transfers.map(t=>transferRow(t,false)).join('')||'<div class="v7-note">全部已結清</div>'}
  <details class="quick-details quick-fold" ${$v('settle-history')?.open?'open':''} id="settle-history"><summary>已記錄轉帳（${history.length}）</summary>
   ${history.map(t=>transferRow(t,true)).join('')||'<div class="v7-note">尚未記錄轉帳</div>'}
  </details></div>`);
}
function recordTransfer(from,to,amount){
 const latest=M.totals(V7.data()).transfers.find(t=>t.from===from&&t.to===to&&t.amount===amount);
 if(!latest){showToast('結算資料已更新，請重新確認');return}
 if(!confirm('確認「'+mLabel(from)+'」已轉帳 NT$ '+money(amount/100)+' 給「'+mLabel(to)+'」？只會新增紀錄，不會發送款項。'))return;
 doEdits([editRec('transfers',null,{from,to,amount,note:'依結算建議記錄',date:localDate()})],showSettlement);
}
function removeTransfer(id){
 const t=rec('transfers',id);
 if(t&&!t.deleted&&confirm('移除「'+mLabel(t.from)+'」轉給「'+mLabel(t.to)+'」NT$ '+money(t.amount/100)+' 的紀錄，並重新計算結算？'))doEdits([removeRec('transfers',t)],showSettlement);
}
function attachmentStatus(kind,id){
 const job=V7.pendingAttachment(kind,id);
 if(!job)return '';
 const label={waiting:'等待上傳',uploading:'上傳中',failed:'上傳失敗',retry:'等待重試'}[job.state];
 const button=(key,title)=>`<button type="button" class="mini-btn" onclick="event.stopPropagation();V7.pendingAction('${escAttr(job.opId)}','${key}')">${title}</button>`;
 const retry=job.state==='failed'||job.state==='retry';
 return `<div class="attachment-status" data-upload-state="${job.state}" onclick="event.stopPropagation()">
  <div role="status"><b>${kind==='tickets'?'憑證':'收據'}${label}</b><small>${esc(job.message||job.name)}</small></div>
  ${retry?`<div>${button('retry','重試')}${job.canCancel?button('discard','取消上傳'):''}</div>`:''}
 </div>`;
}
function manageFiles(kind,id){const r=rec(kind,id);if(!r||r.deleted)return;const ids=kind==='expenses'?r.fileIds:[r.fileId].filter(Boolean);if(kind==='wardrobe'&&r.owner!==V7.memberId())return;editor(kindLabel(kind)+'附件',`<div class="v7-note">${esc(r.title||r.name)} · 原檔保存於旅行共用 Drive。離線副本由本機管理。</div>${ids.map(fileId=>{const f=rec('files',fileId);return f?`<div class="v7-attach-row"><strong>${esc(f.name)}</strong><small>${money(f.size/1024)} KB · ${V7.fileSaved(fileId)?'已離線保存':'未保存'}</small><div class="sheet-action-row"><button type="button" class="ticket-btn" onclick="V7.previewFile('${fileId}','${escAttr(r.title||r.name)}')">預覽</button><button type="button" class="ticket-btn" onclick="toggleManagedFile('${kind}','${id}','${fileId}')">${V7.fileSaved(fileId)?'移除離線':fileDownloadIcon+'離線保存'}</button></div><button type="button" class="del-btn" onclick="detachFile('${kind}','${id}','${fileId}')">解除附件</button></div>`:''}).join('')||'<div class="v7-note">尚未上傳附件</div>'}${kind==='wardrobe'&&r.image?`<img class="v7-wardrobe-large" src="${esc(r.image)}" alt="原有圖片">`:''}<label class="field-label" for="vf-file">${kind==='tickets'?'PDF 或圖片':'圖片'}（單檔 8 MB）</label><input id="vf-file" class="field-input" type="file" accept="${kind==='tickets'?'application/pdf,':''}image/jpeg,image/png,image/webp" onchange="uploadManagedFile('${kind}','${id}',this)"><small>選檔後會在背景上傳，離線時先存到本機。${kind!=='expenses'?'新檔會取代目前附件。':''}</small>`)}
async function toggleManagedFile(k,id,file){
 const serial=editorSerial;
 await V7.toggleFile(file);
 if(serial===editorSerial&&V7.isMember())manageFiles(k,id);
}
async function uploadManagedFile(k,id,el){
 const file=el.files?.[0],serial=editorSerial;
 if(!file||el.disabled)return;
 el.disabled=true;
 try{
  await V7.upload(k,id,file);
  if(serial===editorSerial&&el.isConnected){closeEditor();V7.refreshViews()}
 }catch(e){
  if(serial===editorSerial&&el.isConnected){el.value='';el.disabled=false;$v('v7-editor-error').textContent=e.message}
  else if(V7.isMember())showToast(e.message);
 }
}
function detachFile(k,id,file){
 const r=rec(k,id),serial=editorSerial;
 if(V7.pendingAttachment(k,id)){showToast('請先完成或取消這筆附件上傳，再解除原檔。');return}
 if(!r||r.deleted||(k==='expenses'?!r.fileIds.includes(file):r.fileId!==file)){
  showToast('附件已更新，請重新開啟確認。');return;
 }
 if(!confirm('解除此附件關聯？不會刪除 Drive 原檔。'))return;
 doEdits([editRec(k,r,k==='expenses'?{fileIds:r.fileIds.filter(x=>x!==file)}:{fileId:''})],()=>{if(serial===editorSerial)manageFiles(k,id)});
}
function deleteTicket(id){askRemove('tickets',id)}
// Legacy dialogs are not used in V7; no direct google.script.run calls.
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($v('v7-editor')?.classList.contains('open'))requestCloseEditor();else if($v('v7-detail')?.classList.contains('open'))V7.closeDetail();else if($v('v7-settings')?.classList.contains('open'))V7.settingsBackOrClose()}});
