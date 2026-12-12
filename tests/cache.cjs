const vm=require('node:vm');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const scope='https://app.test/V7/';
const windows=[{id:'current',url:scope},{id:'old',url:scope},{id:'other',url:'https://app.test/V8/'}];
const removed=[];
const context=vm.createContext({
 URL,
 self:{registration:{scope},clients:{matchAll:async()=>windows},addEventListener(){}},
 caches:{
  keys:async()=>keys.filter(k=>!removed.includes(k)),
  open:async key=>({match:async path=>path===scope+'index.html'&&key!==prefix+'foreign'}),
  delete:async key=>removed.push(key)
 }
});
vm.runInContext(fs.readFileSync(require.resolve('../sw.js'),'utf8'),context);
const {CACHE,RELEASE,CACHE_PREFIX:prefix,clientVersions,pruneShells}=
 vm.runInContext('({CACHE,RELEASE,CACHE_PREFIX,clientVersions,pruneShells})',context);
const keys=['unrelated',prefix+'unused',prefix+'old',prefix+'foreign',CACHE,prefix+'installing'];
(async()=>{
 clientVersions.set('current',RELEASE);
 await pruneShells();
 assert.deepEqual(removed,[]);
 clientVersions.set('old','old');
 await pruneShells();
 assert.deepEqual(removed,[prefix+'unused']);
 windows.splice(1,1);
 await pruneShells();
 assert.deepEqual(removed,[prefix+'unused',prefix+'old']);
 console.log('Multi-tab shell cleanup passed');
})().catch(error=>{console.error(error);process.exitCode=1});
