/* V7 feature layer. All writes go through validated versioned operations. */
const $v=id=>document.getElementById(id), M=CA_MODEL;
const active=k=>!V7.sharedRead&&V7.isMember()?M.active(V7.data(),k):[];
const rec=(k,id)=>!V7.sharedRead&&V7.isMember()?M.get(V7.data(),k,id):null;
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
let editorSerial=0,editorAction=null;
function closeEditor(){editorSerial++;editorAction=null;const el=$v('v7-editor');el?.classList.remove('open');if($v('v7-editor-form')){$v('v7-editor-form').oninput=null;$v('v7-editor-form').onsubmit=null;$v('v7-editor-form').replaceChildren();}$v('v7-editor-error').textContent='';document.body.style.overflow=''}
function editor(title,body,save=null,actionLabel='儲存',after=null){if(V7.sharedRead||!V7.isMember())return;closeEditor();V7.closeDetail();const serial=editorSerial;editorAction=save;$v('v7-editor-title').textContent=title;$v('v7-editor-form').innerHTML=body;$v('v7-editor-save').hidden=!save;$v('v7-editor-save').textContent=actionLabel;$v('v7-editor-save').classList.remove('cancel-confirm');$v('v7-editor-error').textContent='';$v('v7-editor').classList.add('open');document.body.style.overflow='hidden';const form=$v('v7-editor-form');form.onsubmit=async e=>{e.preventDefault();if(!editorAction||V7.busy||serial!==editorSerial)return;const button=$v('v7-editor-save');button.disabled=true;$v('v7-editor-error').textContent='';try{const result=await save(new FormData(form),form);if(serial===editorSerial){closeEditor();if(after)after(result)}}catch(err){if(serial===editorSerial)$v('v7-editor-error').textContent=err.message||String(err);else showToast(err.message)}finally{button.disabled=false}};return form}
async function doEdits(edits,after){try{await V7.submit(edits);after?.()}catch(e){showToast(e.message)}}
function askRemove(kind,id){const r=rec(kind,id);if(!r||r.deleted||!confirm('確定刪除這筆紀錄？可從近期動態安全撤銷。'))return;doEdits([removeRec(kind,r)],closeEditor)}
const deleteButton=(kind,r)=>r?`<button type="button" class="sheet-btn-danger" onclick="askRemove('${kind}','${r.id}')">刪除${kindLabel(kind)}</button>`:'';
function zoneFor(d){const main=DAY_REGION_MAP[d]?.main;return main==='flight'&&d==='Day13'?'Asia/Taipei':['banff','calgary','yellowknife'].includes(main)?'America/Edmonton':'America/Vancouver'}
function localDate(zone='Asia/Taipei',now=new Date()){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:effectiveTravelZone(zone,now),year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')}
function todayDay(now=new Date()){return Object.keys(DAY_REGION_MAP).find(d=>fixedItineraryDate(d)===localDate(zoneFor(d),now))||''}
function goToday(){const d=todayDay();if(d){selectCalendarDay(d);renderClocks();document.querySelector('.day-board')?.scrollIntoView({behavior:'smooth',block:'start'})}else{const keys=Object.keys(DAY_REGION_MAP);selectCalendarDay(localDate('America/Vancouver')<tripStart?keys[0]:keys.at(-1));renderClocks();showToast('目前不在旅遊日期內，已定位至旅程邊界')}}
const travelClockFormat = zone => new Intl.DateTimeFormat('zh-TW-u-ca-gregory-nu-latn', {
 timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit', weekday:'short',
 hour:'2-digit', minute:'2-digit', hourCycle:'h23'
});
const vancouverClock = travelClockFormat('America/Vancouver');
const taiwanClock = travelClockFormat('Asia/Taipei');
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
 const cell=(city,formatter)=>{
  const parts=Object.fromEntries(formatter.formatToParts(now).map(part=>[part.type,part.value]));
  const time=`${parts.hour}:${parts.minute}`, date=`${parts.year}-${parts.month}-${parts.day}`;
  return `<div class="v7-clock-cell"><div class="v7-clock-copy"><span class="v7-clock-place">${city}</span>
   <small class="v7-clock-date"><span>${parts.month}/${parts.day}</span> <span>${parts.weekday}</span></small></div>
   <strong><time datetime="${date}T${time}">${time}</time></strong></div>`;
 };
 const pacific=effectiveTravelZone('America/Vancouver',now)===permanentPacificZone ? permanentPacificClock : vancouverClock;
 el.innerHTML=`<svg class="v7-clock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`+
  cell('溫哥華',pacific)+cell('台灣',taiwanClock);
}
// The current badge is derived from local travel time; no writes or network calls.
function autoCurrentPlan(day,now=new Date(),plans=plannerMap[day]||[]){
 const date=fixedItineraryDate(day);if(!date)return '';
 const minute=t=>{const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(t||'');return m?+m[1]*60+ +m[2]:null};
 const local=new Map();const scheduled=plans.filter(p=>p.state!=='cancelled'&&minute(p.start)!==null).map(p=>{
  const zone=p.timezone||zoneFor(day);if(!local.has(zone)){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:effectiveTravelZone(zone,now),hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);local.set(zone,{date:localDate(zone,now),minute:Number(parts.find(x=>x.type==='hour').value)*60+Number(parts.find(x=>x.type==='minute').value)})}
  const l=local.get(zone),start=minute(p.start),end=minute(p.end);return {p,zone,l,start,end,delta:start-l.minute};
 }).filter(x=>x.l.date===date);
 const live=scheduled.filter(x=>{if(x.p.state!=='pending'||x.delta>0)return false;const next=scheduled.filter(y=>y.zone===x.zone&&y.start>x.start).sort((a,b)=>a.start-b.start)[0];const end=x.end??next?.start??1440;return x.l.minute<end});
 live.sort((a,b)=>b.delta-a.delta||a.p.order-b.p.order||a.p.id.localeCompare(b.p.id));return live[0]?.p.id||'';
}
function refreshCurrentPlan(now=new Date()){if(!V7.isMember()||currentTab!=='itinerary')return;const id=autoCurrentPlan(selectedDayKey,now);document.querySelectorAll('.it-card[data-plan-id]').forEach(card=>{const badge=card.querySelector('.plan-auto-current'),on=!!badge&&card.dataset.planId===id;card.classList.toggle('plan-current',on);if(badge)badge.hidden=!on})}
function refreshTravelTime(){renderClocks();refreshCurrentPlan()}
setInterval(refreshTravelTime,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshTravelTime()});window.addEventListener('pageshow',refreshTravelTime);
function selectCalendarDay(dayKey){if(V7.sharedRead && (!V7.isMember() || !Object.hasOwn(DAY_REGION_MAP,dayKey)))return;selectedDayKey=dayKey;renderItinerary();renderClocks()}
function v7ClearViews(){if(planDrag)finishPlanDrag(null,true);closeEditor();for(const k of Object.keys(cache))delete cache[k];plannerMap={};document.querySelectorAll('.modal-backdrop,.sheet-backdrop').forEach(el=>el.classList.remove('open'));for(const id of ['app','top-panel','filters','member-pills','global-user-name','global-user-avatar','v7-settings-body','v7-detail-body','toast','v7-status','v7-public-content'])$v(id)?.replaceChildren();$v('toast')?.classList.remove('show');document.body.style.overflow=''}
function updateTripIdentity(meta,member){MEMBERS=meta.members.map(x=>x.label);MEMBER_AVATARS=Object.fromEntries(meta.members.map(x=>[x.label,V7.avatarSrc(x)]));DAY_REGION_MAP=meta.days||{};tripStart=meta.startDate;currentUser=member.label;hasPickedIdentity=true;}
function v7Activate(meta,member,keepTab=false){v7ClearViews();updateTripIdentity(meta,member);if(!keepTab){currentTab='itinerary';selectedDayKey=todayDay()||(localDate('Asia/Taipei')>fixedItineraryDate('Day13')?'Day13':'Day1')}document.querySelector('.brand-copy span').textContent=V7.sharedRead?'行程與消費 · 唯讀':'四人旅行管理';$v('wardrobe-bar').style.display=currentTab==='wardrobe'?'flex':'none';updatePageChrome();renderMemberPills();refreshModelViews()}
function refreshModelViews(){if(!V7.isMember())return;
 if(V7.sharedRead){CASharedRead.project(V7.sharedSnapshot());renderCurrentTab();renderClocks();return}
 const m=V7.data();plannerMap=Object.fromEntries(Object.keys(DAY_REGION_MAP).map(d=>[d,active('plans').filter(p=>p.day===d).sort((a,b)=>['早','午','晚'].indexOf(a.slot)-['早','午','晚'].indexOf(b.slot)||a.order-b.order||a.id.localeCompare(b.id)).map(p=>({...p,editor:mLabel(p.editor)==='—'?p.editor||'':mLabel(p.editor)}))]));cache.itinerary=parseItinerary(V7.itinerary());for(const k of ['exp','food','hotel'])cache[k]={items:active(k).map((r,i)=>({...r,rowIndex:i+1,regionShort:r.region,region:'📍 區域：'+r.region}))};cache.todo={items:active('todo').map((r,i)=>({...r,rowIndex:i+1,ownerId:r.owner,owner:r.owner?mLabel(r.owner):'',linkText:'開啟連結'}))};cache.wardrobe=active('wardrobe').map(r=>({...r,owner:mLabel(r.owner),borrowers:r.borrowers.map(mLabel)}));cache.tickets=active('tickets').map(r=>({...r,uploader:mLabel(r.uploader),offlineFile:!!r.fileId,fileSize:rec('files',r.fileId)?.size||0,fileRevision:rec('files',r.fileId)?.fileRevision||''}));const stats=M.totals(m);cache.expenses={memberStats:Object.fromEntries(M.members.map(id=>[mLabel(id),{spent:stats.s[id].spent/100,settle:stats.s[id].settle/100}])),items:active('expenses').map((r,i)=>({...r,rowIndex:i+1,cad:r.currency==='CAD'?r.amount:0,twd:M.expenseCents(r)/100,payer:mLabel(r.payer),split:Object.keys(r.shares).map(mLabel).join('、'),attachments:r.fileIds}))};renderCurrentTab();renderClocks()}
