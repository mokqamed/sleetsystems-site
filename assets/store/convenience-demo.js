// TestStore's customer view has 736 visible rows, of which the left 560
// columns are reserved for the receipt. All amounts below are sample cents.
const rows=[
  ['Potato Chips',249,256],
  ['Sparkling Water',199,205],
  ['Toy Car',599,617]
];
const money=cents=>'$'+(cents/100).toFixed(2);
const sum=index=>money(rows.reduce((total,row)=>total+row[index],0));

function receipt(){
  const lines=rows.map(([name,cash,card],i)=>`
    <g transform="translate(0 ${90+i*79})">
      <text x="32" font-size="23">${name}</text>
      <text x="32" y="32" font-size="20" fill="#6b7280">1 × ${money(cash)}</text>
      <g font-size="25" font-weight="700" text-anchor="middle">
        <text x="332" y="16">${money(cash)}</text>
        <text x="470.667" y="16">${money(card)}</text>
      </g>
    </g>`).join('');
  return `<svg class="sale-preview" viewBox="0 0 560 736" preserveAspectRatio="none" fill="#0e0f12" role="group" aria-label="Order details">
    <g text-anchor="middle" font-size="20" fill="#6b7280" font-weight="700">
      <text x="332" y="47">Cash</text><text x="470.667" y="47">Card</text>
    </g>
    ${lines}
    <g fill="#526675" font-size="22">
      <text x="32" y="538">Subtotal</text><text x="532" y="538" text-anchor="end">${sum(1)}</text>
      <text x="32" y="572">Tax</text><text x="532" y="572" text-anchor="end">$0.00</text>
    </g>
    <path d="M32 590H532" stroke="#e2e6e9" stroke-width="2"/>
    <g text-anchor="middle">
      <text x="150" y="628" font-size="22">Cash</text><text x="414" y="628" font-size="22">Card</text>
      <text x="150" y="694" font-weight="700" font-size="50">${sum(1)}</text>
      <text x="414" y="694" font-weight="700" font-size="50">${sum(2)}</text>
    </g>
  </svg>`;
}

// Separate artwork for the 806 × 736 checkout space. Repeat the stars, fruit
// and wave shapes from the sparkling water can, keeping both prices visible.
function checkoutAd(){
  const [,cash,card]=rows[1];
  return `<svg class="lemon-offer" role="img" aria-label="Sicilian Lemon Sparkling Water. Cash ${money(cash)}, card ${money(card)}." viewBox="0 0 806 736" preserveAspectRatio="none">
    <defs>
      <linearGradient id="lemon-sky" x2="0" y2="1"><stop stop-color="#b2e9f8"/><stop offset=".83" stop-color="#f5faff"/></linearGradient>
      <linearGradient id="lemon-fruit" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#ffe94b"/><stop offset="1" stop-color="#ffb006"/></linearGradient>
      <path id="lemon-star" fill="#fffef4" d="M0-33Q4-4 26 0Q4 4 0 33Q-4 4-26 0Q-4-4 0-33Z"/>
      <g id="lemon-half">
        <circle r="157" fill="url(#lemon-fruit)"/><circle r="135" fill="#fffbdc"/>
        <g fill="#ffd72e">${Array.from({length:9},(_,i)=>`<path transform="rotate(${40*i})" d="M-7-22Q-8-17 0-16Q8-17 7-22L38-111Q40-118 30-121Q0-129-30-121Q-40-118-38-111Z"/>`).join('')}</g>
      </g>
    </defs>
    <rect width="806" height="736" fill="url(#lemon-sky)"/>
    <circle cx="671" cy="200" r="266" fill="#ffdd29"/>
    <use href="#lemon-star" transform="translate(397 86) scale(.7)"/>
    <use href="#lemon-star" transform="translate(747 151) scale(1.35)"/>
    <use href="#lemon-star" transform="translate(458 287) scale(.6)"/>
    <path fill="#5cc5e1" d="M0 460Q105 400 232 468T504 470T806 456V736H0Z"/>
    <path fill="#169fce" d="M0 490Q126 431 264 507T585 491T806 490V736H0Z"/>
    <path fill="#0576b8" d="M0 542Q92 455 253 527T529 568T806 492V736H0Z"/>
    <path fill="#073a85" d="M0 622Q93 509 237 571T522 618T806 511V736H0Z"/>
    <g fill="#073a85" font-weight="700">
      <text x="48" y="115" font-family="Manrope,sans-serif" font-size="32" letter-spacing="2">SPARKLING WATER</text>
      <g font-family="Georgia,serif" font-size="118" letter-spacing="-6">
        <text x="42" y="237">Sicilian</text>
        <text x="43" y="344" font-style="italic">Lemon</text>
      </g>
      <text x="53" y="404" font-family="Manrope,sans-serif" font-size="34">12 fl oz</text>
    </g>
    <use href="#lemon-star" transform="translate(334 486) scale(.86)"/>
    <use href="#lemon-half" transform="translate(812 444) rotate(18) scale(.85)"/>
    <g class="lemon-product">
      <image href="/assets/store/scenes/water.webp" x="336" y="28" width="528" height="632" transform="rotate(12 600 344)"/>
    </g>
    <g transform="translate(715 671) rotate(-28)">
      <path fill="#157555" d="M51-90Q169-171 190-18Q90 4 51-90"/>
      <use href="#lemon-half" transform="scale(.92)"/>
    </g>
    <g fill="#fffef4" font-family="Manrope,sans-serif" font-weight="700">
      <text x="53" y="674" font-size="43">Cash ${money(cash)}</text>
      <text x="327" y="674" font-size="43">Card ${money(card)}</text>
    </g>
  </svg>`;
}

