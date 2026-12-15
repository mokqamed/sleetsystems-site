import {interestForSubmission} from '../store/interest.mjs';
import {amount,plans,offerDetails,labelPrinterPrice,key} from './pricing.mjs';
import {bindPhone,contactEmail} from './contact-inputs.mjs';

const id=name=>document.getElementById(name);
const contact=id('price-contact'), sales=id('price-volume'), result=id('price-offer');
const volume=id('volume'), note=id('volume-note'), options=id('options'), printer=id('printer');
const submit=sales.querySelector('[type=submit]');
let selection;
const requestId=globalThis.crypto?.randomUUID?.();
bindPhone(id('phone'));

if(['127.0.0.1','localhost'].includes(location.hostname)){
  id('price-note').textContent='Local preview. Test requests stay in memory until the preview closes.';
}

function step(panel){
  for(const section of [contact,sales,result])section.hidden=section!==panel;
  id('faq').hidden=panel!==result;
  panel.querySelector('h2').focus({preventScroll:true});
  // Keep the next action, including booking, in view on smaller screens.
  const bounds=panel.getBoundingClientRect();
  const mast=document.querySelector('.site-header')?.offsetHeight||0;
  if(bounds.top<mast || bounds.bottom>innerHeight){
    panel.scrollIntoView({block:'start'});
  }
}

function checkContact(){
  const fields=Object.fromEntries(new FormData(contact));
  for(const [name,raw] of Object.entries(fields)){
    const field=contact.elements.namedItem(name);
    const value=raw.trim();
    field.value=value;
    field.setCustomValidity('');
    if(name==='phone' && value && !/^(?:\+?1)?\d{10}$/.test(value.replace(/[ ().-]/g,''))){
      field.setCustomValidity('Enter your US phone number, including the area code.');
    }
    if(name==='email' && value && !contactEmail(value)){
      field.setCustomValidity('Enter your full email address.');
    }
  }
  return contact.checkValidity();
}
contact.addEventListener('input',event=>event.target.setCustomValidity(''));
contact.addEventListener('submit',event=>{
  event.preventDefault();
  if(!checkContact())return contact.reportValidity();
  step(sales);
});
id('price-back').onclick=()=>step(contact);
volume.oninput=()=>{
  note.textContent='';
  volume.setAttribute('aria-invalid','false');
};

// Only offer choices that came back from the saved request. The volume field
// never controls prices directly, including after a successful response.
function showOffer(offer){
  selection=offer;
  const plan=offerDetails({...offer,printer:printer.checked});
  const price=offer.price===null?null:offer.price+(printer.checked?labelPrinterPrice:0);
  for(const button of options.children){
    button.setAttribute('aria-pressed',String(button.dataset.choice===offer.choice));
  }
  id('plan-name').textContent=plan.headline || plan.label;
  id('plan-name').classList.toggle('preferred', Boolean(plan.headline));
  id('cost').hidden=Boolean(plan.headline);
  id('cost').textContent=price===null?'By volume':'$'+price+(offer.choice==='placement'?' upfront':'');
  id('plan-description').textContent=plan.description;
  id('price-call').hidden=offer.choice==='placement';
  // Carry the visitor's selection to booking for this tab only.
  try{
    sessionStorage.setItem(key,JSON.stringify({...offer,printer:printer.checked,price}));
  }catch{}
}
printer.onchange=()=>{if(selection)showOffer(selection)};

function ready(offers,details){
  try{
    sessionStorage.setItem('sleet-price-contact',JSON.stringify(details));
  }catch{}
  options.hidden=offers.length===1;
  options.replaceChildren(...offers.map(offer=>{
    const button=document.createElement('button');
    button.type='button';
    button.dataset.choice=offer.choice;
    button.textContent=plans[offer.choice].label;
    button.onclick=()=>showOffer(offer);
    return button;
  }));
  printer.checked=false;
  showOffer(offers[0]);
  step(result);
}

function busy(state){
  sales.setAttribute('aria-busy',String(state));
  for(const field of sales.elements)field.disabled=state;
  submit.textContent=state?'Checking…':'See my pricing';
}
sales.addEventListener('submit',async event=>{
  event.preventDefault();
  if(submit.disabled || sales.hidden)return;
  if(!checkContact()){
    step(contact);
    contact.reportValidity();
    return;
  }
  const cents=amount(volume.value);
  if(cents===null){
    note.textContent='Enter your monthly card volume in dollars.';
    volume.setAttribute('aria-invalid','true');
    volume.focus();
    return;
  }
  const details=Object.fromEntries(new FormData(contact));
  note.textContent='';
  busy(true);
  try{
    const response=await fetch('/api/store-visit',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'pricing',requestId,...details,volume:volume.value,...interestForSubmission()}),
      signal:AbortSignal.timeout(16000)
    });
    const {offers,error,merchantNotified}=await response.json();
    if(!response.ok){
      note.textContent=error||'Please check your details and try again.';
      return;
    }
    if(!Array.isArray(offers)||!offers.length||offers.some(o=>o.cents!==cents||!Object.hasOwn(plans,o.choice)||
       (o.choice==='review'?o.price!==null:!Number.isSafeInteger(o.price))))throw new Error();
    if(typeof merchantNotified==='boolean'){
      const confirmation=id('quote-confirmation');
      confirmation.hidden=false;
      confirmation.textContent=merchantNotified?'Check your email for a copy of your options.':
        'Save these options in case the email doesn’t arrive.';
    }
    ready(offers,details);
  }catch{
    note.textContent='We couldn’t get your pricing. Please try again or call 914-924-2638.';
  }finally{
    busy(false);
  }
});

// Leave native submission off until the JSON handlers above are ready.
contact.querySelector('.button').disabled=false;
