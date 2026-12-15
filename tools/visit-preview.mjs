// Isolated preview. No Firestore, notifications, production accounts or tracking.
import {createServer} from 'node:http';
import {createReadStream,existsSync,mkdtempSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {visit} from '../lib/visits.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const db=new DatabaseSync(join(mkdtempSync(join(tmpdir(),'sleet-demo-')),'calendar.sqlite'));
// Keep only time slots for this test session.
db.exec('CREATE TABLE appointments (slot TEXT PRIMARY KEY)');
// Test contact details disappear when this process exits. No file or network writes.
const leads=new DatabaseSync(':memory:');
leads.exec('CREATE TABLE pricing (request TEXT NOT NULL)');
const calendar={
  savePricing:record=>leads.prepare('INSERT INTO pricing VALUES (?)').run(JSON.stringify(record)),
  taken:()=>new Set(db.prepare('SELECT slot FROM appointments').all().map(r=>r.slot)),
  reserve:record=>!!db.prepare('INSERT OR IGNORE INTO appointments VALUES (?)').run(record.slot).changes
};
const port=Number(process.env.PORT||4381);
const local='http://127.0.0.1:'+port;
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.ttf':'font/ttf','.mp4':'video/mp4','.glb':'model/gltf-binary'};
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const send=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body))};
  if(req.headers.host!=='127.0.0.1:'+port)return send(403,{});
  const {pathname}=new URL(req.url,local);
  if(pathname==='/api/store-visit'&&req.method==='POST'){
    if(req.headers.origin!==local)return send(403,{});
    let action;
    try{
      let data='';
      for await(const chunk of req){data+=chunk;if(data.length>5000)return send(413,{})}
      const payload=JSON.parse(data);
      action=payload?.action;
      const result=await visit(payload,calendar);
      send(result.status,result.body);
    }catch{
      send(503,{error:action==='pricing'?'Unable to save this preview request. Try again.':'Address lookup unavailable. Try again or call 914-924-2638.'});
    }
    return;
  }
  if(!['GET','HEAD'].includes(req.method))return send(405,{});
  if(pathname.startsWith('/_vercel/')){res.writeHead(204);res.end();return}
  if(/^\/(login|activate|forgot-password)\/?$/.test(pathname)){res.writeHead(302,{Location:'https://www.sleetpos.com'+pathname});res.end();return}
  const route=pathname.replace(/\/$/,'');
  let file;
  if(/^\/(assets|fonts)\/[a-zA-Z0-9_./-]+$/.test(pathname))file=pathname.slice(1);
  else if(/^\/(privacy|terms)$/.test(route))file=route.slice(1)+'/index.html';
  else if(!route||/^\/(book|dual-pricing|features|signup|support|websites|partnerships|store-signage)$/.test(route))file='product'+route+'/index.html';
  if(!file||file.includes('..'))return send(404,{});
  const path=resolve(root,file);
  if(!existsSync(path)||!statSync(path).isFile())return send(404,{});
  // Media players use byte ranges for seeking and for Safari's initial probe.
  const size=statSync(path).size;
  const headers={'Content-Type':types[extname(path)]||'application/octet-stream',
    'Content-Length':size,'Accept-Ranges':'bytes'};
  let part;
  const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
  if(req.method==='GET'&&range&&(range[1]||range[2])){
    const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]));
    const end=range[1]&&range[2]?Math.min(size-1,Number(range[2])):size-1;
    if(start>end){
      res.writeHead(416,{'Content-Range':'bytes */'+size});
      return res.end();
    }
    part={start,end};
    headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
    headers['Content-Length']=end-start+1;
  }
  res.writeHead(part?206:200,headers);
  if(req.method==='HEAD')return res.end();
  const fileStream=createReadStream(path,part);
  res.on('close',()=>fileStream.destroy());
  fileStream.on('error',()=>res.destroy()).pipe(res);
}).listen(port,'127.0.0.1',()=>console.log('Local SleetPOS review at '+local));
