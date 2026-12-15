// Pin only the loaded demo. Document scrolling remains native for wheel,
// touch, keyboard and scrollbar users. The slider still works without the pin.
export function aisleScroll(root,reduce,seek){
  const track=document.createElement('div');
  track.className='aisle-track';
  root.before(track);
  track.append(root);
  const header=document.querySelector('.site-header');
  const hint=document.createElement('span');
  hint.className='aisle-hint';
  hint.textContent='Scroll to explore';
  hint.setAttribute('aria-hidden','true');
  root.append(hint);
  const next=track.nextElementSibling;
  if(next){
    const skip=document.createElement('button');
    skip.className='aisle-skip';
    skip.type='button';
    skip.textContent='Skip demo';
    skip.onclick=()=>{
      next.tabIndex=-1;
      next.focus({preventScroll:true});
      next.scrollIntoView({block:'start',behavior:'instant'});
    };
    root.append(skip);
  }
  let active=false, lost=false, top=0, run=0, seconds=0;
  let progress=0,target=0,frame=0,last=0,writing=false,expected=window.scrollY;
  let measuredWidth=0;
  function bounds(){
    const y=track.getBoundingClientRect().top;
    return top-y;
  }
  function stop(){
    if(frame)cancelAnimationFrame(frame);
    frame=last=0;
  }
  function go(pixel){
    const y=window.scrollY+pixel-bounds();
    window.scrollTo({top:y,behavior:'instant'});
    expected=window.scrollY;
  }
  function layout(){
    const offset=header&&['sticky','fixed'].includes(getComputedStyle(header).position)
      ?Math.ceil(header.getBoundingClientRect().height):0;
    const width=window.innerWidth;
    const pin=!lost&&!reduce.matches&&seconds>0&&window.innerHeight-offset>=500;
    const span=pin?Math.round(Math.min(3500,Math.max(1250,seconds*(width<=740?106:138)))):0;
    if(pin===active&&top===offset&&span===run&&measuredWidth===width)return;
    const previous=bounds();
    const pinned=active&&previous>=-1&&previous<=run+1;
    const below=active&&previous>run+1;
    const before=track.getBoundingClientRect().bottom;
    stop();
    top=offset;run=span;active=pin;measuredWidth=width;
    track.style.setProperty('--bar',top+'px');
    track.style.setProperty('--travel',run+'px');
    track.classList.toggle('is-pinned',active);
    if(pinned)go(run*progress);
    else if(below){
      // Preserve the reader's position below the demo on a layout change.
      window.scrollBy({top:track.getBoundingClientRect().bottom-before,behavior:'instant'});
    }
    expected=window.scrollY;
  }
  function range(duration){
    seconds=duration;
    layout();
  }
  function scrub(now){
    frame=0;
    const change=target-progress;
    const fraction=1-Math.exp(-Math.min(80,last?now-last:16)/66);
    last=now;
    const close=Math.abs(change)*run<.65;
    writing=true;
    seek(close?target:progress+change*fraction);
    writing=false;
    if(!close)frame=requestAnimationFrame(scrub);
    else last=0;
  }
  function scroll(){
    const old=expected;
    expected=window.scrollY;
    if(!active||Math.abs(expected-old)<.5)return;
    const px=bounds(),was=px-(expected-old);
    if((px<=0&&was<=0)||(px>=run&&was>=run))return;
    target=Math.max(0,Math.min(1,px/run));
    if(!frame)frame=requestAnimationFrame(scrub);
  }
  function reflect(p){
    progress=p;
    hint.classList.toggle('past',p>.04);
    if(!active||writing)return;
    // Playback, chapter changes and the slider can move the playhead too.
    // Reposition only within the pinned interval, never across other content.
    if(Math.abs(window.scrollY-expected)>.5)return;
    const px=bounds();
    if(px< -1||px>run+1)return;
    if(frame)return;
    if(Math.abs(px-run*p)>.6)go(run*p);
  }
  function reveal(){
    if(!active){root.scrollIntoView({block:'center',behavior:'instant'});return}
    stop();go(run*progress);
  }
  window.addEventListener('scroll',scroll,{passive:true});
  window.addEventListener('resize',layout);
  if(header)new ResizeObserver(layout).observe(header);
  reduce.addEventListener('change',layout);
  for(const event of ['click','input','change'])root.addEventListener(event,stop,true);
  root.querySelector('canvas').addEventListener('webglcontextlost',()=>{lost=true;layout()});
  return {range,reflect,reveal,get active(){return active}};
}
