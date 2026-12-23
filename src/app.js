'use strict';
const $ = id => document.getElementById(id);
const {templates,order,cats,icon,pageSize,isMotion,cardHTML}=createLibrary(catalog,motionTemplates);
const ranking=createRanking(order,initial=>{
  if(initial)gallery();
  else updateCounts();
},initialCounts);
let page=0,request=0;
const searchText=templates.map(t=>[t.name,t.keywords,t.caption,cats[t.cat],...t.lines,
  isMotion(t)?'动图 gif':''].join(' ').toLowerCase());
function changePage(index){
  page=index;gallery();
  $('library').scrollIntoView({block:'start'});
}
$('prev').onclick=()=>changePage(page-1);
$('nextPage').onclick=()=>changePage(page+1);
$('page').onchange=()=>changePage(+$('page').value);

let category=0,current,lines,selected,frame=0,playing=false,next=0,boxes=[],drag,libraryY=0;
let hearts=new Set(),toastTimer,busy=false;
try{hearts=new Set(JSON.parse(localStorage.getItem('doutu-stars')||'[]'))}catch{}
const preview=$('preview'),mobile=matchMedia('(max-width:760px)');
const phrases=['拜托帮个忙','你是懂我的','我先笑为敬','这合理吗？','我听不懂，但我大受震撼','好好好，你说得对','收到，马上安排','能不能带我一个','记得请我喝奶茶','下次一定','你再想想','让我先缓缓','不是吧阿 Sir','这就来！','今天也辛苦了'];
function toast(message){
  clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,2600);
}
function drawSource(ctx,item,index,w,h){
  ctx.save();
  ctx.fillStyle='white';ctx.fillRect(0,0,w,h);
  if(item.draw){
    ctx.scale(w/400,h/400);item.draw(ctx,index/item.delays.length);
  }else if(item.frames){
    if(item.cat===1){
      const img=item.frames[index],artHeight=item.artHeight||img.height;
      const scale=Math.min(w/img.width,h*.835/artHeight);
      ctx.drawImage(img,0,0,img.width,artHeight,(w-img.width*scale)/2,(h*.835-artHeight*scale)/2,img.width*scale,artHeight*scale);
    }else ctx.drawImage(item.frames[index],0,0,w,h);
  }else{
    const unit=$('sheet').naturalWidth/4;
    const side=item.cat===1?w*.835:w;
    ctx.drawImage($('sheet'),(item.id%4)*unit+2.5,Math.floor(item.id/4)*unit+2.5,unit-5,unit-5,(w-side)/2,0,side,side);
  }
  ctx.restore();
}
const sheetReady=$('sheet').decode();
[...$('filters').children].forEach((el,i)=>el.onclick=()=>{category=i;page=0;gallery()});
function gallery(hydrate=false){
  [...$('filters').children].forEach((el,i)=>el.setAttribute('aria-pressed',i===category));
  const terms=$('search').value.trim().toLowerCase().split(/\s+/);
  const items=ranking.sorted().map(id=>templates[id]).filter(t=>(!category||t.cat===category||category===4&&isMotion(t)||category===7&&hearts.has(t.id))&&
    terms.every(term=>searchText[t.id].includes(term)));
  $('noMatches').hidden=!!items.length;
  $('noMatches').textContent=category===7&&!hearts.size?'在编辑区点「收藏」，常用模板就会出现在这里。':'没有找到模板，试试其他关键词。';
  const pages=Math.ceil(items.length/pageSize);
  page=Math.max(0,Math.min(page,pages-1));
  $('total').textContent=items.length+' 个';
  $('pager').hidden=pages<2;
  $('prev').disabled=!page;
  $('nextPage').disabled=page>=pages-1;
  $('page').replaceChildren(...Array.from({length:pages},(_,i)=>new Option((i+1)+' / '+pages,i)));
  $('page').value=page;
  const visibleItems=items.slice(page*pageSize,(page+1)*pageSize);
  const grid=$('grid');
  if(!hydrate||grid.childElementCount!==visibleItems.length||
    visibleItems.some((item,i)=>+grid.children[i].dataset.id!==item.id)){
    grid.innerHTML=visibleItems.map(item=>cardHTML(item,ranking.count(item.id),item===current)).join('');
  }
  for(const btn of grid.children){
    const item=templates[btn.dataset.id];
    if(item.src){
      const img=btn.querySelector('img');
      function loaded(){
        if(item.artHeight){
          const canvas=document.createElement('canvas');
          canvas.width=img.naturalWidth;canvas.height=item.artHeight;
          canvas.getContext('2d').drawImage(img,0,0);
          img.replaceWith(canvas);
        }else{
          const ratio=img.naturalWidth/img.naturalHeight;
          if(item.cat!==1&&ratio>.84&&ratio<1.45)img.className='fill';
        }
      }
      if(!img.hasAttribute('src'))img.src=item.src;
      if(img.complete&&img.naturalWidth)loaded();
      else img.onload=loaded;
    }else{
      const canvas=btn.querySelector('canvas');
      const ctx=canvas.getContext('2d');
      if(item.draw){
        drawSource(ctx,item,0,320,320);
        canvas.dataset.motion=item.id;
      }else{
        sheetReady.then(()=>{
          if(!btn.isConnected)return;
          if(item.cat===1){ctx.translate(-31.5,0);drawSource(ctx,item,0,383,383)}
          else drawSource(ctx,item,0,320,320);
        }).catch(()=>{});
      }
    }
    btn.onclick=()=>choose(item);
  }
}
function updateCounts(){
  $('grid').querySelectorAll('.card').forEach(card=>{
    const label=card.querySelector('.card-label small');
    const text='生成 '+ranking.count(+card.dataset.id)+' 次';
    if(label.textContent!==text)label.textContent=text;
  });
}
function activeCard(){
  document.querySelectorAll('.card').forEach(button=>{
    const yes=+button.dataset.id===current?.id;
    button.setAttribute('aria-pressed',yes);button.querySelector('.mark').hidden=!yes;
  });
}
$('search').oninput=()=>{page=0;gallery()};
async function choose(item){
  if(busy)return;
  const token=++request;
  if(item.draw||item===current)return openItem(item);
  try{
    if(!item.src){
      await sheetReady;
      if(token===request)openItem(item);
      return;
    }
    let decoded;
    if(item.animated){
      const response=await fetch(item.src);
      if(!response.ok)throw Error('GIF');
      decoded=await readGifFallback(await response.blob(),{bundled:true});
    }else{
      const img=new Image();img.src=item.src;
      await img.decode();
      decoded={frames:[img],aspect:img.naturalWidth/(item.artHeight||img.naturalHeight)};
    }
    if(token!==request||busy)return;
    if(item.cat===1)decoded.aspect=Math.max(1,decoded.aspect*.835);
    Object.assign(item,decoded);
    openItem(item);
  }catch{if(token===request)toast('模板加载失败，请重新选择')}
}
function updateHeart(){
  const yes=hearts.has(current.id);
  $('favorite').setAttribute('aria-pressed',yes);
  $('favorite').innerHTML=icon('heart')+(yes?'已收藏':'收藏');
  $('favorite').hidden=$('favorite').nextElementSibling.hidden=current.id===-1;
}
$('favorite').onclick=()=>{
  if(hearts.has(current.id))hearts.delete(current.id);else hearts.add(current.id);
  try{localStorage.setItem('doutu-stars',JSON.stringify([...hearts]))}catch{toast('当前浏览器仅在本次打开期间保留收藏')}
  updateHeart();if(category===7)gallery();
};
function newLine(text){
  const panda=current.cat===1;
  return {text,x:.5,y:panda ? .91 : .86,
    size:panda?42:39,ink:panda?'#141414':'#ffffff',outline:!panda,font:0,pos:2};
}
function setPlaying(yes){
  playing=!!yes;next=performance.now()+(current.delays?.[frame]||100);
  $('play').innerHTML=icon(playing?'pause':'play');
  $('play').setAttribute('aria-label',playing?'暂停播放':'播放');
}
function openItem(item,show=true,reset=false){
  if(busy)return;
  if(!reset&&current)current.draft=lines;
  if(current!==item&&current?.frames){
    current.frames.forEach(f=>f.close?.());
    delete current.frames;
  }
  current=item;frame=0;
  $('editor').inert=false;
  if(reset)delete item.draft;
  if(item.draft)lines=item.draft;
  else lines=item.lines.map((text,i)=>{
    const line=newLine(text);
    if(item.layout){
      const [,x,y,size]=item.layout[i];
      Object.assign(line,{x,y,size,pos:3});
    }
    return line;
  });
  selected=0;
  const aspect=item.aspect||1;
  preview.width=Math.max(1,Math.round(640*Math.min(1,aspect)));
  preview.height=Math.max(1,Math.round(640*Math.min(1,1/aspect)));
  $('play').hidden=$('timeline').hidden=!item.delays;
  $('scrub').max=(item.delays?.length||1)-1;
  $('save').querySelector('span').textContent=item.delays?'下载 GIF':'下载表情';
  $('copy').innerHTML=icon('copy')+(item.delays?'复制当前帧':'复制图片');
  $('styles').hidden=true;$('format').setAttribute('aria-pressed',false);
  setPlaying(item.delays&&!matchMedia('(prefers-reduced-motion: reduce)').matches);
  updateHeart();activeCard();fields();render();
  if(show&&mobile.matches&&!document.body.classList.contains('editing')){
    libraryY=scrollY;document.body.classList.add('editing');window.scrollTo(0,0);
  }
  if(show&&!mobile.matches)$('editor').scrollTop=0;
}
$('back').onclick=()=>{document.body.classList.remove('editing');window.scrollTo(0,libraryY)};
$('reset').onclick=()=>openItem(current,false,true);
$('play').onclick=()=>setPlaying(!playing);
$('scrub').oninput=()=>{setPlaying(false);frame=+$('scrub').value;render()};
const fonts=['"PingFang SC","Microsoft YaHei",sans-serif','"Songti SC",SimSun,serif','"Kaiti SC",KaiTi,serif','"Yuanti SC","Hiragino Maru Gothic ProN",sans-serif'];
function visible(i,f){
  return !current.delays||i===Math.floor(f*lines.length/current.delays.length);
}
function paint(canvas,f){
  const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d');
  drawSource(ctx,current,f,w,h);
  const bounds=[];
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  lines.forEach((line,i)=>{
    if(!visible(i,f)||!line.text)return;
    let size=line.size*Math.min(w,h)/400;
    const font=()=>{ctx.font='900 '+size+'px '+fonts[line.font]};
    font();
    const parts=line.text.split('\n').flatMap(s=>{
      const chars=Array.from(s);
      const rows=Math.min(5,Math.ceil(ctx.measureText(s).width/(w*1.45)));
      if(rows<2)return [s];
      const length=Math.ceil(chars.length/rows);
      return Array.from({length:rows},(_,j)=>chars.slice(j*length,(j+1)*length).join(''));
    });
    const longest=Math.max(1,...parts.map(s=>ctx.measureText(s).width));
    size*=Math.min(1,w*.91/longest,h*.88/(parts.length*size*1.18));
    font();
    const width=Math.max(...parts.map(s=>ctx.measureText(s).width)),height=size*1.18*parts.length;
    const margin=width/2+size*.1;
    const x=Math.max(margin,Math.min(w-margin,line.x*w));
    const y=Math.max(height/2,Math.min(h-height/2,line.y*h));
    ctx.fillStyle=line.ink;
    const rgb=parseInt(line.ink.slice(1),16);
    ctx.strokeStyle=((rgb>>16)*.3+((rgb>>8)&255)*.59+(rgb&255)*.11)>132?'#171717':'white';
    ctx.lineWidth=size*.145;
    parts.forEach((part,p)=>{
      const baseline=y+(p-(parts.length-1)/2)*size*1.18+size*.04;
      if(line.outline)ctx.strokeText(part,x,baseline);
      ctx.fillText(part,x,baseline);
    });
    bounds.push({i,x,y,width,height});
  });
  return bounds;
}
function render(){
  boxes=paint(preview,frame);
  if(current.delays){
    $('scrub').value=frame;
    const seconds=n=>(current.delays.slice(0,n).reduce((a,b)=>a+b,0)/1000).toFixed(1);
    $('time').textContent=seconds(frame)+' / '+seconds(current.delays.length)+' s';
  }
}
let lastThumb=-1;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
function tick(now){
  if(playing&&now>=next&&!$('dialog').open){
    frame=(frame+1)%current.delays.length;next=now+current.delays[frame];render();
  }
  const n=Math.floor(now/100)%20;
  if(!reduce.matches&&lastThumb!==n&&!$('dialog').open){
    lastThumb=n;
    document.querySelectorAll('[data-motion]').forEach(c=>{
      const r=c.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)drawSource(c.getContext('2d'),templates[c.dataset.motion],n,320,320);
    });
  }
  requestAnimationFrame(tick);
}
function selectLine(i,seek=false){
  selected=i;
  const line=lines[i];
  [...$('captions').children].forEach((row,j)=>row.classList.toggle('active',i===j));
  $('color').value=line.ink;$('ink').style.background=line.ink;
  $('outline').setAttribute('aria-pressed',line.outline);
  $('font').selectedIndex=line.font;$('pos').selectedIndex=line.pos;
  $('value').textContent=$('size').value=line.size;
  if(seek&&current.delays){
    setPlaying(false);frame=Math.ceil(i*current.delays.length/lines.length);render();
  }
}
function fields(){
  $('captions').replaceChildren();
  lines.forEach((line,i)=>{
    const row=document.createElement('div');
    row.className='caption';
    row.innerHTML=(current.delays?'<small>第 '+(i+1)+' 段</small>':'')+
      '<textarea maxlength="80" rows="1" placeholder="输入表情文字" aria-label="表情文字 '+(i+1)+'"></textarea><small class="counter"></small>'+
      (lines.length>1?'<button aria-label="删除第 '+(i+1)+' 句">'+icon('close',16)+'</button>':'');
    const input=row.querySelector('textarea');
    input.value=line.text;
    function count(){
      row.querySelector('.counter').textContent=input.value.length+'/80';
      input.rows=Math.min(4,input.value.split('\n').length);
      if(input.clientHeight&&input.scrollHeight>input.clientHeight)input.rows=Math.min(4,Math.ceil(input.scrollHeight/24));
    }
    input.oninput=()=>{
      line.text=input.value;
      if(current.cat===1&&!line.manualStroke&&(line.text.includes('\n')||Array.from(line.text).length>13)){
        line.outline=true;
        $('outline').setAttribute('aria-pressed',true);
      }
      count();render();
    };
    input.onfocus=()=>selectLine(i,true);
    input.onclick=()=>{if(current.delays&&playing)selectLine(i,true)};
    const remove=row.querySelector('button');
    if(remove)remove.onclick=()=>{lines.splice(i,1);selected=Math.min(i,lines.length-1);fields();selectLine(selected,true);render()};
    $('captions').append(row);count();
  });
  $('add').disabled=lines.length>=Math.min(current.delays?.length||4,6);
  $('add').innerHTML=icon('plus')+(current.delays?'添加分段':'添加文字');
  selectLine(selected);
}
$('random').onclick=()=>{
  const input=$('captions').children[selected].querySelector('textarea');
  const data=phrases.filter(t=>t!==input.value);
  input.value=data[Math.floor(Math.random()*data.length)];input.oninput();selectLine(selected,true);
};
$('add').onclick=()=>{
  const extra={...lines[selected],text:'',x:.5};
  if(!current.delays){
    extra.y=[.13,.5,.31,.69,.87].find(y=>lines.every(l=>Math.abs(l.y-y)>.1))||.5;
    extra.pos=extra.y===.13?0:extra.y===.5?1:3;extra.outline=true;
  }
  lines.push(extra);selected=lines.length-1;fields();$('captions').lastChild.querySelector('textarea').focus();render();
};
$('format').onclick=()=>{$('styles').hidden=!$('styles').hidden;$('format').setAttribute('aria-pressed',!$('styles').hidden)};
$('color').oninput=()=>{lines[selected].ink=$('color').value;$('ink').style.background=$('color').value;render()};
$('outline').onclick=()=>{
  const line=lines[selected];line.manualStroke=true;line.outline=!line.outline;
  selectLine(selected,true);render();
};
$('size').oninput=()=>{lines[selected].size=+$('size').value;$('value').textContent=$('size').value;render()};
$('font').onchange=()=>{lines[selected].font=$('font').selectedIndex;render()};
$('pos').onchange=()=>{
  const line=lines[selected];line.pos=$('pos').selectedIndex;
  line.x=.5;line.y=[.13,.5,current.cat===1 ? .91 : .86][line.pos];
  if(current.cat===1&&!line.manualStroke&&line.pos!==2)line.outline=true;
  selectLine(selected,true);render();
};
function point(e){
  const r=preview.getBoundingClientRect();
  return [(e.clientX-r.left)/r.width*preview.width,(e.clientY-r.top)/r.height*preview.height];
}
preview.onpointerdown=e=>{
  const [x,y]=point(e);
  const b=[...boxes].reverse().find(o=>Math.abs(x-o.x)<o.width/2+20&&Math.abs(y-o.y)<o.height/2+20);
  if(!b){if(current.delays)setPlaying(!playing);return}
  setPlaying(false);selectLine(b.i);
  drag={dx:x-b.x,dy:y-b.y};preview.setPointerCapture(e.pointerId);
};
preview.onpointermove=e=>{
  if(!drag)return;
  const [x,y]=point(e);
  const line=lines[selected],clamp=v=>Math.min(1,Math.max(0,v));
  line.x=clamp((x-drag.dx)/preview.width);line.y=clamp((y-drag.dy)/preview.height);
  if(current.cat===1&&!line.manualStroke&&line.y<.87){
    line.outline=true;$('outline').setAttribute('aria-pressed',true);
  }
  line.pos=$('pos').selectedIndex=3;render();
};
preview.onlostpointercapture=preview.onpointercancel=()=>{drag=null};
preview.title='拖动文字调整位置';
function taskLabel(label){
  $('save').querySelector('span').textContent=label||(current?.delays?'下载 GIF':'下载表情');
  busy=!!label;
  ['save','copy','zoom','upload'].forEach(key=>$(key).disabled=busy);
}
async function readFrames(file){
  if(file.size>25*1024*1024)throw Error('请选择 25 MB 以内的图片');
  if(file.type==='image/gif'){
    if(!window.ImageDecoder)return readGifFallback(file);
    const decoder=new ImageDecoder({data:await file.arrayBuffer(),type:file.type});
    const frames=[],delays=[];
    try{
      await decoder.tracks.ready;
      const count=decoder.tracks.selectedTrack.frameCount;
      if(count>150)throw Error('动图太长，请选择 150 帧以内的 GIF');
      for(let i=0;i<count;i++){
        const {image}=await decoder.decode({frameIndex:i});
        try{
          const scale=Math.min(1,420/Math.max(image.displayWidth,image.displayHeight),Math.sqrt(12000000/count/(image.displayWidth*image.displayHeight)));
          const c=document.createElement('canvas');
          c.width=Math.max(1,Math.round(image.displayWidth*scale));c.height=Math.max(1,Math.round(image.displayHeight*scale));
          c.getContext('2d').drawImage(image,0,0,c.width,c.height);frames.push(c);
          delays.push(Math.max(20,Math.round(image.duration/1000)||100));
        }finally{image.close()}
      }
      return {frames,delays:count>1?delays:null,aspect:frames[0].width/frames[0].height};
    }finally{decoder.close()}
  }
  const bitmap=await createImageBitmap(file);
  return {frames:[bitmap],aspect:bitmap.width/bitmap.height};
}
async function upload(file){
  if(!file||busy||$('dialog').open)return;
  if(!/^image\/(jpeg|webp|png|gif|avif)$/.test(file.type))return toast('请选择 JPG、PNG、WebP、AVIF 或 GIF 图片');
  request++;taskLabel('读取中…');
  try{
    const source=await readFrames(file);
    taskLabel('');
    openItem({...source,id:-1,cat:0,name:'自选图片',lines:['配上你的文字']});
    const input=$('captions').querySelector('textarea');input.focus();input.select();
    if(source.delays)setPlaying(true);
  }catch(error){toast(error.message.match(/[\u4e00-\u9fa5]/)?error.message:'图片无法读取，请换一张试试')}
  finally{
    taskLabel('');
    if(!current&&$('sheet').naturalWidth)openItem(templates[0],false);
  }
}
$('upload').onclick=()=>$('file').click();
$('file').onchange=e=>{upload(e.target.files[0]);e.target.value=''};
document.addEventListener('paste',e=>{
  if(e.clipboardData?.files.length){e.preventDefault();upload(e.clipboardData.files[0])}
});
window.ondragover=e=>{e.preventDefault();if(e.dataTransfer.types.includes('Files')&&!$('dialog').open)$('drop').hidden=false};
window.ondragleave=e=>{if(!e.relatedTarget)$('drop').hidden=true};
window.ondrop=e=>{e.preventDefault();$('drop').hidden=true;upload(e.dataTransfer.files[0])};
function still(){
  const temp=document.createElement('canvas');temp.width=preview.width;temp.height=preview.height;
  temp.getContext('2d').drawImage(preview,0,0);
  return new Promise((resolve,reject)=>temp.toBlob(b=>b?resolve(b):reject(Error('PNG 导出失败')),'image/png'));
}
async function exportBlob(){
  if(!current.delays)return still();
  taskLabel('生成中…');
  try{
    await new Promise(resolve=>setTimeout(resolve,40));
    const c=document.createElement('canvas');
    const scale=Math.min(420/640,Math.sqrt(12000000/current.delays.length/(preview.width*preview.height)));
    c.width=Math.max(1,Math.round(preview.width*scale));c.height=Math.max(1,Math.round(preview.height*scale));
    const ctx=c.getContext('2d',{willReadFrequently:true}),writer=new GifWriter(c.width,c.height);
    current.delays.forEach((delay,i)=>{paint(c,i);writer.addFrame(ctx.getImageData(0,0,c.width,c.height),delay)});
    return writer.finish();
  }finally{taskLabel('')}
}
function download(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='斗图工坊-'+name+(blob.type==='image/gif'?'.gif':'.png');
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
const db=new Promise(resolve=>{
  try{
    const req=indexedDB.open('doutu-gallery',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('works',{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);req.onerror=req.onblocked=()=>resolve(null);
  }catch{resolve(null)}
});
let memory=[];
async function historyStore(action,record){
  const d=await db;
  if(!d)return false;
  return new Promise(resolve=>{
    const tx=d.transaction('works',action==='getAll'?'readonly':'readwrite');
    const store=tx.objectStore('works');
    const request=action==='getAll'?store.getAll():store[action](record);
    tx.oncomplete=()=>resolve(request.result??true);
    tx.onabort=tx.onerror=()=>resolve(false);
  }).catch(()=>false);
}
async function remember(blob,item){
  void ranking.record(item.id);
  const record={id:Date.now(),name:item.name,blob};
  memory.unshift(record);memory=memory.slice(0,24);
  if(!await historyStore('put',record))return toast('当前浏览器仅在本次打开期间保留作品');
  const records=await historyStore('getAll');
  if(records)for(const old of records.slice(0,-24))await historyStore('delete',old.id);
}
$('save').onclick=async()=>{
  try{
    const item=current,blob=await exportBlob();
    download(blob,item.name);toast('已生成 '+(blob.type==='image/gif'?'GIF 动图':'PNG 图片'));await remember(blob,item);
  }catch{toast('导出失败，请尝试较小的图片或较短的动图')}
};
const urls=[];
function openDialog(title,history=false){
  $('dialogTitle').textContent=title;$('content').replaceChildren();
  $('content').className=history?'history':'';
  if(!$('dialog').open)$('dialog').showModal();
}
function picture(blob){
  const img=new Image();img.src=URL.createObjectURL(blob);urls.push(img.src);img.alt='生成的表情';return img;
}
function showResult(blob,title,item){
  openDialog(title);const button=document.createElement('button');
  button.textContent=blob.type==='image/gif'?'下载 GIF':'下载图片';button.className='yellow button';
  button.onclick=()=>{download(blob,item.name);remember(blob,item)};
  $('content').append(picture(blob),button);
}
$('zoom').onclick=async()=>{
  const item=current;
  try{showResult(await exportBlob(),'预览表情',item)}catch{toast('无法生成预览')}
};
$('copy').onclick=async()=>{
  const item=current,png=still();
  try{
    await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
    toast('已复制，可直接粘贴到聊天框');await remember(await png,item);
  }catch{showResult(await png,'请右键或长按图片复制',item)}
};
$('close').onclick=()=>$('dialog').close();
$('dialog').onclose=()=>{urls.splice(0).forEach(url=>URL.revokeObjectURL(url));$('content').replaceChildren()};
$('works').onclick=async()=>{
  openDialog('我的作品');
  const records=(await historyStore('getAll')||[...memory].reverse()).reverse();
  if(!$('dialog').open)return;
  if(!records.length){$('content').innerHTML='<p class="empty">下载或复制表情后，最近 24 个作品会保存在此浏览器中。</p>';return}
  $('content').className='history';
  for(const record of records){
    const div=document.createElement('div');div.className='work';
    div.innerHTML='<div><button>下载</button><button>删除</button></div>';
    div.prepend(picture(record.blob));
    const [save,remove]=div.querySelectorAll('button');
    save.onclick=()=>download(record.blob,record.name);
    remove.onclick=async()=>{
      if(remove.textContent==='删除'){remove.textContent='确认删除';return}
      if(await db&&!await historyStore('delete',record.id)){remove.textContent='删除失败';return}
      memory=memory.filter(r=>r.id!==record.id);div.remove();
      if(!$('content').childElementCount)$('dialog').close();
    };
    $('content').append(div);
  }
};
if(initialCounts===null)void ranking.refresh();
else gallery(true);
window.addEventListener('focus',ranking.refresh);
setInterval(()=>{if(!document.hidden)void ranking.refresh()},60000);
requestAnimationFrame(tick);
sheetReady.then(()=>{if(!current)openItem(templates[0],false)}).catch(e=>{console.error(e);toast('模板加载失败，请重新打开文件')});
