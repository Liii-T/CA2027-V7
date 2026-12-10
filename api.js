/* Local-first storage and transport metrics for the CA2027 application. */
const CAStore=(()=>{
 const memoryOnly = window.CA_CONFIG?.mode === 'shared-read';
 const dbName=CATransport.databaseName;
 const mem=new Map();let dbPromise=null, durable=false;
 function db(){if(memoryOnly)return Promise.resolve(null);if(!dbPromise)dbPromise=new Promise((resolve)=>{try{const q=indexedDB.open(dbName,1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>{durable=true;resolve(q.result)};q.onerror=q.onblocked=()=>resolve(null)}catch(e){resolve(null)}});return dbPromise}
 async function transact(mode,fn){const d=await db();if(!d)return fn(null);return new Promise((resolve,reject)=>{const t=d.transaction('kv',mode),s=t.objectStore('kv');let val;try{const req=fn(s);if(req){req.onsuccess=()=>{val=req.result};req.onerror=()=>reject(req.error)}}catch(e){reject(e);return}t.oncomplete=()=>resolve(val);t.onerror=t.onabort=()=>reject(t.error||Error('本機儲存失敗'))})}
 return {get durable(){return durable},async ready(){await db();return durable},get:k=>transact('readonly',s=>s?s.get(k):mem.get(k)),put:(k,v)=>transact('readwrite',s=>s?s.put(v,k):mem.set(k,v)),del:k=>transact('readwrite',s=>s?s.delete(k):mem.delete(k)),keys:()=>transact('readonly',s=>s?s.getAllKeys():[...mem.keys()]),async clearPrivate(){for(const k of await this.keys())if(String(k).startsWith('private:'))await this.del(k)},async clearAll(){for(const k of await this.keys())await this.del(k)}};
})();
function apiError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}
const CAApi = (() => {
  let calls = 0;
  let bytes = 0;
  const encoder = new TextEncoder();

  function countResponse(raw) {
    bytes += encoder.encode(raw).length;
  }

  async function request(action, body = {}, session = null) {
    if (!CATransport.online) throw apiError('OFFLINE', '目前沒有網路');
    if (window.CA_CONFIG?.mode === 'shared-read') {
      if (!['health','login','sync','logout'].includes(action)) throw apiError('READ_ONLY','共用資料目前僅供檢視');
      if (action === 'login' || action === 'sync') body = {...body, client:'shared-read-v1'};
    }
    calls++;
    return CATransport.request(action, body, session, countResponse);
  }

  return {
    demo: CATransport.demo,
    request,
    token: () => Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2, '0')).join(''),
    loginHint: CATransport.loginHint,
    get online() { return CATransport.online; },
    settingsControl: CATransport.settingsControl,
    metrics: () => ({calls, bytes})
  };
})();
