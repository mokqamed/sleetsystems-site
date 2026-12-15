import {readFileSync} from 'node:fs';
import {crc32, deflateSync, inflateSync} from 'node:zlib';

// A locally rendered 480 × 600 RGB phone and the Manrope glyph opacity masks.
// No merchant data or remote assets are used in the template. The same small
// renderer can draw the pass in a browser preview or on the email server.
const width=480, height=600;
let template;
function loadTemplate() {
  if (!template) {
    const data=inflateSync(readFileSync(new URL('./wallet-art.bin',import.meta.url)),{maxOutputLength:2000000});
    const n=data.indexOf(10);
    if (n<0 || data.length-n-1!==width*height*3) throw Error('Invalid phone template');
    const glyphs=JSON.parse(data.toString('utf8',0,n));
    for (const entry of Object.values(glyphs)) entry[1]=Buffer.from(entry[1],'base64');
    template={glyphs,pixels:data.subarray(n+1)};
  }
  return template;
}

// Unsupported scripts still get their full store name as live email text.
export function letterPass(rgb,glyphs,store) {
  const measure=s=>Array.from(s).reduce((w,c)=>w+glyphs[c][0],0);
  const label=store && [...store].every(c=>glyphs[c]) ? store : 'Store rewards';
  const lines=[label];
  if (measure(label)>203 && label.includes(' ')) {
    let best=measure(label);
    for (let i=1;i<label.length-1;i++) {
      if (label[i]!==' ') continue;
      const a=label.slice(0,i), b=label.slice(i+1);
      const score=Math.max(measure(a),measure(b));
      if (score<best) { best=score;lines[0]=a;lines[1]=b; }
    }
  }
  if (Math.max(...lines.map(measure))>325) lines.splice(0,lines.length,'Store rewards');
  const scale=Math.min(lines.length===1?1:.88,178/Math.max(...lines.map(measure)));
  for (const [index,line] of lines.entries()) {
    let x=Math.round(170.5-measure(line)*scale/2);
    const y=Math.round(175+(lines.length===1?0:index===0?-10:10)-16*scale);
    for (const c of line) {
      const [advance,mask]=glyphs[c];
      const stride=advance+4;
      for (let j=0;j<32*scale;j++) {
        for (let i=0;i<stride*scale;i++) {
          const opacity=mask[Math.floor(j/scale)*stride+Math.floor(i/scale)]/255;
          if (!opacity) continue;
          const pixel=((y+j)*480+Math.round(x-2*scale)+i)*3;
          for(let k=pixel;k<pixel+3;k++)rgb[k]=Math.round(rgb[k]+(255-rgb[k])*opacity);
        }
      }
      x+=advance*scale;
    }
  }
}

// Truecolor, non-interlaced PNG. Each row uses the horizontal Sub filter.
function chunk(type,data) {
  const result=Buffer.alloc(12+data.length);
  result.writeUInt32BE(data.length);
  result.write(type,4,'ascii');
  data.copy(result,8);
  result.writeUInt32BE(crc32(result.subarray(4,-4)),result.length-4);
  return result;
}
function encode(rgb) {
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width); header.writeUInt32BE(height,4);
  header[8]=8; header[9]=2;
  const row=width*3;
  const filtered=Buffer.alloc(height*(row+1));
  for (let y=0;y<height;y++) {
    const base=y*(row+1);
    filtered[base]=1;
    for(let i=0;i<row;i++) {
      const pixel=y*row+i;
      filtered[base+i+1]=rgb[pixel]-(i<3?0:rgb[pixel-3]);
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(filtered)),chunk('IEND',Buffer.alloc(0))]);
}

export function walletArt(store) {
  const {glyphs,pixels}=loadTemplate();
  const rgb=Buffer.from(pixels);
  letterPass(rgb,glyphs,store);
  return {filename:'store-rewards.png',content_id:'store-rewards',content:encode(rgb).toString('base64')};
}