function loadTab(){refreshModelViews()}
function navigateTo(address){if(!String(address||'').trim()){showToast('尚未設定地址');return}window.open('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address),'_blank','noopener,noreferrer')}
function scheduledDays(id){return [...new Set(active('plans').filter(x=>x.sourceId===id).map(x=>x.day))].sort((a,b)=>Number(a.slice(3))-Number(b.slice(3))).map(d=>d+' '+DAY_REGION_MAP[d]?.dateShort).join(' · ')}
function ticketDays(id){return [...new Set(active('plans').filter(x=>x.ticketIds.includes(id)).map(x=>x.day))].join('、')}
function isOverdue(item){return !item.done&&/^\d{4}-\d\d-\d\d$/.test(item.due)&&item.due<localDate('Asia/Taipei')}
function planDefaults(day,slot){return {day,slot,title:'',meta:'',source:'自訂',sourceId:'',address:'',start:'',end:'',timezone:'',state:'pending',reason:'',ticketIds:[],order:Math.max(-1,...active('plans').filter(p=>p.day===day&&p.slot===slot).map(p=>p.order))+1}}
function openAddSheet(slot){editPlan(null,{day:selectedDayKey,slot})}
function openEditSheet(day,idx){const p=plannerMap[day]?.[idx];if(p)editPlan(p.id)}
function editPlan(id,preset={},copy=false){
 const old=id?rec('plans',id):null;
 const d={...planDefaults(preset.day||selectedDayKey,preset.slot||'早'),...(old?M.fields('plans',old):{}),...preset};
 if(copy){d.state='pending';d.reason=''}
 const sources=['exp','food','hotel'].flatMap(k=>active(k).map(r=>({id:r.id,label:kindLabel(k)+' · '+r.region+' · '+r.name+(r.checked?'（已加入）':'')})));
 const selected=sources.find(x=>x.id===d.sourceId);
 const picker=`<div class="v7-field plan-source-field"><input type="hidden" name="sourceId" value="${esc(d.sourceId)}"><button type="button" class="sheet-btn-sec plan-source-toggle" aria-expanded="false" aria-controls="plan-source-menu"><span>從規劃項目帶入</span><span aria-hidden="true">⌄</span></button><small class="plan-source-label">${selected?'已綁定：'+esc(selected.label):'預設手動輸入'}</small><div id="plan-source-menu" class="plan-source-menu" hidden><button type="button" data-source="">手動輸入（保留已填內容）</button>${sources.map(x=>`<button type="button" data-source="${esc(x.id)}">${esc(x.label)}</button>`).join('')||'<small>目前沒有規劃項目</small>'}</div></div>`;
 const title=copy?'複製行程':old?'編輯行程':'新增行程';
 const html=textField('title','行程名稱',d.title,{required:true})+picker+row2(selectField('day','日期',d.day,dayOpts()),selectField('slot','主要時段',d.slot,[['早','早上'],['午','下午'],['晚','晚上']]))+row2(textField('start','開始時間',d.start,{type:'time'}),textField('end','結束時間',d.end,{type:'time'}))+selectField('timezone','行程時間使用的時區',d.timezone,[['','依所屬地區'],['America/Vancouver','溫哥華'],['America/Edmonton','班夫／卡加利／黃刀'],['Asia/Taipei','台灣']])+textField('address','地址／導航目的地',d.address)+textField('meta','詳細備註',d.meta,{area:true})+multiField('ticketIds','綁定憑證',ticketOpts(),d.ticketIds)+(d.state==='cancelled'?`<div class="v7-note">已取消 · ${esc(d.reason)}（可於行程卡片恢復）</div>`:d.state==='done'?'<div class="v7-note">✓ 已完成（可於行程卡片切換）</div>':'')+(!copy&&old?`<div class="sheet-action-row"><button type="button" class="sheet-btn-sec" onclick="movePlan('${old.id}',-1)">↑ 往前</button><button type="button" class="sheet-btn-sec" onclick="movePlan('${old.id}',1)">↓ 往後</button></div><button type="button" class="sheet-btn-sec" onclick="editPlan('${old.id}',{},true)">複製此行程</button>`+deleteButton('plans',old):'');
 const form=editor(title,html,async f=>{
  const day=getv(f,'day'),slot=getv(f,'slot'),src=getv(f,'sourceId'),sKind=['exp','food','hotel'].find(k=>rec(k,src));
  const r={...d,day,slot,title:getv(f,'title'),meta:getv(f,'meta'),source:src?kindLabel(sKind):old?.sourceId?'自訂':d.source,sourceId:src,address:getv(f,'address'),start:getv(f,'start'),end:getv(f,'end'),timezone:getv(f,'timezone'),state:d.state,reason:d.state==='cancelled'?d.reason:'',ticketIds:f.getAll('ticketIds')};
  if(copy||!old||day!==old.day||slot!==old.slot)r.order=planDefaults(day,slot).order;
  const target=copy||!old?newId('plan'):old.id;
  const edits=[editRec('plans',copy?null:old,r,target)];selectedDayKey=day;await V7.submit(edits)
 },'儲存行程');
 if(!form)return;
 const toggle=form.querySelector('.plan-source-toggle'),menu=form.querySelector('.plan-source-menu'),label=form.querySelector('.plan-source-label');
 const show=open=>{menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open))};
 toggle.addEventListener('click',()=>show(menu.hidden));
 menu.addEventListener('click',e=>{const btn=e.target.closest('[data-source]');if(!btn)return;const src=btn.dataset.source;const k=['exp','food','hotel'].find(k=>rec(k,src));if(k){const x=rec(k,src);form.elements.title.value=x.name;form.elements.address.value=x.address||'';form.elements.meta.value=[x.time,x.note].filter(Boolean).join('\n');label.textContent='已綁定：'+(sources.find(y=>y.id===src)?.label||x.name)}else{label.textContent='手動輸入'}form.elements.sourceId.value=src;show(false);toggle.focus()});
}
function quickPlanStatus(id){const r=rec('plans',id);if(!r||r.state==='cancelled')return;doEdits([editRec('plans',r,{state:r.state==='done'?'pending':'done',reason:''})])}
function cancelPlan(id){const r=rec('plans',id);if(!r||r.state==='cancelled')return;editor('取消行程',`<div class="plan-cancel-context"><strong>${esc(r.title)}</strong><small>${esc(fixedItineraryDate(r.day))}${r.start?' · '+esc(r.start):''}</small></div>`+textField('reason','取消理由','',{area:true,required:true,placeholder:'例如：天候不佳'}),async f=>{const reason=getv(f,'reason');if(!reason)throw Error('請輸入取消理由');if(reason.length>500)throw Error('取消理由最多 500 字');await V7.submit([editRec('plans',r,{state:'cancelled',reason})])},'確認取消行程');const input=$v('vf-reason');if(input){input.maxLength=500;input.placeholder='例如：天候不佳、臨時更改行程'}$v('v7-editor-save')?.classList.add('cancel-confirm')}
function restorePlan(id){const r=rec('plans',id);if(!r||r.state!=='cancelled'||!confirm('恢復為未開始的行程？'))return;doEdits([editRec('plans',r,{state:'pending',reason:''})])}
function movePlan(id,delta){const r=rec('plans',id);if(!r)return;const list=plannerMap[r.day].filter(p=>p.slot===r.slot);const i=list.findIndex(p=>p.id===id),j=i+delta;if(j<0||j>=list.length)return;[list[i],list[j]]=[list[j],list[i]];if(list.some((p,n)=>n>0&&p.start&&list[n-1].start&&p.start<list[n-1].start)&&!confirm('排序與詳細時間可能不一致；保留原時間並使用手動排序？'))return;doEdits(list.map((p,n)=>editRec('plans',rec('plans',p.id),{order:n})),closeEditor)}
function applyPlanDrop(d){if(V7.sharedRead)return;const list=plannerMap[d.day]||[],item=list[d.idx];if(!item||!d.target)return;const next=['早','午','晚'].flatMap(slot=>{const entries=list.map((it,idx)=>({it,idx})).filter(x=>x.idx!==d.idx&&x.it.slot===slot);if(slot===d.target.slot){let at=d.target.before===null?entries.length:entries.findIndex(x=>x.idx===d.target.before);if(at<0)at=entries.length;entries.splice(at,0,{it:{...item,slot},idx:d.idx})}return entries.map((x,n)=>({...x.it,order:n}))});if(item.start&&(item.slot!==d.target.slot||next.some((p,i)=>i>0&&p.slot===next[i-1].slot&&p.start&&next[i-1].start&&p.start<next[i-1].start))&&!confirm('此拖曳可能與已設定時間不一致。保留原時間並更新手動排序？'))return;const edits=next.filter(p=>{const old=rec('plans',p.id);return old.slot!==p.slot||old.order!==p.order}).map(p=>editRec('plans',rec('plans',p.id),{slot:p.slot,order:p.order}));if(edits.length)doEdits(edits)}
function editTicket(id){const old=id?rec('tickets',id):null,d=old||{title:'',category:'✈️ 機票',date:'',bookingCode:'',note:'',uploader:V7.memberId(),fileId:'',createdAt:localDate()};editor(old?'編輯憑證':'新增憑證',selectField('category','類別',d.category,['✈️ 機票','🏨 住宿','🚅 交通','🎟️ 門票','🛡️ 保險','📄 其他'])+textField('title','憑證名稱',d.title,{required:true})+textField('date','日期',d.date,{type:'date'})+textField('bookingCode','訂位代號／訂單編號',d.bookingCode)+textField('note','備註／座位',d.note,{area:true})+'<div class="v7-note">保存後可在附件管理上傳 PDF 或圖片，檔案不會公開分享。</div>'+deleteButton('tickets',old),async f=>{const target=old?.id||newId('ticket');await V7.submit([editRec('tickets',old,{...M.fields('tickets',d),category:getv(f,'category'),title:getv(f,'title'),date:getv(f,'date'),bookingCode:getv(f,'bookingCode'),note:getv(f,'note')},target)]);return target},'儲存憑證',target=>manageFiles('tickets',target))}
function bindTicket(id){const r=rec('tickets',id);if(!r)return;const all=active('plans'),opts=all.map(p=>[p.id,p.day+' · '+p.slot+' '+p.title]);editor('綁定行程 · '+r.title,multiField('plans','可選擇多筆行程',opts,all.filter(p=>p.ticketIds.includes(id)).map(p=>p.id)),async f=>{const chosen=f.getAll('plans');const edits=all.filter(p=>p.ticketIds.includes(id)!==chosen.includes(p.id)).map(p=>editRec('plans',p,{ticketIds:chosen.includes(p.id)?[...p.ticketIds,id]:p.ticketIds.filter(x=>x!==id)}));if(edits.length)await V7.submit(edits)},'保存關聯')}
function editTrip(kind,id){if(!['exp','food','hotel'].includes(kind))return;const old=id?rec(kind,id):null,d=old||{name:'',region:'班夫',category:kindLabel(kind),time:'',address:'',feature:'',note:'',cad:0,twd:0,rating:'',images:[],linkUrl:'',checked:false,...(kind==='hotel'?{nights:'',checkIn:'',checkOut:'',checkInTime:'15:00',checkOutTime:'11:00',ticketIds:[]}: {})};let body=textField('name','名稱',d.name,{required:true})+row2(textField('region','地區',d.region,{required:true}),textField('category','類別',d.category,{required:true}))+textField('time','時間／營業時間',d.time)+textField('address','地址',d.address)+textField('feature','推薦特色',d.feature,{area:true})+textField('note','備註',d.note,{area:true})+row2(textField('cad','CAD 預估費用',d.cad,{type:'number'}),textField('twd','TWD 預估費用',d.twd,{type:'number'}))+textField('rating','評分',d.rating)+textField('linkUrl','外部網址',d.linkUrl,{type:'url'})+checkField('checked','已加入規劃',d.checked);if(kind==='hotel')body+=row2(textField('checkIn','入住日期',d.checkIn,{type:'date'}),textField('checkOut','退房日期',d.checkOut,{type:'date'}))+row2(textField('checkInTime','入住時間',d.checkInTime,{type:'time'}),textField('checkOutTime','退房時間',d.checkOutTime,{type:'time'}))+textField('nights','住宿晚數',d.nights,{type:'number',step:'1'})+multiField('ticketIds','住宿憑證',ticketOpts(),d.ticketIds);editor((old?'編輯':'新增')+kindLabel(kind),body+deleteButton(kind,old),async f=>{const patch={...M.fields(kind,d),...Object.fromEntries(['name','region','category','time','address','feature','note','rating','linkUrl'].map(k=>[k,getv(f,k)])),cad:getn(f,'cad'),twd:getn(f,'twd'),checked:f.has('checked')};if(kind==='hotel'){Object.assign(patch,Object.fromEntries(['checkIn','checkOut','checkInTime','checkOutTime','nights'].map(k=>[k,getv(f,k)])),{ticketIds:f.getAll('ticketIds')});if(patch.checkIn&&patch.checkOut)patch.nights=String(Math.round((Date.parse(patch.checkOut)-Date.parse(patch.checkIn))/86400000))}await V7.submit([editRec(kind,old,patch)])})}
function onToggleTrip(idx){const r=cache[currentTab]?.items[idx];if(r)doEdits([editRec(currentTab,rec(currentTab,r.id),{checked:!r.checked})])}
function openTripLightbox(idx){const r=cache[currentTab]?.items[idx];if(r)showTripDetail(currentTab,r.id)}
const VOTE_OPTIONS=[['yes','❤️','想去'],['maybe','🆒','都可以'],['no','💩','不想去']];
function voteCounts(id){const result={yes:0,maybe:0,no:0};for(const v of active('votes'))if(v.target===id&&Object.prototype.hasOwnProperty.call(result,v.choice))result[v.choice]++;return result}
function voteSummary(id){const counts=voteCounts(id);if(!Object.values(counts).some(Boolean))return '';return `<div class="v7-vote-summary" aria-label="${VOTE_OPTIONS.map(([k,e,l])=>l+' '+counts[k]+' 票').join('、')}">${VOTE_OPTIONS.map(([k,e,l])=>`<span class="v7-vote-count" title="${l} ${counts[k]} 票"><span aria-hidden="true">${e}</span><span>${counts[k]}</span></span>`).join('')}</div>`}
function votePanel(kind,id,votes,my){const counts=voteCounts(id);return `<div class="v7-vote-panel"><div class="v7-vote-head"><span class="v7-vote-label">旅伴意願</span><div class="v7-vote-actions">${VOTE_OPTIONS.map(([k,e,l])=>`<button type="button" class="v7-reaction ${my?.choice===k?'active':''}" aria-label="${l}" aria-pressed="${my?.choice===k}" title="${l} · ${counts[k]} 票" onclick="voteTrip('${kind}','${id}','${k}')"><span>${e}</span><b>${counts[k]}</b></button>`).join('')}</div></div><details class="v7-vote-details"><summary>查看各旅伴意願</summary><div class="v7-vote-members">${M.members.map(m=>{const v=VOTE_OPTIONS.find(x=>x[0]===votes.find(y=>y.owner===m)?.choice);return `<span title="${v?v[2]:'未投票'}">${V7.avatarSrc(mLabel(m))?`<img class="v7-inline-avatar" src="${esc(V7.avatarSrc(mLabel(m)))}" alt="" onerror="this.remove()">`:""}${esc(mLabel(m))} ${v?v[1]:'—'}</span>`}).join('')}</div></details></div>`}
function showTripDetail(kind,id){const r=rec(kind,id);if(!r)return;const votes=active('votes').filter(v=>v.target===id);const my=votes.find(v=>v.owner===V7.memberId());const html=`${r.images.length?`<div class="v7-gallery">${r.images.map(src=>`<img src="${esc(src)}" alt="${esc(r.name)}" loading="lazy">`).join('')}</div>`:''}<div class="tags"><span class="tag">${esc(r.region)}</span><span class="tag">${esc(r.category)}</span>${r.rating?`<span class="tag">${esc(r.rating)}</span>`:''}</div><h3 class="modal-title">${esc(r.name)}</h3>${buildMetaHtml(r)}${kind==='hotel'?`<div class="v7-note">入住 ${esc(r.checkIn||'待確認')} ${esc(r.checkInTime)}<br>退房 ${esc(r.checkOut||'待確認')} ${esc(r.checkOutTime)} · ${esc(r.nights||'—')} 晚</div>${r.ticketIds.map(t=>`<button type="button" class="ticket-btn" onclick="V7.previewTicket('${t}')">查看住宿憑證</button>`).join('')}`:''}<div class="price-block">${buildPriceHtml(r)}</div>${r.linkUrl?`<a class="todo-link" href="${esc(r.linkUrl)}" target="_blank" rel="noopener noreferrer">開啟公開資訊 ↗</a>`:''}${r.address?`<button type="button" class="sheet-btn-sec" onclick="navigateTo('${escAttr(r.address)}')">Google Maps 導航 ↗</button>`:''}<div class="v7-note">${esc(scheduledDays(id)||'尚未安排到旅程')}</div>${votePanel(kind,id,votes,my)}<div class="sheet-action-row edit-detail-actions"><button type="button" class="record-edit-btn edit-icon-button" aria-label="編輯資訊" title="編輯資訊" onclick="editTrip('${kind}','${id}')">${EDIT_PENCIL_ICON}</button><button type="button" class="sheet-btn-sec" onclick="toggleTripDetail('${kind}','${id}')">${r.checked?'取消加入':'加入規劃'}</button></div><button type="button" class="submit-btn" onclick="editPlan(null,{sourceId:'${id}',title:'${escAttr(r.name)}',source:'${kindLabel(kind)}',address:'${escAttr(r.address)}',meta:'${escAttr(r.time)}'})">加入指定行程</button>`;editor('詳細資訊',html)}
function voteTrip(kind,id,choice){
 const owner=V7.memberId(),key=id+'-'+owner,old=rec('votes',key);
 const cancel=old&&!old.deleted&&old.choice===choice;
 const edit=V7.edit('votes',key,{target:id,owner,choice},cancel);
 return doEdits([edit],()=>showTripDetail(kind,id));
}
function toggleTripDetail(k,id){const r=rec(k,id);doEdits([editRec(k,r,{checked:!r.checked})],()=>showTripDetail(k,id))}
function onToggleTodo(idx){const r=cache.todo.items[idx];if(r)doEdits([editRec('todo',rec('todo',r.id),{done:!r.done})])}
function editTodo(id){const old=id?rec('todo',id):null,d=old||{title:'',section:'一般待辦',priority:'中',owner:V7.memberId(),due:'',budget:'',note:'',linkUrl:'',done:false};editor(old?'編輯待辦':'新增待辦',textField('title','待辦事項',d.title,{required:true})+textField('section','分類',d.section,{required:true})+row2(selectField('priority','優先度',d.priority,['高','中','低']),selectField('owner','負責人',d.owner,memberOpts(true)))+textField('due','期限（YYYY-MM-DD 或出發前）',d.due)+textField('budget','費用／預算',d.budget)+textField('note','詳細說明',d.note,{area:true})+textField('linkUrl','連結',d.linkUrl,{type:'url'})+checkField('done','已完成',d.done)+deleteButton('todo',old),async f=>{await V7.submit([editRec('todo',old,{...Object.fromEntries(['title','section','priority','owner','due','budget','note','linkUrl'].map(k=>[k,getv(f,k)])),done:f.has('done')})])})}
function openUploadModal(){editWardrobe()}
function editWardrobe(id){const old=id?rec('wardrobe',id):null,d=old||{name:'',owner:V7.memberId(),category:'外套',note:'',borrowers:[],image:'',fileId:'',createdAt:localDate()};if(d.owner!==V7.memberId()){showToast('只有衣物擁有者可編輯');return}editor(old?'編輯衣物':'新增衣物',textField('name','衣物名稱',d.name,{required:true})+selectField('category','衣物類別',d.category,['外套','上衣','下著','洋裝','配件','鞋靴','其他'])+textField('note','尺寸／穿搭備註',d.note,{area:true})+'<div class="v7-note">儲存後可上傳或更換衣物照片。</div>'+deleteButton('wardrobe',old),async f=>{const target=old?.id||newId('wardrobe');await V7.submit([editRec('wardrobe',old,{...M.fields('wardrobe',d),name:getv(f,'name'),category:getv(f,'category'),note:getv(f,'note')},target)]);return target},'儲存衣物',target=>manageFiles('wardrobe',target))}
function onDeleteClothing(id){askRemove('wardrobe',id)}
function onToggleWear(id){const r=rec('wardrobe',id),me=V7.memberId();if(r&&r.owner!==me)doEdits([editRec('wardrobe',r,{borrowers:r.borrowers.includes(me)?r.borrowers.filter(x=>x!==me):[...r.borrowers,me]})])}
function openWardrobeLightbox(id){const r=rec('wardrobe',id);if(!r)return;if(r.fileId){V7.previewFile(r.fileId,r.name);return}editor(r.name,`${r.image?`<img class="v7-wardrobe-large" src="${esc(r.image)}" alt="衣物">`:''}<div class="v7-note">${esc(r.note)}</div>`)}
function renderPacking(){
 const items=active('packing').filter(p=>p.owner===V7.memberId());
 const done=items.filter(p=>p.packed).length;
 $v('top-panel').innerHTML=`<section class="packing-summary" aria-label="打包進度"><div><span>已打包</span><strong>${done} / ${items.length}</strong></div><progress value="${done}" max="${items.length||1}" aria-label="打包進度"></progress></section>`;
 if(!$v('packing-add'))$v('filters').innerHTML='<button type="button" class="upload-cta" id="packing-add" onclick="addPacking()">＋ 新增行李項目</button>';
 const app=$v('app'),focused=app.contains(document.activeElement)?document.activeElement.id:'';
 const rows=items.map(p=>{
  const title=esc(p.title),id=escAttr(p.id);
  return `<li class="packing-row">
   <button type="button" id="pack-check-${id}" class="packing-check" role="checkbox" aria-checked="${p.packed}" aria-labelledby="pack-title-${id}" aria-describedby="pack-category-${id}" onclick="togglePacking('${id}')">
    <span class="packing-mark" aria-hidden="true">${p.packed?'✓':''}</span>
    <span class="packing-item"><span id="pack-title-${id}">${title}</span><small id="pack-category-${id}">${esc(M.packingCategory(p))}</small></span>
   </button>
   <button type="button" id="pack-remove-${id}" class="packing-remove" aria-label="移除${title}" onclick="removePacking('${id}')">移除</button>
  </li>`;
 });
 app.innerHTML=rows.length?`<ul class="packing-list" aria-label="行李項目">${rows.join('')}</ul>`:'<div class="state-box">還沒有行李項目</div>';
 if(focused)($v(focused)||$v('packing-add')).focus({preventScroll:true});
}
function addPacking(){
 const clothes=active('wardrobe').filter(r=>r.owner===V7.memberId()||r.borrowers.includes(V7.memberId()));
 const body=selectField('clothingId','從衣櫥選擇（選填）','',[['','自訂項目'],...clothes.map(x=>[x.id,x.name])])
  +textField('title','名稱','',{required:true})
  +selectField('category','類別','雜物',[...M.packingCategories,['custom','自訂類別']])
  +`<div class="v7-field" id="packing-custom-category" hidden>
     <label class="field-label" for="vf-customCategory">類別名稱</label>
     <input class="field-input" id="vf-customCategory" name="customCategory" maxlength="${M.packingCategoryLimit}" required disabled>
    </div>`;
 const form=editor('新增行李項目',body,async data=>{
  const selected=getv(data,'category');
  const category=selected==='custom'?getv(data,'customCategory'):selected;
  await V7.submit([editRec('packing',null,{title:getv(data,'title'),category,owner:V7.memberId(),packed:false,clothingId:getv(data,'clothingId')})]);
 },'加入行李');
 if(!form)return;
 let categoryChosen=false;
 form.elements.category.addEventListener('change',()=>{
  categoryChosen=true;
  const custom=form.elements.category.value==='custom';
  form.querySelector('#packing-custom-category').hidden=!custom;
  form.elements.customCategory.disabled=!custom;
 });
 form.elements.clothingId.addEventListener('change',event=>{
  const clothing=rec('wardrobe',event.target.value);
  if(clothing)form.elements.title.value=clothing.name;
  if(!categoryChosen)form.elements.category.value=clothing?'衣物':'雜物';
 });
}
function togglePacking(id){const row=rec('packing',id);if(row&&!row.deleted&&row.owner===V7.memberId())doEdits([editRec('packing',row,{packed:!row.packed})])}
function removePacking(id){const row=rec('packing',id);if(row&&!row.deleted&&row.owner===V7.memberId()&&confirm('移除此行李項目？'))doEdits([removeRec('packing',row)])}
function editExpense(id){const old=id?rec('expenses',id):null,d=old||{title:'',type:'餐飲',card:'信用卡',date:localDate(),currency:'CAD',amount:0,rate:23,payer:V7.memberId(),shares:Object.fromEntries(M.members.map(m=>[m,0])),note:'',fileIds:[]};
  const selected = M.members.filter(member => Object.prototype.hasOwnProperty.call(d.shares, member));
  // Older records store the split amounts only. Infer equal mode only if it reproduces every cent.
  const equalShares = M.shares(M.expenseCents(d), selected);
  const equal = !old || selected.every(member => d.shares[member] === equalShares[member]);
  const body=`<div class="v7-amount-box">${row2(selectField('currency','原始幣別',d.currency,['CAD','TWD']),textField('amount','消費金額',d.amount||'',{type:'number',required:true,min:0.01}))}${textField('rate','交易匯率（1 CAD = TWD；手動輸入）',d.rate,{type:'number',min:0.0001,step:'0.0001'})}<div id="expense-converted" class="v7-converted"></div><small>匯率為手動試算，非即時報價，儲存後保留本筆交易匯率。</small></div>`+textField('title','消費項目',d.title,{required:true})+row2(selectField('type','類型',d.type,[...new Set(['餐飲','交通','住宿','機票','體驗','購物','保險','其他',d.type])]),textField('card','付款方式',d.card))+textField('date','消費日期',d.date,{type:'date',required:true})+selectField('payer','付款人',d.payer,memberOpts())+selectField('splitMode','分攤方式',equal?'equal':'custom',[['equal','指定成員均分'],['custom','自訂每人台幣金額']])+`<div id="expense-shares" class="v7-split">${M.members.map(m=>`<div><label class="v7-check"><input type="checkbox" name="who" value="${m}" ${selected.includes(m)?'checked':''}>${esc(mLabel(m))}</label><input aria-label="${esc(mLabel(m))} 分攤台幣" class="field-input split-amount" name="share-${m}" type="number" min="0" step="0.01" value="${(d.shares[m]||0)/100}"><small data-share="${m}"></small></div>`).join('')}</div><div id="expense-balance" class="v7-note"></div>`+textField('note','備註',d.note,{area:true})+'<label class="field-label" for="vf-receipt">收據（選填，需連線上傳）</label><input id="vf-receipt" type="file" name="receipt" accept="image/jpeg,image/png,image/webp" class="field-input">'+deleteButton('expenses',old);const f=editor(old?'編輯消費':'快速記帳',body,async f=>{const currency=getv(f,'currency'),amount=getn(f,'amount'),rate=currency==='TWD'?1:getn(f,'rate'),total=Math.round(amount*rate*100),who=f.getAll('who');const shares=getv(f,'splitMode')==='equal'?M.shares(total,who):Object.fromEntries(who.map(m=>[m,Math.round(getn(f,'share-'+m)*100)]));const patch={title:getv(f,'title'),type:getv(f,'type'),card:getv(f,'card'),date:getv(f,'date'),currency,amount,rate,payer:getv(f,'payer'),shares,note:getv(f,'note'),fileIds:d.fileIds};const target=old?.id||newId('expense'),file=f.get('receipt');if(file?.size&&!CAApi.online)throw Error('離線時請先儲存文字記帳，連線後再上傳收據');await V7.submit([editRec('expenses',old,patch,target)]);if(file?.size){try{await V7.upload('expenses',target,file)}catch(e){showToast('消費已保留；附件未上傳：'+e.message)}}},'儲存消費');function update(){
    if (!f) return;
    const cad = f.elements.currency.value === 'CAD';
    f.elements.rate.disabled = !cad;
    for (const person of f.querySelectorAll('[name="who"]')) {
      f.elements['share-' + person.value].disabled = !person.checked;
    }
    const fd = new FormData(f);
    const total=Math.round(getn(fd,'amount')*(cad?getn(fd,'rate'):1)*100),who=fd.getAll('who'),custom=fd.get('splitMode')==='custom',shares=custom?Object.fromEntries(who.map(m=>[m,Math.round(getn(fd,'share-'+m)*100)])):M.shares(total,who);$v('expense-converted').textContent='NT$ '+money(total/100);for(const m of M.members){f.elements['share-'+m].hidden=!custom;f.querySelector('[data-share="'+m+'"]').textContent=who.includes(m)?'NT$ '+money((shares[m]||0)/100):'不參與分攤'}const sum=Object.values(shares).reduce((a,b)=>a+b,0);$v('expense-balance').textContent=sum===total&&who.length?'分攤金額已平衡':'尚差 NT$ '+money((total-sum)/100)+'，請確認分攤對象及金額'}if(f)f.oninput=update;update()}
