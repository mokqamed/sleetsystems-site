(() => {
  const root=document.querySelector('.showroom');
  if(!root)return;
  const list=selector=>Array.from(root.querySelectorAll(selector));
  const get=selector=>root.querySelector(selector);
  const groups=list('[data-group]'),sections=list('[data-choices]');
  const links=list('[data-key]');
  const video=get('video'),figure=get('.player'),play=get('[data-play]');
  const progress=get('input'),expand=get('[data-full]'),manual=get('.blocked');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const base=root.dataset.videos;
  let current=null,attempt=0,visible=true,pausedByPage=false,userPaused=false;
  const sync=()=>{
    const state=video.ended?'Replay':video.paused?'Play':'Pause';
    figure.dataset.state=state;
    play.setAttribute('aria-label',state);
    play.title=state;
    const value=video.duration?video.currentTime/video.duration:0;
    progress.value=Math.round(value*1000);
    progress.style.setProperty('--played',(100*value)+'%');
    progress.setAttribute('aria-valuetext',Math.round(100*value)+'%');
  };
  function start(){
    manual.hidden=true;
    const request=++attempt;
    userPaused=false;
    if(document.hidden||!visible||dialog.open){pausedByPage=true;return}
    pausedByPage=false;
    video.play().catch(error=>{
      if(request!==attempt||error.name==='AbortError')return;
      manual.textContent=video.error?'Retry video':'Play video';
      manual.hidden=false;
      sync();
    });
  }
  function toggle(){
    if(video.paused||video.ended){
      if(video.error)video.load();
      if(video.ended)video.currentTime=0;
      start();
    }else{
      attempt++;userPaused=true;pausedByPage=false;video.pause();
    }
  }
  function availability(){
    if(document.hidden||!visible||dialog.open){
      if(!video.paused&&!video.ended){
        pausedByPage=true;attempt++;video.pause();
      }
    }else if(pausedByPage&&!userPaused)start();
  }
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(([e])=>{
      visible=e.isIntersecting&&e.intersectionRatio>.1;
      availability();
    },{threshold:[0,.11]});
    observer.observe(video);
  }
  document.addEventListener('visibilitychange',availability);
  window.addEventListener('pagehide',()=>{pausedByPage=!userPaused&&!video.ended;attempt++;video.pause()});
  window.addEventListener('pageshow',()=>{if(!reduced.matches)availability()});
  reduced.addEventListener('change',()=>{
    if(reduced.matches){pausedByPage=false;userPaused=true;attempt++;video.pause()}
  });
  ['play','pause','ended','loadedmetadata','timeupdate','seeked','emptied'].forEach(event=>video.addEventListener(event,sync));
  video.addEventListener('playing',()=>{manual.hidden=true;sync()});
  video.addEventListener('error',()=>{
    if(video.error){manual.textContent='Retry video';manual.hidden=false;sync()}
  });
  manual.onclick=play.onclick=video.onclick=toggle;
  progress.oninput=()=>{
    if(video.duration)video.currentTime=Number(progress.value)/1000*video.duration;
    sync();
  };
  // Some browsers expose the Fullscreen API but decline the request. Keep
  // playback and the control strip together if only the viewport is available.
  function reflectSize(){
    const full=figure.hasAttribute('data-expanded')||document.fullscreenElement===figure;
    expand.setAttribute('aria-label',full?'Exit full screen':'Full screen');
  }
  function viewport(on){
    figure.toggleAttribute('data-expanded',on);
    reflectSize();
    expand.focus({preventScroll:true});
  }
  expand.onclick=async()=>{
    if(figure.hasAttribute('data-expanded'))return viewport(false);
    if(document.fullscreenElement===figure){
      try{await document.exitFullscreen()}catch{reflectSize()}
      return;
    }
    try{
      if(figure.requestFullscreen&&document.fullscreenEnabled)await figure.requestFullscreen();
      else if(video.webkitEnterFullscreen&&video.webkitSupportsFullscreen)video.webkitEnterFullscreen();
      else viewport(true);
    }catch{if(!document.fullscreenElement)viewport(true)}
  };
  document.addEventListener('fullscreenchange',reflectSize);
  document.addEventListener('keydown',event=>{
    if(!figure.hasAttribute('data-expanded'))return;
    if(event.key==='Escape'){event.preventDefault();viewport(false)}
    if(event.key==='Tab'){
      const first=figure.querySelector('button:not([hidden]):not([disabled])');
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();expand.focus()}
      else if(!event.shiftKey&&document.activeElement===expand){event.preventDefault();first.focus()}
    }
  });

  const dialog=get('#feature-info'),learn=get('.learn');
  let resumeAfterDetails=false;
  learn.onclick=()=>{
    resumeAfterDetails=!video.paused;
    video.pause();
    dialog.showModal();
  };
  dialog.querySelector('.dismiss').onclick=()=>dialog.close();
  dialog.onclose=()=>{if(resumeAfterDetails&&!reduced.matches)start()};
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  };
  const alternate=get('.other-view');
  function select(link,fromClick=false,hash=link.hash){
    const key=link.dataset.key;
    const phone=link.dataset.phone;
    const onPhone=phone && hash==='#f-'+phone;
    const clip=onPhone?phone:key;
    alternate.hidden=!phone;
    if(phone){
      alternate.href=onPhone?link.hash:'#f-'+phone;
      alternate.querySelector('span').textContent=onPhone?'Checkout view':'Phone view';
    }
    const group=link.closest('[data-choices]').dataset.choices;
    const title=link.querySelector('.choice-name').textContent.trim();
    const copy=get('[data-copy="'+key+'"]');
    if(dialog.open){resumeAfterDetails=false;dialog.close()}
    sections.forEach(section=>section.hidden=section.dataset.choices!==group);
    const tab=groups.find(a=>a.dataset.group===group);
    for(const a of [...groups,...links]){
      if(a===tab||a===link)a.setAttribute('aria-current','true');
      else a.removeAttribute('aria-current');
    }
    const strip=tab.parentElement;
    strip.scrollLeft=tab.offsetLeft-(strip.clientWidth-tab.clientWidth)/2;
    root.dataset.dept=group;
    const heading=link.querySelector('template[data-heading]');
    get('#feature-title').replaceChildren(heading?heading.content.cloneNode(true):link.dataset.title);
    get('#feature-desc').textContent=link.dataset.desc;
    learn.hidden=!copy.content.childElementCount;
    get('#detail-title').textContent=title;
    get('.feature-copy').replaceChildren(copy.content.cloneNode(true));
    const note=get('#feature-note');
    note.hidden=!copy.dataset.note;
    note.textContent=copy.dataset.note;
    video.setAttribute('aria-label',title+(phone?(onPhone?' phone view':' checkout view'):' demonstration'));
    video.setAttribute('aria-description',link.dataset.desc);
    figure.dataset.clip=clip;
    attempt++;video.pause();pausedByPage=false;userPaused=false;manual.hidden=true;
    if(clip!==current||video.error){
      current=clip;video.poster=base+clip+'.webp';
      video.src=base+clip+'.mp4';
      video.load();
    }else video.currentTime=0;
    if(!reduced.matches||fromClick)start();
    sync();
  }
  function showStage(){
    const bottom=get('.media-bar').getBoundingClientRect().bottom;
    const top=video.getBoundingClientRect().top;
    const bar=document.querySelector('.site-header')?.clientHeight||0;
    if(top<bar-6 || bottom>innerHeight-5){
      const offset=Math.max(0,top+window.scrollY-bar-10);
      window.scrollTo({top:bottom-top>innerHeight-bar-15?offset:0,behavior:reduced.matches?'instant':'smooth'});
    }
  }
  function lookup(hash){
    return links.find(a=>a.hash===hash||a.dataset.key===hash.slice(1)||(a.dataset.phone&&'#f-'+a.dataset.phone===hash));
  }
  function navigate(hash){
    const next=lookup(hash);
    if(!next)return;
    if(location.hash!==hash)history.pushState(null,'',hash);
    select(next,true,hash);
    if(!document.fullscreenElement&&!figure.hasAttribute('data-expanded'))showStage();
  }
  for(const a of [...groups,...links,alternate]){
    a.addEventListener('click',event=>{
      if(event.defaultPrevented||event.button||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
      event.preventDefault();
      navigate(a.hash);
    });
  }
  // The two phone views belong to their wallet demos. Step through the primary features in menu order.
  for(const button of list('[data-step]')){
    button.onclick=()=>{
      const i=links.indexOf(lookup('#f-'+current));
      const next=links[(i+Number(button.dataset.step)+links.length)%links.length];
      navigate(next.hash);
    };
  }
  function route(){
    const hash=location.hash;
    const aliases={'#printer':'#f-shelf-label','#aisle':'#f-checkout','#g-register':'#f-checkout','#g-food':'#f-modifiers','#g-owner':'#f-inventory','#g-staff':'#f-clock'};
    const target=aliases[hash]||hash;
    const chosen=lookup(target);
    if(chosen||!hash||!current){
      if(current)showStage();
      select(chosen||links[0],false,target);
    }
  }
  window.addEventListener('hashchange',route);
  route();
})();

