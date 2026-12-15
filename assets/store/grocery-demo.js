// Private preview. A design stays with the three sample products while this
// scene is open. It never saves a template or talks to a physical printer.
export const items=[
  ['water','Sparkling Water','12 fl oz',199,205,'012345678912'],
  ['granola','Granola','12 oz',499,514,'012345678905'],
  ['coffee','Ground Coffee','10 oz',1099,1132,'012345678929']
];

const prices={enabled:true,pct:3,flatCents:0};
const layouts=['Classic','Side by side','Bold'];
const field=(type,x,y,w,h,align='left',bold=false)=>({
  type,x,y,w,h,align,bold,fontMode:'auto',maxLines:1
});
const tag=(value,x,y,w,h,align)=>({...field('customText',x,y,w,h,align,true),text:value});

// Template positions, text fitting and barcode geometry use the dashboard's
// 203 dpi label engine. All three designs fit the same roll in this shot.
export function shelfTemplate(style,barcode=true,pack=true){
  const columns=[
    {...field('name',.04,.07,.49,.28,'left',true),maxLines:2},
    field('packSize',.04,.37,.48,.109),
    field('barcode',.02,.54,.52,.24),
    field('barcodeDigits',.04,.8,.48,.12,'center'),
    tag('CASH',.55,.055,.41,.105,'right'),
    field('cashPrice',.53,.151,.43,.29,'right',true),
    tag('CARD',.55,.522,.41,.105,'right'),
    field('cardPrice',.53,.618,.43,.29,'right',true)
  ];
  const split=[
    field('name',.04,.04,pack ? .65 : .92,.18,pack?'left':'center',true),
    field('packSize',.71,.07,.25,.116,'right'),
    tag('CASH',.04,.28,.44,.12,'center'),tag('CARD',.52,.28,.44,.12,'center'),
    field('cashPrice',.03,.39,.46,.26,'center',true),
    field('cardPrice',.51,.39,.46,.26,'center',true),
    field('barcode',.07,.725,.86,.13),field('barcodeDigits',.04,.86,.92,.106,'center')
  ];
  const bold=[
    tag('CASH',.04,.09,.265,.16,'left'),
    field('cashPrice',.315,.026,.645,.27,'right',true),
    tag('CARD',.04,.389,.265,.16,'left'),
    field('cardPrice',.315,.325,.645,.27,'right',true),
    {...field('name',.04,.663,barcode ? .46 : .92,.18,'left',true),maxLines:2},
    field('packSize',.04,.853,.46,.098),
    field('barcode',.51,.683,.47,.166),
    field('barcodeDigits',.52,.855,.44,.093,'center')
  ];
  if(!barcode){
    columns[0].y=.17;columns[0].h=.42;columns[1].y=.62;
    for(const f of split.slice(2,6)){f.y+=.07;f.h*=1.2}
  }
  return {
    id:'shelf-'+style,name:layouts[style],wIn:2.25,hIn:1.25,isDefault:false,
    elements:[columns,split,bold][style].filter(f=>
      (barcode||!f.type.startsWith('barcode'))&&(pack||f.type!=='packSize')
    )
  };
}

function designer(){
  const dialog=document.createElement('dialog');
  dialog.className='shelf-editor';
  dialog.setAttribute('aria-labelledby','design-title');
  dialog.innerHTML='<form>'+
    '<header><strong id="design-title">Design a label</strong><button type="button" class="dismiss-design" aria-label="Close label designer">×</button></header>'+
    '<div class="design-proof"></div>'+
    '<div class="design-styles" role="group" aria-label="Label layout">'+
      layouts.map(name=>'<button type="button">'+name+'</button>').join('')+'</div>'+
    '<label class="design-name">Product name<input type="text" name="product" maxlength="32" autocomplete="off"></label>'+
    '<div class="design-fields"><label><input type="checkbox" name="barcode">Barcode</label>'+
    '<label><input type="checkbox" name="pack">Pack size</label></div>'+
    '<div class="design-confirm"><span>2.25 × 1.25 in</span><button class="button" type="submit">Print preview</button></div>'+
    '</form>';
  dialog.querySelector('.dismiss-design').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  return dialog;
}

