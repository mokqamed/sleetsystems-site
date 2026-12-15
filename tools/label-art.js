// Artwork for the two custom-stock previews. Layout units are printer dots at
// 203 dpi. The sample food and its nutrition values are fictional.
import {encode128} from '../assets/label-engine/code128.js';
import {money} from './checkout.js';

const ink = '#101010';
const paper = '#fffef9';
const width = 609;

function print(g, value, x, y, size, {bold=false, align='left', tracking=0, fit, reverse=false, weight=0}={}) {
  g.save();
  g.font = (bold ? '700 ' : '400 ') + size + 'px TestStore, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = tracking + 'px';
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillStyle = reverse ? paper : ink;
  g.translate(x, y);
  const actual = g.measureText(value).width;
  if (fit && actual > fit) g.scale(fit / actual, 1);
  if (weight) {
    g.lineWidth = weight;
    g.strokeStyle = g.fillStyle;
    g.lineJoin = 'round';
    g.strokeText(value, 0, 0);
  }
  g.fillText(value, 0, 0);
  g.restore();
  return fit ? Math.min(fit,actual) : actual;
}

function nutrition(g) {
  const left = 33, right = width-left;
  const heavy = {bold:true};
  const end = {bold:true,align:'right'};
  const rule = (y,thickness=2,indent=0) => g.fillRect(left+indent,y,right-left-indent,thickness);

  print(g,'Golden Oat Granola',18,53,40,{...heavy,tracking:-1});
  g.fillRect(463,18,128,42);
  print(g,'SAMPLE',528,48,24,{...heavy,align:'center',tracking:1.5,reverse:true});
  g.lineWidth=4;
  g.strokeRect(20,74,569,965);
  print(g,'Nutrition Facts',304.5,152,86,{...heavy,align:'center',tracking:-1.7,fit:545,weight:1.7});
  rule(164,3);
  print(g,'About 8 servings per container',left,198,30);
  print(g,'Serving size',left,239,36,heavy);
  print(g,'1/2 cup (43g)',right,239,36,end);
  rule(252,20);
  print(g,'Amount per serving',left,302,26,heavy);
  print(g,'Calories',left,361,67,{...heavy,tracking:-2,weight:1});
  print(g,'190',right,361,76,{...end,tracking:-2,weight:1});
  rule(374,10);
  print(g,'% Daily Value*',right,414,26,end);

  // Percentages illustrate the same serving throughout the panel.
  const fields = [
    ['Total Fat','7g','9%'],
    ['Saturated Fat','1g','5%',27],
    ['Trans Fat','0g','',27],
    ['Cholesterol','0mg','0%'],
    ['Sodium','90mg','4%'],
    ['Total Carbohydrate','28g','10%'],
    ['Dietary Fiber','3g','11%',27],
    ['Total Sugars','8g','',27],
    ['Includes 7g Added Sugars','','14%',54],
    ['Protein','4g','']
  ];
  fields.forEach(([name,amount,percent,indent=0],i)=>{
    const y=423+i*39;
    rule(y,2,indent>27?54:0);
    const w=print(g,name,left+indent,y+30,29,{bold:!indent});
    if(amount)print(g,amount,left+indent+w+9,y+30,29);
    if(percent)print(g,percent,right,y+30,29,end);
  });
  rule(813,14);
  [
    ['Vitamin D 0mcg','0%'],
    ['Calcium 50mg','4%'],
    ['Iron 1.8mg','10%'],
    ['Potassium 190mg','4%']
  ].forEach(([name,percent],i)=>{
    const y=827+i*33;
    if(i)rule(y);
    print(g,name,left,y+26,25);
    print(g,percent,right,y+26,25,{align:'right'});
  });
  rule(960,6);
  print(g,'* % DV shows how much a nutrient in one serving',left,994,23,{fit:right-left});
  print(g,'contributes to a 2,000-calorie daily diet.',left+17,1022,23,{fit:right-left-17});
  print(g,'INGREDIENTS',19,1076,24,{...heavy,tracking:1});
  print(g,'Rolled oats, almonds, honey, sunflower oil,',19,1108,26,{fit:571});
  print(g,'cinnamon and sea salt.',19,1138,26);
  g.fillRect(19,1155,571,3);
  print(g,'Contains almonds',19,1191,25,heavy);
  print(g,'NET WT 12 OZ (340 g)',590,1191,23,end);
}

const flavors = {
  'Granola':'Honey & almond',
  'Sparkling Water':'Sicilian lemon',
  'Ground Coffee':'Medium roast'
};

function sign(g,product) {
  const center = {bold:true,align:'center'};
  const flavor=flavors[product.name];
  const detail=[flavor,product.pack].filter(Boolean).join('   •   ');
  print(g,product.name,304.5,78,74,{...center,tracking:-1.8,fit:555,weight:1.6});
  print(g,detail.toUpperCase(),304.5,126,28,{...center,tracking:2.2,fit:554});
  g.fillRect(20,144,569,54);
  g.fillRect(303,198,3,119);
  for(const [x,label,amount] of [[161,'CASH',product.cash],[448,'CARD',product.card]]){
    print(g,label,x,184,37,{...center,tracking:3,reverse:true});
    print(g,money(amount),x,295,100,{...center,tracking:-3.5,fit:255,weight:2});
  }
  g.fillRect(20,317,569,4);

  // The register's Code 128 encoder, using whole dots for each module.
  const runs=encode128(product.code);
  if(!runs)return;
  const modules=runs.reduce((a,b)=>a+b,0);
  const unit=Math.floor(367/(modules+20));
  let x=Math.round(203-modules*unit/2);
  runs.forEach((n,i)=>{
    if(i%2===0)g.fillRect(x,339,n*unit,45);
    x+=n*unit;
  });
  print(g,product.code,583,371,26,{align:'right',tracking:1.2,fit:192});
}

export function drawLabel(g,kind,product) {
  const height=kind==='nutrition'?1218:406;
  g.save();
  g.scale(g.canvas.width/width,g.canvas.height/height);
  g.fillStyle=paper;
  g.fillRect(0,0,width,height);
  g.fillStyle=g.strokeStyle=ink;
  if(kind==='nutrition')nutrition(g);
  else if(kind==='sign')sign(g,product);
  g.restore();
}
