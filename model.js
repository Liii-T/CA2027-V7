/* Shared deterministic V7 test model. No DOM, no transport, no credentials. */
const CA_MODEL=(()=>{
 const kinds=['plans','exp','food','hotel','todo','wardrobe','expenses','tickets','packing','votes','focus','transfers','files'];
 const members=['m1','m2','m3','m4'], slots=['早','午','晚'];
 const packingCategoryLimit=24;
 const packingCategories=['衣物','盥洗用具','3C','藥品','雜物'];
 const schemas={plans:'day slot title meta source sourceId address start end timezone state reason ticketIds order',exp:'name region category time address feature note cad twd rating images linkUrl checked priceMode',food:'name region category time address feature note cad twd rating images linkUrl checked priceMode',hotel:'name region category time address feature note cad twd rating images linkUrl checked priceMode nights checkIn checkOut checkInTime checkOutTime ticketIds',todo:'title section priority owner due budget note linkUrl done',wardrobe:'name owner category note borrowers image fileId createdAt',expenses:'title type card date currency amount rate payer shares note fileIds',tickets:'title category date bookingCode note uploader fileId createdAt',packing:'title category owner packed clothingId',votes:'target choice owner',focus:'day planId',transfers:'from to amount note date',files:'name mime size fileRevision'};
 const clone=x=>JSON.parse(JSON.stringify(x));
 const fail=(code,message)=>{const e=Error(message);e.code=code;throw e};
 const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
 const day=x=>/^Day(?:[1-9]|1[0-3])$/.test(x||''); const time=x=>x===''||/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x||'');
 const date=x=>x===''||(/^\d{4}-\d\d-\d\d$/.test(x||'')&&!isNaN(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x);
 const text=(x,max=2000)=>{if(typeof x!=='string'||x.length>max)fail('VALIDATION','文字格式或長度錯誤');return x};
 const num=(x,max=1e9)=>{if(typeof x!=='number'||!Number.isFinite(x)||x<0||x>max)fail('VALIDATION','數字超出範圍');return x};
 const one=(x,a)=>{if(!a.includes(x))fail('VALIDATION','選項不正確');return x};
 const bool=x=>{if(typeof x!=='boolean')fail('VALIDATION','狀態不正確');return x};
 const url=x=>{text(x,1500);if(x&&!/^https?:\/\/[^\s<>"']+$/i.test(x))fail('VALIDATION','只接受 http / https 網址');return x};
 const image=x=>{text(x,42000);if(x&&!/^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[a-zA-Z0-9+/=]+$/.test(x)&&!/^https:\/\/[^\s<>"']+$/.test(x))fail('VALIDATION','圖片格式不正確');return x};
 const id=x=>{if(x!==''&&!safeId(x))fail('VALIDATION','識別碼不正確');return x};
 const ids=(x,max=20)=>{if(!Array.isArray(x)||x.length>max||new Set(x).size!==x.length||x.some(v=>!safeId(v)))fail('VALIDATION','關聯資料不正確');return x};
 const active=(m,k)=>Object.values(m.records[k]||{}).filter(r=>!r.deleted);
 const get=(m,k,i)=>m.records[k]?.[i];
 const fresh=()=>({seq:0,records:Object.fromEntries(kinds.map(k=>[k,{}])),history:[],receipts:{}});
 function seedAdd(m,k,i,fields){m.records[k][i]={id:i,rev:1,seq:0,deleted:false,...fields};return m.records[k][i]}
 function seed(f){const m=fresh(),D=f.data,labels=f.meta.members.map(x=>x.label),mid=n=>members[labels.indexOf(n)]||'';
  for(const [d,items] of Object.entries(D.planner)){items.forEach((it,i)=>seedAdd(m,'plans','plan-'+d+'-'+i,{day:d,slot:it.slot,title:it.title,meta:it.meta||'',source:it.source||'原行程',sourceId:'',address:'',start:'',end:'',timezone:'',state:'pending',reason:'',ticketIds:[],order:i,editor:it.editor||''}))}
  for(const k of ['exp','food','hotel']){let region='其他';for(const row of D[k].rows){const c=row.cells;if(String(c[0]).startsWith('📍')){region=String(c[0]).split('：').pop();continue}if(typeof c[0]!=='boolean')continue;seedAdd(m,k,k+'-'+row.rowIndex,{checked:c[0],category:c[1]||'其他',name:c[2],region,time:c[3]||'',address:c[4]||'',feature:c[5]||'',note:c[6]||'',cad:Number(c[7])||0,twd:Number(c[8])||0,rating:c[9]||'',images:c[10]?[c[10]]:[],linkUrl:'',...(k==='hotel'?{nights:String(c[12]||''),checkIn:'',checkOut:'',checkInTime:'15:00',checkOutTime:'11:00',ticketIds:[]}: {})})}}
  let section='一般待辦';for(const row of D.todo.rows){const c=row.cells;if(String(c[0]).startsWith('📌')){section=String(c[0]).split('：').pop();continue}if(typeof c[0]!=='boolean')continue;seedAdd(m,'todo','todo-'+row.rowIndex,{done:c[0],priority:c[1],title:c[2],owner:mid(c[3]),due:c[4],budget:String(c[5]||''),note:c[6]||'',section,linkUrl:''})}
  for(const row of D.expenses.rows.slice(1)){const c=row.cells;if(!c[1])continue;seedAdd(m,'expenses','expense-'+row.rowIndex,{title:c[1],type:c[0],card:c[2],date:c[3],currency:c[4]>0?'CAD':'TWD',amount:c[4]>0?c[4]:c[5],rate:c[4]>0?c[5]/c[4]:1,payer:mid(c[6]),shares:Object.fromEntries(members.map((id,i)=>[id,Math.round((Number(c[i+8])||0)*100)])),note:'',fileIds:[]})}
  seedAdd(m,'files','sample-file',{name:'sample-voucher.pdf',mime:'application/pdf',size:D.tickets[0]?.fileSize||1818,fileRevision:'sample-1'});
  for(const t of D.tickets)seedAdd(m,'tickets',t.id,{title:t.title,category:t.category,date:t.date,bookingCode:t.bookingCode,note:t.note,uploader:mid(t.uploader),fileId:'sample-file',createdAt:t.createdAt});
  for(const w of D.wardrobe)seedAdd(m,'wardrobe',w.id,{name:w.name,category:w.category,owner:mid(w.owner),note:w.note,borrowers:w.borrowers.map(mid).filter(Boolean),image:w.image||'',fileId:'',createdAt:w.createdAt});
  // Only explicit seed links. No title matching at runtime.
  m.records.plans['plan-Day1-0'].ticketIds=['demo-t1'];
  const aur=active(m,'plans').find(p=>p.title==='極光觀測體驗');if(aur)aur.ticketIds=['demo-t3'];
  const lake=active(m,'plans').find(p=>p.title==='路易斯湖雪景'),src=active(m,'exp').find(p=>p.name==='路易斯湖雪景');if(lake&&src)lake.sourceId=src.id;
  return m;
 }
 // Pre-category snapshots and queued creates are valid. Do not rewrite their revisions on read.
 const packingCategory=r=>r.category===undefined?(r.clothingId?'衣物':'雜物'):r.category;
 function fields(k,r){
  const values=Object.fromEntries(schemas[k].split(' ').filter(f=>r[f]!==undefined).map(f=>[f,r[f]]));
  if(k==='packing')values.category=packingCategory(r);
  return values;
 }
 function validate(m,k,r,actor,old,internal=false){const f=fields(k,r);const keys=schemas[k].split(' ');for(const key of keys){if(key!=='priceMode'&&f[key]===undefined)fail('VALIDATION','缺少必要欄位：'+key)}
  if(f.priceMode!==undefined){
   one(f.priceMode,['','CAD','TWD','free','unknown','manual']);
   if((['free','unknown'].includes(f.priceMode)&&(f.cad||f.twd))||
      (f.priceMode==='TWD'&&(f.cad||!f.twd))||(f.priceMode==='manual'&&(!f.cad||!f.twd))||
      (f.priceMode==='CAD'&&!f.cad))fail('VALIDATION','計價方式與 CAD、TWD 金額不符');
  }
  const title=['exp','food','hotel','wardrobe'].includes(k)?'name':(['plans','todo','expenses','tickets','packing'].includes(k)?'title':null);if(title&&!text(f[title],180).trim())fail('VALIDATION','名稱不可空白');
  for(const key of ['meta','note','feature','address','region','section','category','type','card','source','bookingCode','createdAt','budget','rating','nights','due','time'])if(key in f)text(f[key]);
  for(const key of ['linkUrl'])if(key in f)url(f[key]);
  for(const key of ['checked','done','packed'])if(key in f)bool(f[key]);
  for(const key of ['cad','twd','amount','rate','order','size'])if(key in f)num(f[key],key==='rate'?10000:1e9);
  for(const key of ['date','checkIn','checkOut'])if(key in f&&!date(f[key]))fail('VALIDATION','日期格式錯誤');
  for(const key of ['start','end','checkInTime','checkOutTime'])if(key in f&&!time(f[key]))fail('VALIDATION','時間格式錯誤');
  if(f.ticketIds){ids(f.ticketIds,20);for(const x of f.ticketIds)if(!get(m,'tickets',x)||get(m,'tickets',x).deleted)fail('VALIDATION','關聯憑證已不存在')}
  if(f.fileIds){ids(f.fileIds,8);for(const x of f.fileIds)if(!get(m,'files',x)||get(m,'files',x).deleted)fail('VALIDATION','附件不存在')}
  if('fileId'in f){id(f.fileId);if(f.fileId&&(!get(m,'files',f.fileId)||get(m,'files',f.fileId).deleted))fail('VALIDATION','檔案不存在')}
  if('images'in f){if(!Array.isArray(f.images)||f.images.length>6)fail('VALIDATION','圖片過多');f.images.forEach(image)}if('image'in f)image(f.image);
  if(k==='plans'){if(!day(f.day))fail('VALIDATION','日期不正確');one(f.slot,slots);one(f.state,['pending','done','cancelled']);text(f.reason,500);if(f.state==='cancelled'&&!f.reason.trim())fail('VALIDATION','取消需要理由');if(f.start&&f.end&&f.end<f.start)fail('VALIDATION','結束時間不能早於開始時間（跨日請另建行程）');one(f.timezone,['','America/Vancouver','America/Edmonton','Asia/Taipei']);id(f.sourceId);if(f.sourceId&&!['exp','food','hotel'].some(t=>get(m,t,f.sourceId)&&!get(m,t,f.sourceId).deleted))fail('VALIDATION','來源已不存在')}
  if(k==='hotel'&&f.checkIn&&f.checkOut&&f.checkOut<f.checkIn)fail('VALIDATION','退房日期早於入住日期');
  if(k==='todo'){one(f.priority,['高','中','低']);one(f.owner,['','all',...members]);text(f.due,180)}
  if(k==='wardrobe'){one(f.owner,members);ids(f.borrowers,4);if(f.borrowers.some(x=>!members.includes(x)||x===f.owner))fail('VALIDATION','借穿人不正確');if(old&&old.owner!==f.owner)fail('FORBIDDEN','不能轉移衣物擁有者');if(!old&&f.owner!==actor)fail('FORBIDDEN','只能新增自己的衣物');if(old&&old.owner!==actor&&!internal){for(const key of keys.filter(x=>x!=='borrowers'))if(JSON.stringify(old[key])!==JSON.stringify(f[key]))fail('FORBIDDEN','只能編輯自己的衣物');if(old.borrowers.filter(x=>x!==actor).sort().join()!==f.borrowers.filter(x=>x!==actor).sort().join())fail('FORBIDDEN','只能修改自己的借穿狀態')}}
  if(k==='packing'){
   const category=typeof f.category==='string'?f.category.trim():'';
   if(!category||category.length>packingCategoryLimit)fail('VALIDATION','行李類別須為 1 至 '+packingCategoryLimit+' 字');
   f.category=category;
   one(f.owner,members);if(f.owner!==actor||old&&old.owner!==actor)fail('FORBIDDEN','只能修改個人行李');id(f.clothingId);if(f.clothingId&&(!old||old.clothingId!==f.clothingId)){const w=get(m,'wardrobe',f.clothingId);if(!w||w.deleted||w.owner!==actor&&!w.borrowers.includes(actor))fail('VALIDATION','只能加入自己的或已登記借穿的衣物')}}
  if(k==='votes'){one(f.owner,members);if(f.owner!==actor||old&&old.owner!==actor)fail('FORBIDDEN','只能修改自己的投票');one(f.choice,['yes','maybe','no']);id(f.target);if(!['exp','food','hotel'].some(t=>get(m,t,f.target)&&!get(m,t,f.target).deleted))fail('VALIDATION','找不到投票項目');if(r.id!==f.target+'-'+actor)fail('VALIDATION','投票 ID 不正確')}
  if(k==='focus'){if(!day(f.day)||r.id!==f.day)fail('VALIDATION','日期不正確');id(f.planId);const p=get(m,'plans',f.planId);if(f.planId&&(!p||p.deleted||p.day!==f.day||p.state!=='pending'))fail('VALIDATION','只能標記當日未完成行程')}
  if(k==='expenses'){one(f.payer,members);one(f.currency,['CAD','TWD']);if(f.amount<=0||f.rate<=0||!f.date||f.currency==='TWD'&&f.rate!==1)fail('VALIDATION','金額、日期或匯率不正確');if(!f.shares||typeof f.shares!=='object'||Array.isArray(f.shares)||Object.keys(f.shares).some(x=>!members.includes(x)))fail('VALIDATION','分攤人不正確');let sum=0;for(const v of Object.values(f.shares)){num(v,1e11);if(!Number.isSafeInteger(v))fail('VALIDATION','分攤金額需精確至分');sum+=v}if(sum!==expenseCents(f))fail('VALIDATION','分攤金額總和必須等於消費總額')}
  if(k==='transfers'){one(f.from,members);one(f.to,members);if(f.from===f.to||f.amount<=0||!Number.isSafeInteger(f.amount)||!f.date)fail('VALIDATION','轉帳資料不正確');if(old&&!internal)fail('FORBIDDEN','已記錄的轉帳只允許移除後重新記錄');if(!old&&actor!==f.from&&actor!==f.to)fail('FORBIDDEN','只能記錄涉及自己的轉帳');if(!old&&!internal&&!totals(m).transfers.some(t=>t.from===f.from&&t.to===f.to&&t.amount===f.amount))fail('CONFLICT','結算建議已更新，請重新確認')}
  if(k==='tickets'){one(f.uploader,members);if(!old&&f.uploader!==actor)fail('FORBIDDEN','上傳者需為本人');if(old&&old.uploader!==f.uploader)fail('FORBIDDEN','不能修改上傳者')}
  if(k==='files'){if(!internal)fail('FORBIDDEN','檔案只能經由上傳 API 建立');text(f.name,180);one(f.mime,['application/pdf','image/jpeg','image/png','image/webp']);text(f.fileRevision,100)}
  return f;
 }
 function expenseCents(f){return Math.round(f.amount*f.rate*100)}
 function shares(total,who){if(!who.length)return {};const q=Math.floor(total/who.length),r=total-q*who.length;return Object.fromEntries(who.map((id,i)=>[id,q+(i<r?1:0)]))}
 function totals(m){const s=Object.fromEntries(members.map(x=>[x,{spent:0,settle:0}]));let cad=0,twd=0;for(const e of active(m,'expenses')){const v=expenseCents(e);twd+=v;cad+=e.currency==='CAD'?e.amount:0;s[e.payer].settle+=v;for(const [id,c] of Object.entries(e.shares)){s[id].spent+=c;s[id].settle-=c}}for(const t of active(m,'transfers')){s[t.from].settle+=t.amount;s[t.to].settle-=t.amount}const bal=Object.fromEntries(members.map(x=>[x,s[x].settle])),out=[];for(const from of members){for(const to of members){if(bal[from]>=0||bal[to]<=0)continue;const amount=Math.min(-bal[from],bal[to]);bal[from]+=amount;bal[to]-=amount;out.push({from,to,amount})}}return {s,cad,twd,transfers:out}}
 function apply(m,op,actor,now=Date.now(),internal=false){one(actor,members);if(!op||!safeId(op.opId))fail('VALIDATION','操作 ID 錯誤');if(m.receipts[op.opId]){if(m.receipts[op.opId]!==actor)fail('FORBIDDEN','操作不屬於此身分');return m}if(Object.keys(m.receipts).length>=4000)fail('LIMIT','測試操作容量已滿');if(!Array.isArray(op.edits)||!op.edits.length||op.edits.length>50)fail('VALIDATION','操作數量錯誤');// Each edit replaces its row. Copy only touched maps and the mutable ledgers.
  const next={...m,records:{...m.records},history:m.history.slice(),receipts:{...m.receipts}},seen=new Set(),before=[],after=[];const seq=m.seq+1;
  for(const ed of op.edits){const {kind:k,id:i,baseRev,patch,remove}=ed;if(!kinds.includes(k)||!safeId(i)||seen.has(k+':'+i))fail('VALIDATION','資料識別錯誤');seen.add(k+':'+i);const old=get(next,k,i);if((old?.rev||0)!==baseRev)fail('CONFLICT','其他旅伴已更新此資料，請確認後再同步');if(k==='files'&&!internal)fail('FORBIDDEN','不能直接編輯檔案');if(old?.deleted&&!internal&&!remove){
    const votingAgain=k==='votes'&&old.owner===actor&&patch?.owner===actor&&patch.target===old.target&&patch.choice;
    if(!votingAgain)fail('CONFLICT','紀錄已刪除，不能直接恢復');
   }if(old?.deleted&&remove)fail('CONFLICT','資料已移除');if(remove){if(!old)fail('NOT_FOUND','找不到資料');if(['packing','votes','wardrobe'].includes(k)&&old.owner!==actor)fail('FORBIDDEN','只能刪除自己的紀錄');if(k==='transfers'&&old.from!==actor&&old.to!==actor)fail('FORBIDDEN','只能移除自己的轉帳');if(k==='tickets'&&active(next,'plans').concat(active(next,'hotel')).some(p=>p.ticketIds.includes(i)))fail('VALIDATION','請先解除行程或住宿的憑證綁定');if(['exp','food','hotel'].includes(k)&&active(next,'plans').some(p=>p.sourceId===i))fail('VALIDATION','請先解除來源行程綁定')}
   else{if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(f=>!schemas[k].split(' ').includes(f)))fail('VALIDATION','欄位不在允許範圍');if(!internal&&('fileId'in patch||'fileIds'in patch||'image'in patch||'images'in patch)&&Object.entries(patch).some(([f,v])=>['fileId','fileIds','image','images'].includes(f)&&JSON.stringify(v)!==JSON.stringify(old?.[f])&&!(v===''||Array.isArray(v)&&v.length===0)&&!(f==='fileIds'&&old&&v.every(x=>old.fileIds.includes(x)))))fail('FORBIDDEN','請透過附件管理上傳檔案')}
   before.push({kind:k,id:i,record:old?clone(old):null});let record;if(remove)record={...old,deleted:true,rev:old.rev+1,seq};else{const merged={...old,...patch,id:i};
    record={...validate(next,k,merged,actor,old,internal),id:i,deleted:false,rev:(old?.rev||0)+1,seq,...(k==='plans'?{editor:actor}:{})}}if(next.records[k]===m.records[k])next.records[k]={...m.records[k]};
   next.records[k][i]=record;after.push({kind:k,id:i,rev:record.rev});
  }
  const first=op.edits[0],r=get(next,first.kind,first.id);next.seq=seq;next.receipts[op.opId]=actor;next.history.push({seq,opId:op.opId,actor,time:now,kind:first.kind,title:r.title||r.name||r.day||'資料',action:first.remove?'刪除':first.baseRev===0?'新增':'修改',before,after,undoOf:op.undoOf||''});return next;
 }
 function undo(m,seq,opId,actor,now){const e=m.history.find(x=>x.seq===seq);if(!e||e.actor!==actor||e.undoOf||m.history.some(x=>x.undoOf===String(seq)))fail('FORBIDDEN','此操作無法撤銷');if(e.after.some(x=>get(m,x.kind,x.id)?.rev!==x.rev))fail('CONFLICT','此資料已有更新，無法安全撤銷');if(e.after.some(x=>x.kind==='files'))fail('VALIDATION','檔案上傳請在附件管理移除');return apply(m,{opId,undoOf:String(seq),edits:e.before.map((b,i)=>({kind:b.kind,id:b.id,baseRev:e.after[i].rev,...(!b.record||b.record.deleted?{remove:true}:{patch:fields(b.kind,b.record)})}))},actor,now,true)}
 function delta(m,since=0){const records={};for(const k of kinds)records[k]=Object.fromEntries(Object.entries(m.records[k]).filter(([i,r])=>since===-1||r.seq>since));return {seq:m.seq,records,events:m.history.filter(e=>e.seq>since).slice(-200).map(({before,after,...e})=>e),...(since===-1?{full:true}:{})}}
 function merge(m,d){
  const n=d.full||!m?fresh():{...m,records:{...m.records}};
  for(const k of kinds){
   const patch=d.records?.[k];
   if(patch&&Object.keys(patch).length)n.records[k]={...n.records[k],...patch};
  }
  n.seq=d.seq;
  if(d.events?.length){
   const events=new Map(n.history.map(e=>[e.seq,e]));
   for(const event of d.events)events.set(event.seq,event);
   n.history=[...events.values()].sort((a,b)=>a.seq-b.seq).slice(-200);
  }
  return n;
 }
 return {kinds,members,packingCategoryLimit,packingCategories,packingCategory,clone,fresh,seed,active,get,fields,validate,apply,undo,delta,merge,expenseCents,shares,totals,safeId,fail};
})();