export function grocery(root,reduced){
  root.innerHTML='<div class="prop print-demo">'+
    '<button type="button" class="pack" aria-label="Print the next product"></button>'+
    '<div class="printer"><img class="equipment" src="/assets/store/scenes/printer.webp" alt="" draggable="false">'+
      '<button type="button" class="outlet" aria-label="Edit the printed label" aria-haspopup="dialog" disabled></button></div></div>'+
    '<div class="scene-foot"><div class="shelf-controls">'+
      '<div class="scene-choices" role="group" aria-label="Print a shelf label">'+
        ['Water','Granola','Coffee'].map(name=>'<button type="button">'+name+'</button>').join('')+'</div>'+
      '<button type="button" class="scene-pill design-launch" aria-label="Design label" aria-haspopup="dialog" disabled>'+
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 15-1 6 6-1L21 8q1-1 0-2l-3-3q-1-1-2 0ZM14 5l5 5"/></svg>'+
        '<span>Design<span class="long-word"> label</span></span></button></div>'+
    '<small>Printer model may vary.</small></div>';
  const keys=Array.from(root.querySelectorAll('.scene-choices button'));
  const product=root.querySelector('.pack'),outlet=root.querySelector('.outlet');
  const launch=root.querySelector('.design-launch');
  const dialog=designer();
  root.append(dialog);
  const form=dialog.querySelector('form'),proof=form.querySelector('.design-proof');
  const {product:title,pack,barcode}=form.elements;
  const styles=Array.from(form.querySelectorAll('.design-styles button'));
  const names=items.map(item=>item[1]);
  let index=0,chosen={style:0,barcode:true,pack:true},draft,render,disposed=false;
  let timer,interacted=false;
  const cancel=()=>{interacted=true;clearTimeout(timer)};
  const cash=cents=>'$'+(cents/100).toFixed(2);

  function artwork(settings,name){
    const [,,packSize,cashCents,cardCents,code]=items[index];
    const label=shelfTemplate(settings.style,settings.barcode,settings.pack);
    const content={name,packSize,cashCents,barcode:code,taxable:false,depositCents:0};
    const summary=[name,settings.pack&&packSize,'Cash '+cash(cashCents),'Card '+cash(cardCents),settings.barcode&&code].filter(Boolean).join(', ');
    if(!render){
      const fallback=document.createElement('span');
      fallback.className='shelf-fallback';
      fallback.textContent=summary;
      return fallback;
    }
    const canvas=render(label,content,prices,2);
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',summary);
    canvas.textContent=summary;
    return canvas;
  }

  function feed(){
    const paper=document.createElement('span');
    paper.className='printed';
    paper.dataset.layout=layouts[chosen.style];
    paper.append(artwork(chosen,names[index]));
    const old=outlet.querySelector('.printed');
    const cutting=old&&!reduced.matches&&!old.getAnimations().some(a=>a.playState==='running');
    outlet.replaceChildren(paper);
    if(cutting){
      old.setAttribute('aria-hidden','true');
      old.className='cut-paper';
      old.removeAttribute('data-layout');
      old.addEventListener('animationend',()=>old.remove(),{once:true});
      old.addEventListener('animationcancel',()=>old.remove(),{once:true});
      outlet.prepend(old);
    }
    outlet.setAttribute('aria-label','Edit label. '+paper.textContent);
  }

  function print(i){
    index=i;
    keys.forEach((button,n)=>{
      button.setAttribute('aria-pressed',String(n===index));
      button.setAttribute('aria-label','Print '+items[n][1]+' label');
    });
    const photo=new Image();
    photo.src='/assets/store/scenes/'+items[index][0]+'.webp';
    photo.alt=items[index][1];
    photo.draggable=false;
    product.replaceChildren(photo);
    if(render||outlet.firstChild)feed();
  }
  keys.forEach((key,i)=>key.onclick=()=>{cancel();print(i)});
  product.onclick=()=>{cancel();print((index+1)%items.length)};
  print(0);

  function updateProof(){
    draft.barcode=barcode.checked;draft.pack=pack.checked;
    styles.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===draft.style)));
    proof.replaceChildren(artwork(draft,title.value.trim()||items[index][1]));
  }
  styles.forEach((button,i)=>button.onclick=()=>{draft.style=i;updateProof()});
  form.oninput=updateProof;
  form.onsubmit=e=>{
    e.preventDefault();
    chosen=draft;
    names[index]=title.value.trim()||items[index][1];
    dialog.close();
    feed();
  };
  let requested=false;
  function openDesigner(){
    cancel();
    if(!render){requested=true;return}
    launch.focus({preventScroll:true});
    draft={...chosen};
    title.value=names[index];title.placeholder=items[index][1];
    barcode.checked=chosen.barcode;pack.checked=chosen.pack;
    updateProof();
    dialog.showModal();
  }
  launch.onclick=outlet.onclick=openDesigner;
  root.addEventListener('designlabel',openDesigner);

  // A single short pass through three designs. Any interaction stops it.
  function showcase(){
    const sequence=[1,2];
    function advance(){
      if(interacted||disposed||reduced.matches||document.hidden||
        document.querySelector('dialog[open]')||!sequence.length)return;
      chosen.style=sequence.shift();
      feed();
      if(sequence.length)timer=setTimeout(advance,1750);
    }
    if(!interacted&&!reduced.matches)timer=setTimeout(advance,1850);
  }
  root.addEventListener('pointerdown',cancel);
  root.addEventListener('focusin',cancel);
  reduced.addEventListener('change',cancel);
  import('../label-engine/render.js').then(async engine=>{
    await engine.ensureLabelFonts();
    if(disposed)return;
    render=engine.renderLabelCanvas;
    feed();
    launch.disabled=outlet.disabled=false;
    if(requested)openDesigner();else showcase();
  }).catch(()=>{
    if(disposed)return;
    render=null;
    launch.hidden=true;
    feed();
  });
  return ()=>{
    disposed=true;
    cancel();
    root.removeEventListener('designlabel',openDesigner);
    root.removeEventListener('pointerdown',cancel);
    root.removeEventListener('focusin',cancel);
    reduced.removeEventListener('change',cancel);
    if(dialog.open)dialog.close();
  };
}
