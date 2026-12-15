// The demonstration is local. Selecting a sample doesn't enroll a customer.
export function rewards(show, cue){
  const section=document.getElementById('rewards');
  const controls=[...section.querySelectorAll('[data-platform]')];
  const layers=[...section.querySelectorAll('.art-layer')];
  const film=document.querySelector('#pass-film video');
  setupPlayer(film);
  const views=section.querySelectorAll('[data-pass-view]');
  const options={
    apple:{title:'Apple Wallet',store:'Grove Market',start:120,earned:15},
    google:{title:'Google Wallet',store:'Daybreak Café',start:74,earned:8}
  };
  function nameViews(){
    const {title,earned}=options[section.dataset.wallet];
    section.querySelector('#watch-pass .cue').dataset.gain='+'+earned;
    document.getElementById('pass-name').textContent=title;
    for(const button of views)button.setAttribute('aria-label',button.textContent.trim()+' with '+title);
  }
  nameViews();
  for(const b of controls)b.addEventListener('click',()=>{
    const platform=b.dataset.platform;
    if(section.dataset.wallet===platform)return;
    section.dataset.wallet=platform;
    controls.forEach((control,i)=>{
      control.setAttribute('aria-pressed',String(control===b));
      layers[i].setAttribute('aria-hidden',String(control!==b));
    });
    nameViews();
    cue(section.querySelector('#watch-pass'), 550);
  });
  // Change the single player's source only when someone asks to watch.
  for(const button of views)button.addEventListener('click',()=>{
    const platform=section.dataset.wallet,view=button.dataset.passView;
    const {title,store,start,earned}=options[platform];
    const action=view==='phone' ? `A customer opens the ${store} pass in ${title} for scanning.` : `${store} scans the pass.`;
    film.setAttribute('aria-label',`${action} The purchase earns ${earned} points, bringing the balance from ${start} to ${start+earned}.`);
    const base='/assets/counter/features/'+platform+'-'+view;
    if(film.getAttribute('src')!==base+'.mp4'||film.error){
      film.poster=base+'.webp';
      film.src=base+'.mp4';
      film.load();
    }
    show('pass-film');
  });
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  if(!reduced.matches&&'IntersectionObserver' in window){
    const reveal=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)return;
      reveal.disconnect();
      if(reduced.matches)return;
      section.querySelector('.art-layer:not([aria-hidden=true]) .pass-face').animate([
        {translate:'0 18%',rotate:'10deg',scale:'.88'}, {translate:'0 0',rotate:'0deg',scale:'1'}
      ],{duration:1050,easing:'cubic-bezier(.18,.75,.25,1)'});
    },{threshold:.25});
    reveal.observe(section.querySelector('.pass-art'));
  }
}

// Keep the browser controls as a fallback. Native overlays can obscure the
// points summary on small displays, so use a separate control strip inline.
function setupPlayer(video){
  const player=video.closest('.pass-player');
  const strip=player.querySelector('.pass-controls');
  const play=strip.querySelector('.transport');
  const seek=strip.querySelector('input');
  const full=strip.querySelector('.pass-expand');
  function sync(){
    const action=video.ended?'Replay':video.paused?'Play':'Pause';
    play.dataset.mode=action.toLowerCase();
    play.setAttribute('aria-label',action);
    const ratio=video.duration?video.currentTime/video.duration:0;
    seek.value=Math.round(ratio*1000);
    seek.style.setProperty('--played',ratio*100+'%');
    seek.setAttribute('aria-valuetext',Math.round(ratio*100)+'%');
  }
  for(const name of ['play','pause','timeupdate','ended','loadedmetadata','emptied','error'])video.addEventListener(name,sync);
  function fallback(){video.controls=true;strip.hidden=true;video.onclick=null}
  play.onclick=video.onclick=()=>{
    if(!video.paused&&!video.ended){video.pause();return}
    if(video.error)video.load();
    if(video.ended)video.currentTime=0;
    video.play().catch(err=>{if(err.name!=='AbortError')fallback()});
  };
  seek.oninput=()=>{if(video.duration)video.currentTime=seek.valueAsNumber*video.duration/1000};
  const dialog=player.closest('dialog');
  // Some browsers decline fullscreen inside a modal. Keep video and controls
  // together and fill the viewport with that same modal when this happens.
  const expanded=()=>dialog.hasAttribute('data-expanded');
  function reflect(){
    const large=expanded()||document.fullscreenElement===player;
    full.setAttribute('aria-label',large?'Exit full screen':'Full screen');
  }
  function fillViewport(value){
    dialog.toggleAttribute('data-expanded',value);
    reflect();
    if(dialog.open)full.focus({preventScroll:true});
  }
  full.onclick=async()=>{
    if(expanded()){fillViewport(false);return}
    if(document.fullscreenElement===player){await document.exitFullscreen();return}
    try{
      if(player.requestFullscreen&&document.fullscreenEnabled)await player.requestFullscreen();
      else fillViewport(true);
    }catch{if(dialog.open)fillViewport(true)}
  };
  document.addEventListener('fullscreenchange',reflect);
  dialog.addEventListener('cancel',event=>{
    if(expanded()){event.preventDefault();fillViewport(false)}
  });
  dialog.addEventListener('close',()=>fillViewport(false));
  video.controls=false;
  strip.hidden=false;
  sync();
}
