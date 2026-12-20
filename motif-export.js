// SVG <desc> and PNG international text carry the same UTF-8 credit note.
(() => {
  "use strict";
  const M=window.MuseumMaterials, engine=window.MuseumPatterns;
  function pngCredit(blob,credit){
    // Insert iTXt immediately after IHDR, before image data. No external encoder required.
    const text=new TextEncoder().encode("Description\0\0\0\0\0"+credit);
    const chunk=new Uint8Array(12+text.length);
    const view=new DataView(chunk.buffer);
    view.setUint32(0,text.length);
    chunk.set([105,84,88,116],4);
    chunk.set(text,8);
    let crc=-1;
    for(let i=4;i<chunk.length-4;i++){
      crc^=chunk[i];
      for(let n=0;n<8;n++)crc=(crc>>>1)^((crc&1)?0xEDB88320:0);
    }
    view.setUint32(8+text.length,~crc);
    return new Blob([blob.slice(0,33),chunk,blob.slice(33)],{type:"image/png"});
  }
  async function file(r,kind,unit,size) {
    const credit=M.attribution(r);
    if(kind==="txt")return new Blob(["\uFEFF"+credit],{type:"text/plain;charset=utf-8"});
    if(![1200,2400,3600].includes(size) || !["svg","png"].includes(kind))throw Error("未知格式");
    const tile=engine.compose(r);
    const svg=engine.svg(r,tile,{unit,width:size,credit});
    const blob=new Blob([svg],{type:"image/svg+xml;charset=utf-8"});
    if(kind==="svg")return blob;
    const src=URL.createObjectURL(blob);
    try {
      const img=new Image();
      img.src=src;await img.decode();
      const canvas=document.createElement("canvas");
      canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
      canvas.getContext("2d").drawImage(img,0,0);
      const png=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if(!png)throw Error("PNG 生成失败");
      return pngCredit(png,credit);
    } finally {URL.revokeObjectURL(src);}
  }
  async function download(r,kind,unit,size){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(await file(r,kind,unit,size));
    const suffix=kind==="txt"?"署名与许可":(unit?"循环单元":"图案")+(r.clear?"-透明":"");
    a.download="蝴蝶标本馆-"+M.styles[r.style]+"-"+suffix+"."+kind;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  window.MuseumMotifExport=Object.freeze({download,file});
})();