function showSettlement(){if(V7.sharedRead)return CASharedRead.settlement();const s=M.totals(V7.data());editor('旅費分帳與結算',`<div class="v7-note">依此測試版的逐筆分攤金額計算，已記錄轉帳將調整剩餘應收應付。不是銀行實際轉帳。</div><div class="v7-set-group">${M.members.map(m=>`<div class="v7-set-row"><span>${esc(mLabel(m))}<small>個人花費 NT$ ${money(s.s[m].spent/100)}</small></span><b>${s.s[m].settle>=0?'應收':'應付'} NT$ ${money(Math.abs(s.s[m].settle)/100)}</b></div>`).join('')}</div><h3 class="modal-title">建議轉帳</h3>${s.transfers.map(t=>`<div class="v7-set-row"><span>${esc(mLabel(t.from))} → ${esc(mLabel(t.to))}<small>NT$ ${money(t.amount/100)}</small></span>${[t.from,t.to].includes(V7.memberId())?`<button type="button" class="mini-btn" onclick="recordTransfer('${t.from}','${t.to}',${t.amount})">記錄已轉帳</button>`:''}</div>`).join('')||'<div class="v7-note">全部已結清</div>'}<h3 class="modal-title">已記錄轉帳</h3>${active('transfers').map(t=>`<div class="v7-set-row"><span>${esc(mLabel(t.from))} → ${esc(mLabel(t.to))}<small>${esc(t.date)} · NT$ ${money(t.amount/100)}</small></span>${[t.from,t.to].includes(V7.memberId())?`<button type="button" class="del-btn" onclick="removeTransfer('${t.id}')">移除</button>`:''}</div>`).join('')||'<div class="v7-note">尚未記錄轉帳</div>'}`)}
function recordTransfer(from,to,amount){if(V7.sharedRead)return V7.readOnlyNotice();const latest=M.totals(V7.data()).transfers.find(t=>t.from===from&&t.to===to&&t.amount===amount);if(!latest){showToast('結算資料已更新，請重新確認');return}if(!confirm('確認實際已轉帳 NT$ '+money(amount/100)+'？這只是記錄，不會發送款項。'))return;doEdits([editRec('transfers',null,{from,to,amount,note:'依結算建議記錄',date:localDate()})],showSettlement)}
function removeTransfer(id){const r=rec('transfers',id);if(r&&confirm('移除轉帳紀錄並重新計算結算？'))doEdits([removeRec('transfers',r)],showSettlement)}
function manageFiles(kind,id){const r=rec(kind,id);if(!r||r.deleted)return;const ids=kind==='expenses'?r.fileIds:[r.fileId].filter(Boolean);if(kind==='wardrobe'&&r.owner!==V7.memberId())return;editor(kindLabel(kind)+'附件',`<div class="v7-note">${esc(r.title||r.name)} · 原檔保存於私人測試 Drive。離線副本由本機管理。</div>${ids.map(fileId=>{const f=rec('files',fileId);return f?`<div class="v7-attach-row"><strong>${esc(f.name)}</strong><small>${money(f.size/1024)} KB · ${V7.fileSaved(fileId)?'已離線保存':'未保存'}</small><div class="sheet-action-row"><button type="button" class="ticket-btn" onclick="V7.previewFile('${fileId}','${escAttr(r.title||r.name)}')">預覽</button><button type="button" class="ticket-btn" onclick="toggleManagedFile('${kind}','${id}','${fileId}')">${V7.fileSaved(fileId)?'移除離線':fileDownloadIcon+'離線保存'}</button></div><button type="button" class="del-btn" onclick="detachFile('${kind}','${id}','${fileId}')">解除附件</button></div>`:''}).join('')||'<div class="v7-note">尚未上傳附件</div>'}${kind==='wardrobe'&&r.image?`<img class="v7-wardrobe-large" src="${esc(r.image)}" alt="原有圖片">`:''}<label class="field-label" for="vf-file">${kind==='tickets'?'PDF 或圖片':'圖片'}（單檔 8 MB）</label><input id="vf-file" class="field-input" type="file" accept="${kind==='tickets'?'application/pdf,':''}image/jpeg,image/png,image/webp" onchange="uploadManagedFile('${kind}','${id}',this)"><small>選檔即上傳，需連線；圖片不自動下載完整原檔。${kind!=='expenses'?'新檔會取代目前附件。':''}</small>`)}
async function toggleManagedFile(k,id,file){await V7.toggleFile(file);if(V7.isMember())manageFiles(k,id)}
async function uploadManagedFile(k,id,el){try{if(el.files?.[0]){await V7.upload(k,id,el.files[0]);manageFiles(k,id)}}catch(e){showToast(e.message);el.value=''}}
function detachFile(k,id,file){const r=rec(k,id);if(!r||!confirm('解除此附件關聯？不會刪除 Drive 原檔。'))return;doEdits([editRec(k,r,k==='expenses'?{fileIds:r.fileIds.filter(x=>x!==file)}:{fileId:''})],()=>manageFiles(k,id))}
function deleteTicket(id){askRemove('tickets',id)}
// Legacy dialogs are not used in V7; no direct google.script.run calls.
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($v('v7-editor')?.classList.contains('open'))closeEditor();else if($v('v7-detail')?.classList.contains('open'))V7.closeDetail();else if($v('v7-settings')?.classList.contains('open'))V7.settingsBackOrClose()}});
