import {money} from './checkout.js';

// TestStore's 1920 × 1080 register runs at 0.875 px per Android dp.
// Layout: activity_shelf_labels.xml, panel_shelf_scan.xml and item_scan_log.xml.
const ink='#0c2c40', muted='#536878', blue='#0077b6', control='#e9edf0';
function text(g, value, x, y, size=18, color=ink, align='left', bold=false) {
  g.font=(bold?'700 ':'400 ')+size+'px TestStore, sans-serif';
  g.textAlign=align;
  g.fillStyle=color;
  g.fillText(value,x,y);
}
function box(g,x,y,w,h,color=control,r=7) {
  g.fillStyle=color;
  g.beginPath();
  g.roundRect(x,y,w,h,r);
  g.fill();
}
function segments(g,y,labels,active) {
  const step=879/labels.length;
  box(g,49,y,879,53);
  labels.forEach((title,i)=>{
    const x=49+i*step;
    if(i===active)box(g,x,y,step,53,blue,i?[0,7,7,0]:[7,0,0,7]);
    text(g,title,x+step/2,y+33,18,i===active?'white':muted,'center');
  });
}
function picker(g,y,name,value) {
  text(g,name,992,y+17);
  box(g,992,y+32,879,53);
  text(g,value,1010,y+65);
  g.strokeStyle=muted;
  g.lineWidth=2;
  g.stroke(new Path2D('M1838 '+(y+56)+'l5 5 5-5'));
}

// The printed canvas is also the on-screen label. Before the first scan,
// ShelfLabelsActivity supplies "Item name", zero cents and no barcode.
function preview(g,item,{art,width=2.25,height=1.25}) {
  const scale=Math.min(140,300/width,300/height)*.875;
  const w=Math.floor(width*scale),h=Math.floor(height*scale);
  g.save();
  g.translate(Math.round(1431.5-w/2),161+Math.max(0,(84-h)/2));
  if(art&&item){
    g.drawImage(art,0,0,w,h);
  }else{
    g.scale(w/1080,h/600);
    text(g,item?.name??'Item name',50,115,item?.name.length>11?61:80,'#101010','left',true);
    text(g,item?.pack??'',53,201,48,ink);
    text(g,'CASH',1018,96,43,'#222','right',true);
    text(g,money(item?.cash??0),1024,239,136,'#111','right',true);
    text(g,'CARD',1018,385,43,'#222','right',true);
    text(g,money(item?.card??0),1024,529,136,'#111','right',true);
    if(item) text(g,item.code,290,520,48,'#131313','center');
  }
  g.restore();
  return 161+Math.max(84,h)+14;
}

// The native continuous scan log shows the name and barcode without a thumbnail.
// Options use inches for width and height and a CanvasImageSource for art.
export function shelfScreen(g,source,product,photo,state,options={}) {
  g.save();
  g.textBaseline='alphabetic';
  g.lineJoin=g.lineCap='round';
  g.fillStyle='#f0f9ff';
  g.fillRect(0,0,1920,1080);
  // The same status bar and anonymized sample identity as the cashier display.
  g.drawImage(source,1505,2,115,32,1585,2,115,32);
  g.drawImage(source,1708,2,23,32,1814,2,23,32);
  text(g,'Your Store · TestStore',28,23,16);
  text(g,'Label printer',1702,23,16);
  text(g,'Cashier',1840,23,16);
  box(g,28,54,53,53);
  g.fillStyle=ink;
  g.fill(new Path2D('M62 79H50l5-5-1.4-1.4-7.4 7.4 7.4 7.4L55 86l-5-5h12Z'));
  text(g,'Shelf labels',98,90,28,ink,'left',true);

  box(g,28,140,921,912,'white');
  box(g,971,140,921,912,'white');
  segments(g,161,['Product','Manual','Scan'],2);
  segments(g,242,['Print each scan','Make a list'],0);
  text(g,'Scan a product barcode',488,329,16,muted,'center');
  const item=state==='ready'?null:product;
  if(item){
    text(g,item.name,53,366,16,ink,'left',true);
    text(g,item.code,53,386,16,muted);
    if(state==='printed'){
      box(g,857,356,68,24,'#43a047');
      text(g,'Printed',891,374,16,'white','center');
    }
  }

  const y=preview(g,item,options);
  picker(g,y,'Label design','★ '+(options.title??'Classic retail'));
  picker(g,y+106,'Label size',(options.width??2.25)+' x '+(options.height??1.25)+' in');
  text(g,'Use a different size',992,y+245);
  box(g,1158,y+233,31,12,'#bdbdbd',6);
  g.save();
  g.shadowColor='#0005';g.shadowBlur=3;g.shadowOffsetY=1;
  box(g,1156,y+230,18,18,'#fafafa',9);
  g.restore();
  text(g,'Copies',992,y+299);
  box(g,992,y+311,53,53);
  text(g,'-',1018,y+344,18,ink,'center');
  text(g,'1',1080,y+345,21,ink,'center');
  box(g,1115,y+311,53,53);
  text(g,'+',1141,y+344,18,ink,'center');
  box(g,992,y+378,879,53,blue);
  text(g,'Print',1431,y+411,18,'white','center');
  g.restore();
}
