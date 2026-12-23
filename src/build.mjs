import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import './motion.js';
import { createLibrary } from './gallery.mjs';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read = name => readFileSync(name,'utf8');
const catalog=JSON.parse(read('catalog.json'));
assert.equal(catalog.length,480);
assert.equal(new Set(catalog.map(t=>t.key)).size,catalog.length);
const hashes=new Set();
for(const t of catalog){
  if(t.artHeight!==undefined){
    assert(t.category==='熊猫头'&&t.file.endsWith('.webp'));
    assert(Number.isInteger(t.artHeight)&&t.artHeight>0);
  }
  assert.match(t.file,/^[a-z0-9-]+\.(gif|webp)$/);
  const raw=readFileSync('assets/'+t.file);
  assert.equal(raw.toString('ascii',0,4),t.file.endsWith('.gif')?'GIF8':'RIFF');
  hashes.add(createHash('sha256').update(raw).digest('hex'));
}
assert.equal(hashes.size,catalog.length);
const dir='../web';
const sheetVersion=createHash('sha256').update(readFileSync('templates.png')).digest('hex').slice(0,16);
const {icon,filters,templates}=createLibrary(catalog,globalThis.motionTemplates);
mkdirSync(dir+'/assets',{recursive:true});
function image(path,inline){
  if(!inline){
    copyFileSync(path,dir+'/'+path);
    return path;
  }
  return 'data:image/'+path.split('.').pop()+';base64,'+readFileSync(path).toString('base64');
}
for(const inline of [true,false]){
  const sheet=image('templates.png',inline)+(inline?'':'?v='+sheetVersion);
  const items=catalog.map(({source,file,...t})=>({...t,animated:file.endsWith('.gif'),src:image('assets/'+file,inline)}));
  const code=['gif.js','gif-read.js','motion.js','ranking.js','app.js'].map(read).join('\n;\n');
  const page=read('page.html.in').replace('/*STYLES*/',()=>read('style.css'))
    .replace(/<i data-i="(\w+)"><\/i>/g,(_,key)=>'<i>'+icon(key)+'</i>')
    .replace('<!--FILTERS-->',()=>filters)
    .replace('<!--TOTAL-->',templates.length+' 个')
    .replace('<!--PRELOAD-->',inline?'':'<link rel="preload" href="'+sheet+'" as="image">')
    .replace('/*CODE*/',()=> 'const initialCounts=/*COUNTS*/null;\nconst catalog='+JSON.stringify(items).replaceAll('<','\\u003c')+';\n'+createLibrary.toString()+'\n'+code)
    .replace('TEMPLATE_DATA',()=>sheet);
  writeFileSync(inline?'../斗图工坊.html':dir+'/index.html',page);
}
