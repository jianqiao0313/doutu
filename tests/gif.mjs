import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import '../src/gif.js';
globalThis.window=globalThis;
await import('../src/gif-read.js');
globalThis.document={createElement(){
  return {getContext(){return this},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},
    putImageData(p){this.data=p.data.slice()},drawImage(src){this.data=src.data.slice()}};
}};
const writer=new GifWriter(100,100);
for(const start of [0,12000]){
  const data=new Uint8ClampedArray(40000).fill(255);
  for(let i=start;i<start+4000;i+=4)data.set([0,0,0],i);
  writer.addFrame({data,width:100,height:100},60);
}
const {frames,delays}=await readGifFallback(writer.finish());
assert.deepEqual(delays,[60,60]);
assert.equal(frames[0].data[0],0);
assert.equal(frames[0].data[12000],255);
assert.equal(frames[1].data[0],255);
assert.equal(frames[1].data[12000],0);
console.log('Black on white animation preserved');

const movie=new Blob([await readFile(new URL('../src/assets/wx-handsome.gif',import.meta.url))]);
await assert.rejects(readGifFallback(movie),/150 帧/);
const bundled=await readGifFallback(movie,{bundled:true});
assert.equal(bundled.frames.length,167);
assert.equal(bundled.delays.length,167);
console.log('All 167 bundled frames decoded, upload limit preserved');

const sword=new Blob([await readFile(new URL('../src/assets/wx-sword.gif',import.meta.url))]);
assert.deepEqual((await readGifFallback(sword,{bundled:true})).delays,Array(5).fill(100));
assert.deepEqual((await readGifFallback(sword)).delays,Array(5).fill(20));