export function convenience(root,reduced){
  root.innerHTML=`<div class="prop register">
      <img class="equipment" src="/assets/store/scenes/customer.webp" alt="" draggable="false">
      <div class="glass ad-screen">
        <video playsinline muted preload="none" poster="/assets/store/scenes/lemon.webp" aria-label="Lemon water display ad"></video>
        <div class="checkout-view" aria-hidden="true">${receipt()}${checkoutAd()}</div>
        <button type="button" class="ad-play" aria-label="Play ad"></button>
      </div>
    </div>
    <div class="scene-foot"><div class="scene-choices" role="group" aria-label="Customer display">
      <button type="button" aria-pressed="true">Between sales</button>
      <button type="button" aria-pressed="false">At checkout</button>
    </div></div>`;
  const screen=root.querySelector('.ad-screen');
  const video=screen.querySelector('video');
  const play=screen.querySelector('.ad-play');
  const receiptPanel=screen.querySelector('.checkout-view');
  const choices=root.querySelectorAll('.scene-choices button');
  let hold=reduced.matches,visible=false,selling=false;

  function reflect(){
    const label=video.ended?'Replay':video.paused?'Play':'Pause';
    play.setAttribute('aria-label',label+' ad');
    play.dataset.state=label;
  }
  function sync(){
    if(hold||selling||document.hidden||!visible||document.querySelector('dialog[open]'))video.pause();
    else if(video.paused&&!video.ended)video.play().catch(reflect);
  }
  for(const [i,choice] of choices.entries())choice.onclick=()=>{
    selling=i===1;
    screen.classList.toggle('selling',selling);
    video.setAttribute('aria-hidden',String(selling));
    receiptPanel.setAttribute('aria-hidden',String(!selling));
    play.hidden=selling;
    choices.forEach(b=>b.setAttribute('aria-pressed',String(choice===b)));
    sync();
  };
  play.onclick=()=>{
    hold=!video.paused;
    if(video.ended)video.currentTime=0;
    sync();
  };
  for(const type of ['playing','pause','ended','error'])video.addEventListener(type,reflect);
  reflect();
  video.muted=true;
  video.src='/assets/store/scenes/lemon.mp4';
  const watch=new IntersectionObserver(([entry])=>{visible=entry.intersectionRatio>=.35;sync()},{threshold:[0,.35]});
  watch.observe(screen);
  const dialogs=new MutationObserver(sync);
  for(const el of document.querySelectorAll('dialog'))dialogs.observe(el,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',sync);
  const motion=()=>{hold=reduced.matches;sync()};
  reduced.addEventListener('change',motion);
  return ()=>{
    watch.disconnect();dialogs.disconnect();
    document.removeEventListener('visibilitychange',sync);
    reduced.removeEventListener('change',motion);
    video.pause();
  };
}
