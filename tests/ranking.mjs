import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source=readFileSync(new URL('../src/ranking.js',import.meta.url),'utf8');
const original=Object.freeze([2,0,3,1]);
const data=new Map();
const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
function setup(protocol,fetch,localStorage=storage,initialCounts=null){
  const make=runInNewContext(source+'\ncreateRanking',{location:{protocol},localStorage,fetch,AbortSignal});
  return make(original,()=>{},initialCounts);
}

const ssr=setup('https:',async()=>({ok:true,json:async()=>({0:9,1:3})}),storage,{1:3});
assert.deepEqual(ssr.sorted(),[1,2,0,3]);
assert.equal(ssr.count(1),3);
await ssr.refresh();
assert.equal(ssr.count(0),9);
assert.deepEqual(ssr.sorted(),[1,2,0,3]);

const offline=setup('file:');
await offline.refresh();
for(const id of [-1,9,null,0,1,1])await offline.record(id);
assert.equal(offline.count(1),2);
assert.deepEqual(offline.sorted(),original);
const reopened=setup('file:');
await reopened.refresh();
assert.equal(reopened.count(1),2);
await reopened.record(0);
assert.deepEqual(reopened.sorted(),[1,0,2,3]);
const afterTie=setup('file:');
await afterTie.refresh();
assert.deepEqual(afterTie.sorted(),[0,1,2,3]);
const blocked=setup('file:',null,{getItem(){throw Error()},setItem(){throw Error()}});
await blocked.refresh();
await blocked.record(1);
assert.equal(blocked.count(1),1);
assert.deepEqual(blocked.sorted(),original);

const writes=[];
const online=setup('http:',async(url,options)=>{
  assert.equal(url,'/api/counts');
  if(options.method==='POST'){
    writes.push(JSON.parse(options.body));
    return {ok:true,json:async()=>({id:1,count:6})};
  }
  return {ok:true,json:async()=>({0:5,1:4,2:-1,3:'broken'})};
});
await online.refresh();
assert.deepEqual(online.sorted(),[0,1,2,3]);
await online.record(-1);
await online.record(1);
assert.equal(online.count(1),6);
assert.deepEqual(online.sorted(),[0,1,2,3]);
await online.refresh();
assert.deepEqual(writes,[{id:1}]);
assert.deepEqual(online.sorted(),[0,1,2,3]);
assert.equal(online.count(1),6);
let remote={0:5,1:6};
const openPage=()=>setup('https:',async()=>({ok:true,json:async()=>remote}));
const reloaded=openPage();
await reloaded.refresh();
assert.deepEqual(reloaded.sorted(),[1,0,2,3]);
remote={...remote,3:8};
await reloaded.refresh();
assert.equal(reloaded.count(3),8);
assert.deepEqual(reloaded.sorted(),[1,0,2,3]);
const afterReload=openPage();
await afterReload.refresh();
assert.deepEqual(afterReload.sorted(),[3,1,0,2]);

// A download may finish before the initial counts request.
let finishLoad;
const slow=setup('https:',async(url,options)=>options.method==='POST'
  ? {ok:true,json:async()=>({id:1,count:7})}
  : new Promise(resolve=>{finishLoad=resolve}));
const loading=slow.refresh();
await slow.record(1);
finishLoad({ok:true,json:async()=>({1:6,3:8})});
await loading;
assert.equal(slow.count(1),7);
assert.equal(slow.count(3),8);
assert.deepEqual(slow.sorted(),original);
const unavailable=setup('https:',async()=>{throw Error('offline')});
await unavailable.refresh();
await unavailable.record(1);
assert.deepEqual(unavailable.sorted(),original);
console.log('Live counts, stable order until reload, ties, persistence and errors passed');
