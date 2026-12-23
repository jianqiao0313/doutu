import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source=readFileSync(new URL('../src/ranking.js',import.meta.url),'utf8');
const original=Object.freeze([2,0,3,1]);
const data=new Map();
const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
function setup(protocol,fetch,localStorage=storage){
  const make=runInNewContext(source+'\ncreateRanking',{location:{protocol},localStorage,fetch,AbortSignal});
  return make(original,()=>{});
}

const offline=setup('file:');
await offline.refresh();
for(const id of [-1,9,null,0,1,1])await offline.record(id);
assert.deepEqual(offline.sorted(),[1,0,2,3]);
const reopened=setup('file:');
await reopened.refresh();
assert.equal(reopened.count(1),2);
await reopened.record(0);
assert.deepEqual(reopened.sorted(),[0,1,2,3]);
const blocked=setup('file:',null,{getItem(){throw Error()},setItem(){throw Error()}});
await blocked.refresh();
await blocked.record(1);
assert.equal(blocked.sorted()[0],1);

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
await online.refresh();
assert.deepEqual(writes,[{id:1}]);
assert.deepEqual(online.sorted(),[1,0,2,3]);
assert.equal(online.count(1),6);
const unavailable=setup('https:',async()=>{throw Error('offline')});
await unavailable.refresh();
await unavailable.record(1);
assert.deepEqual(unavailable.sorted(),original);
console.log('Ranking, ties, local persistence, stale responses and errors passed');
