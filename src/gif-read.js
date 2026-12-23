'use strict';

(function(){
  const MAX_FILE_BYTES=25*1024*1024;
  const MAX_UPLOAD_FRAMES=150;
  const MAX_BUNDLED_FRAMES=200;
  const MAX_DIMENSION=4096;
  const MAX_SOURCE_PIXELS=4*1024*1024;
  const MAX_OUTPUT_PIXELS=12000000;

  function invalid(message){
    throw Error(message||'GIF 图片无法读取');
  }

  function readSubBlocks(bytes,state,collect){
    const chunks=[];
    let length=0;
    while(true){
      if(state.pos>=bytes.length)invalid();
      const size=bytes[state.pos++];
      if(!size)break;
      if(state.pos+size>bytes.length)invalid();
      if(collect){
        chunks.push(bytes.subarray(state.pos,state.pos+size));
        length+=size;
      }
      state.pos+=size;
    }
    if(!collect)return null;
    const result=new Uint8Array(length);
    let offset=0;
    for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}
    return result;
  }

  function readPalette(bytes,state,size){
    const length=size*3;
    if(state.pos+length>bytes.length)invalid();
    const palette=bytes.subarray(state.pos,state.pos+length);
    state.pos+=length;
    return palette;
  }

  function lzwDecode(data,minCodeSize,expected){
    if(minCodeSize<2||minCodeSize>8)invalid();
    const clear=1<<minCodeSize,end=clear+1;
    const prefix=new Uint16Array(4096),suffix=new Uint8Array(4096),stack=new Uint8Array(4097);
    for(let i=0;i<clear;i++)suffix[i]=i;
    const output=new Uint8Array(expected);
    let bit=0,codeSize=minCodeSize+1,next=end+1,old=-1,first=0,out=0;
    const code=()=>{
      if(bit+codeSize>data.length*8)return -1;
      let value=0;
      for(let i=0;i<codeSize;i++)value|=((data[(bit+i)>>3]>>((bit+i)&7))&1)<<i;
      bit+=codeSize;
      return value;
    };
    while(out<expected){
      let current=code();
      if(current<0)break;
      if(current===clear){codeSize=minCodeSize+1;next=end+1;old=-1;continue}
      if(current===end)break;
      if(old<0){
        if(current>=clear)invalid();
        output[out++]=first=current;old=current;continue;
      }
      const incoming=current;
      let top=0;
      if(current===next){stack[top++]=first;current=old}
      else if(current>next)invalid();
      while(current>=clear){
        if(current>=next||top>=4096)invalid();
        stack[top++]=suffix[current];current=prefix[current];
      }
      first=suffix[current];stack[top++]=first;
      while(top&&out<expected)output[out++]=stack[--top];
      if(next<4096){
        prefix[next]=old;suffix[next]=first;next++;
        if(next===(1<<codeSize)&&codeSize<12)codeSize++;
      }
      old=incoming;
    }
    if(out!==expected)invalid();
    return output;
  }

  function parse(bytes,bundled){
    const maxFrames=bundled?MAX_BUNDLED_FRAMES:MAX_UPLOAD_FRAMES;
    const state={pos:0};
    const byte=()=>{
      if(state.pos>=bytes.length)invalid();
      return bytes[state.pos++];
    };
    const word=()=>byte()|(byte()<<8);
    if(bytes.length<13)invalid();
    const signature=String.fromCharCode(...bytes.subarray(0,6));
    if(signature!=='GIF87a'&&signature!=='GIF89a')invalid();
    state.pos=6;
    const width=word(),height=word(),packed=byte(),background=byte();
    byte();
    if(!width||!height||width>MAX_DIMENSION||height>MAX_DIMENSION||width*height>MAX_SOURCE_PIXELS){
      invalid('GIF 尺寸过大，请选择更小的图片');
    }
    const globalPalette=packed&128?readPalette(bytes,state,1<<((packed&7)+1)):null;
    const frames=[];
    let control={delay:100,disposal:0,transparent:-1};
    while(state.pos<bytes.length){
      const marker=byte();
      if(marker===0x3b)break;
      if(marker===0x21){
        const label=byte();
        if(label===0xf9){
          if(byte()!==4)invalid();
          const flags=byte(),rawDelay=word(),transparent=byte();
          if(byte()!==0)invalid();
          control={
            // 小程序的短动图标记为 1 厘秒，按预览的节奏播放，避免快速闪动。
            delay:bundled&&rawDelay===1?100:Math.max(20,rawDelay*10||100),
            disposal:(flags>>2)&7,
            transparent:flags&1?transparent:-1
          };
        }else readSubBlocks(bytes,state,false);
        continue;
      }
      if(marker!==0x2c)invalid();
      const left=word(),top=word(),frameWidth=word(),frameHeight=word(),flags=byte();
      if(!frameWidth||!frameHeight||frameWidth>MAX_DIMENSION||frameHeight>MAX_DIMENSION||frameWidth*frameHeight>MAX_SOURCE_PIXELS){
        invalid('GIF 尺寸过大，请选择更小的图片');
      }
      const palette=flags&128?readPalette(bytes,state,1<<((flags&7)+1)):globalPalette;
      if(!palette)invalid();
      const minCodeSize=byte(),data=readSubBlocks(bytes,state,true);
      frames.push({left,top,width:frameWidth,height:frameHeight,interlaced:!!(flags&64),palette,minCodeSize,data,...control});
      if(frames.length>maxFrames)invalid('动图太长，请选择 '+maxFrames+' 帧以内的 GIF');
      control={delay:100,disposal:0,transparent:-1};
    }
    if(!frames.length)invalid();
    return {width,height,background,globalPalette,frames};
  }

  function rowOrder(height,interlaced){
    if(!interlaced)return null;
    const rows=[];
    for(const [start,step] of [[0,8],[4,8],[2,4],[1,2]])for(let y=start;y<height;y+=step)rows.push(y);
    return rows;
  }

  function fillRect(rgba,screenWidth,screenHeight,frame,color){
    const x0=Math.min(screenWidth,frame.left),y0=Math.min(screenHeight,frame.top);
    const x1=Math.min(screenWidth,frame.left+frame.width),y1=Math.min(screenHeight,frame.top+frame.height);
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const offset=(y*screenWidth+x)*4;
      rgba[offset]=color[0];rgba[offset+1]=color[1];rgba[offset+2]=color[2];rgba[offset+3]=color[3];
    }
  }

  function backgroundColor(parsed,frame){
    if(frame.transparent>=0||!parsed.globalPalette)return [0,0,0,0];
    const offset=parsed.background*3;
    if(offset+2>=parsed.globalPalette.length)return [0,0,0,0];
    return [parsed.globalPalette[offset],parsed.globalPalette[offset+1],parsed.globalPalette[offset+2],255];
  }

  function drawFrame(rgba,screenWidth,screenHeight,frame,indexes){
    const rows=rowOrder(frame.height,frame.interlaced);
    for(let storedY=0;storedY<frame.height;storedY++){
      const y=frame.top+(rows?rows[storedY]:storedY);
      if(y>=screenHeight)continue;
      for(let x=0;x<frame.width;x++){
        const targetX=frame.left+x,index=indexes[storedY*frame.width+x];
        if(targetX>=screenWidth||index===frame.transparent)continue;
        const color=index*3;
        if(color+2>=frame.palette.length)invalid();
        const offset=(y*screenWidth+targetX)*4;
        rgba[offset]=frame.palette[color];rgba[offset+1]=frame.palette[color+1];rgba[offset+2]=frame.palette[color+2];rgba[offset+3]=255;
      }
    }
  }

  function canvas(width,height){
    const result=document.createElement('canvas');result.width=width;result.height=height;return result;
  }

  async function readGifFallback(file,{bundled=false}={}){
    if(!file||typeof file.arrayBuffer!=='function')invalid();
    if(file.size>MAX_FILE_BYTES)invalid('请选择 25 MB 以内的图片');
    const buffer=await file.arrayBuffer();
    if(buffer.byteLength>MAX_FILE_BYTES)invalid('请选择 25 MB 以内的图片');
    const parsed=parse(new Uint8Array(buffer),bundled);
    const {width,height,frames:sourceFrames}=parsed;
    const scale=Math.min(1,420/Math.max(width,height),Math.sqrt(MAX_OUTPUT_PIXELS/sourceFrames.length/(width*height)));
    const outputWidth=Math.max(1,Math.round(width*scale)),outputHeight=Math.max(1,Math.round(height*scale));
    const sourceCanvas=canvas(width,height),sourceContext=sourceCanvas.getContext('2d');
    if(!sourceContext)invalid();
    const rgba=new Uint8ClampedArray(width*height*4),frames=[],delays=[];
    fillRect(rgba,width,height,{left:0,top:0,width,height},backgroundColor(parsed,sourceFrames[0]));
    let previous=null,restore=null;
    for(const frame of sourceFrames){
      if(previous){
        if(previous.disposal===2)fillRect(rgba,width,height,previous,backgroundColor(parsed,previous));
        else if(previous.disposal===3&&restore)rgba.set(restore);
      }
      restore=frame.disposal===3?rgba.slice():null;
      const indexes=lzwDecode(frame.data,frame.minCodeSize,frame.width*frame.height);
      drawFrame(rgba,width,height,frame,indexes);
      const pixels=sourceContext.createImageData(width,height);pixels.data.set(rgba);sourceContext.putImageData(pixels,0,0);
      const output=canvas(outputWidth,outputHeight),context=output.getContext('2d');
      if(!context)invalid();
      context.drawImage(sourceCanvas,0,0,outputWidth,outputHeight);
      frames.push(output);delays.push(frame.delay);previous=frame;
    }
    return {frames,delays:frames.length>1?delays:null,aspect:width/height};
  }

  window.readGifFallback=readGifFallback;
})();
