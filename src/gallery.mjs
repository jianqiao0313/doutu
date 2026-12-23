// 服务端首屏、浏览器翻页和离线版共用同一份模板定义和卡片结构。
export function createLibrary(catalog,motionTemplates){
  const icons = {
    upload:'M12 16V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5',
    folder:'M3 7V5q0-2 2-2h5l3 4h6q2 0 2 2v10q0 2-2 2H5q-2 0-2-2ZM3 10h18',
    search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
    reset:'M3 4v6h6M3 10a9 9 0 1 1 1.6 8',
    heart:'M20.6 5.3c-2.5-2.5-6.2-2-8.6.8C9.6 3.3 5.9 2.8 3.4 5.3c-2.1 2.1-2 5.8.2 8L12 21l8.4-7.7c2.2-2.2 2.3-5.9.2-8Z',
    zoom:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
    plus:'M4 12h16M12 4v16',close:'M5 5l14 14M19 5 5 19',check:'m5 12 5 5 9-10',
    format:'M3 7h10m4 0h4M3 17h4m4 0h10M13 4v6m-6 4v6',
    shuffle:'M3 6h2q3 0 5 3m4 6q2 3 5 3h2m-3-3 3 3-3 3M3 18h2c6 0 8-12 14-12h2m-3-3 3 3-3 3',
    copy:'M9 8h10q2 0 2 2v9q0 2-2 2H9q-2 0-2-2v-9q0-2 2-2ZM3 16V5q0-2 2-2h11',
    download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
    play:'M6 4v16l14-8Z',pause:'M8 5v14m8-14v14',back:'m15 5-7 7 7 7'
  };
  const icon=(key,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
  const cats=['全部','熊猫头','萌宠','卡通','动图','影视','经典','收藏'];
  const base=[
   ['熊猫头双手合十','拜托帮个忙'],['熊猫头愤怒打电话','喂？你再说一遍'],['熊猫头点赞','你可真是个天才'],['熊猫头接受采访','我一般不笑'],
   ['熊猫头疑惑','你认真的？'],['熊猫头偷笑','除非忍不住'],['熊猫头打工中','好的，收到'],['熊猫头大哭','我太难了'],
   ['震惊橘猫','还有这种事？'],['柴犬的眼神','我就静静地看着你'],['猫猫躺平','今天就到这吧'],['快乐小狗','好耶！'],
   ['喝咖啡的鸭','问题不大'],['暴躁兔兔','不干啦！'],['加班青蛙','明天再说'],['指指点点','说的就是你']
  ].map(([name,line],id)=>({id,name,lines:[line],cat:id<8?1:id<12?2:3}));
  const templates=base.concat(motionTemplates.map((m,i)=>({...m,id:16+i,cat:4,delays:Array(20).fill(100)})));
  for(const item of catalog){
    templates.push({...item,id:templates.length,cat:cats.indexOf(item.category),
      lines:item.layout?.map(row=>row[0])||[item.caption]});
  }
  const featured=[0,200,201,16,202,203,204,21,205,206,207,22,208,209,210,211,1,23];
  // 收藏使用原始编号，调整展示顺序时只移动编号。
  const byRelease=templates.slice(200).concat(templates.slice(0,200));
  const order=featured.concat(byRelease.map(t=>t.id).filter(id=>!featured.includes(id)));
  const pageSize=18;
  const isMotion=item=>!!(item.draw||item.animated);
  const escapeHTML=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
  const filters=cats.map((label,i)=>'<button aria-pressed="'+(i===0)+'">'+(i===7?icon('heart',16):'')+label+'</button>').join('');
  function cardHTML(item,count,selected){
    const src=item.src&&!item.src.startsWith('data:')?' src="'+escapeHTML(item.src)+'"':'';
    const image=item.src?'<img alt="" loading="lazy" decoding="async"'+src+'>':'<canvas width="320" height="320"></canvas>';
    return '<button class="card" data-id="'+item.id+'" aria-pressed="'+selected+'">'+
      '<span class="thumb '+(item.cat>1?'color':'')+'">'+image+
      (isMotion(item)?'<span class="badge">GIF</span>':'')+
      '<span class="mark"'+(selected?'':' hidden')+'>'+icon('check',17)+'</span></span>'+
      '<span class="card-label"><span class="name">'+escapeHTML(item.name)+'</span><small>生成 '+count+' 次</small></span></button>';
  }
  return {templates,order,cats,icon,pageSize,isMotion,filters,cardHTML};
}
