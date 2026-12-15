import {interestForSubmission} from '../store/interest.mjs';
import {savedOffer,plans,labelPrinterPrice,key,sameQuoteContact} from './pricing.mjs';
import {bindPhone,bindEmail} from './contact-inputs.mjs';
import {createCalendar} from './visit-calendar.mjs';

const id=name=>document.getElementById(name);
const preview=['127.0.0.1','localhost'].includes(location.hostname);
const endpoint='/api/store-visit';
const requestId=globalThis.crypto?.randomUUID?.();
const message=id('message'), day=id('day'), form=id('address-form'), contact=id('contact');
const offer=savedOffer();
const contactKey='sleet-price-contact';
let quotedContact;
if(offer){
  try{
    const details=JSON.parse(sessionStorage.getItem(contactKey));
    quotedContact=details;
    for(const name of ['business','person','email','phone']){
      if(typeof details?.[name]==='string')contact.elements.namedItem(name).value=details[name];
    }
  }catch{}
}
bindPhone(id('phone'));
bindEmail(id('email'),id('add-at'));
const volume=id('visit-volume');
function refreshOffer(){
  const matching=offer && sameQuoteContact(quotedContact,Object.fromEntries(new FormData(contact)));
  id('visit-range').hidden=!!matching;
  volume.disabled=!!matching;
  id('estimate').textContent=matching
    ? 'Hardware · '+plans[offer.choice].label+(offer.printer?' + $'+labelPrinterPrice+'\u00a0label\u00a0printer':'') : '';
  return matching?offer:null;
}
contact.addEventListener('input',refreshOffer);
contact.addEventListener('change',refreshOffer);
refreshOffer();
id('local-preview').hidden=!preview;
const dateLabel=(key,style='long')=>new Date(key+'T12:00:00Z').toLocaleDateString('en-US',{weekday:style,month:style,day:'numeric',timeZone:'America/New_York'});
const hourLabel=h=>(h%12||12)+(h<12?' AM':' PM');
let address,matched,slot;
const setDays=createCalendar(id('times').querySelector('.visit-calendar'),showTimes);
function step(name){
  for(const el of [form,id('times'),contact,id('success')])el.hidden=el.id!==name;
  id('location').hidden=name==='address-form'||name==='success';
  message.textContent='';
  if(name==='times')id('times').before(message);
  else id('local-preview').after(message);
  const target=name==='address-form'?id('address'):id(name).querySelector('h2');
  target.focus({preventScroll:true});
  const top=id('location').hidden?id(name):id('location');
  const mast=document.querySelector('.site-header').offsetHeight;
  if(top.getBoundingClientRect().top<mast || id(name).getBoundingClientRect().bottom>innerHeight){
    top.scrollIntoView({block:'start'});
  }
}
async function request(payload){
  const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(22000)});
  const data=await res.json();
  if(!res.ok)throw Object.assign(new Error(data.error||'Please try again.'),{status:res.status});
  return data;
}
function busy(form,state){
  form.querySelectorAll('button,input').forEach(el=>el.disabled=state);
  if(form===contact)volume.disabled=state || id('visit-range').hidden;
  id('change').disabled=state;
  const button=form.querySelector('.button');
  button.textContent=form===contact?(state?'Booking…':'Confirm visit'):(state?'Checking…':'Check address');
}
function error(e){
  message.textContent=e.status?e.message:'Unable to reach the calendar. Call 914-924-2638 for help.';
}
function showTimes(date){
  const slots=id('slots');slots.replaceChildren();
  day.textContent=date?dateLabel(date.key):'No open visits right now.';
  id('time-zone').hidden=!date;
  id('date-heading').textContent=date?'Choose a date':'Visit availability';
  if(!date)return;
  for(const time of date.slots){
    const button=document.createElement('button');
    button.type='button';button.textContent=hourLabel(time.hour);button.disabled=time.busy;
    if(time.busy){
      const note=document.createElement('small');note.textContent='Busy';button.append(note);
    }
    button.onclick=()=>{
      slot=time.id;
      id('chosen').textContent=dateLabel(date.key,'short')+' · '+hourLabel(time.hour)+' ET';
      step('contact');
    };
    slots.append(button);
  }
}
async function check(keepDate){
  address=id('address').value.trim();
  busy(form,true);message.textContent='';
  try{
    const data=await request({action:'check',address});
    if(!data.eligible){
      step('address-form');
      message.textContent='This address is outside our visit area. We can still meet with you online.';
      return;
    }
    matched=data.address;id('located').textContent=matched;
    setDays(data.days,keepDate);
    step('times');
  }catch(e){step('address-form');error(e)}
  finally{
    busy(form,false);
    if(!form.hidden)id('address').focus({preventScroll:true});
  }
}
form.onsubmit=e=>{e.preventDefault();check(false)};
id('change').onclick=()=>step('address-form');
id('again').onclick=()=>step('times');
contact.onsubmit=async e=>{
  e.preventDefault();
  const currentOffer=refreshOffer();
  if(!volume.reportValidity())return;
  const payload={action:'book',requestId,slot,address,matched,offer:currentOffer,...Object.fromEntries(new FormData(contact)),...interestForSubmission()};
  message.textContent='';busy(contact,true);
  try{
    const data=await request(payload);
    if(!data.booked){step('address-form');message.textContent='Please verify the store address.';return}
    const locationLine=document.createElement('span');
    locationLine.textContent=data.address;
    id('when').replaceChildren(id('chosen').textContent,locationLine);
    if(preview)id('success').querySelector('h2').textContent='Test visit saved.';
    const confirmation=id('visit-confirmation');
    if(typeof data.merchantNotified==='boolean'){
      confirmation.hidden=false;
      confirmation.textContent=data.merchantNotified?'Check your email for the visit details.':
        'Your time is reserved. Save these details in case the email doesn’t arrive.';
    }
    try{
      sessionStorage.removeItem(contactKey);
      sessionStorage.removeItem(key);
    }catch{}
    document.querySelector('.neighborhood h1').textContent='See you soon.';
    document.querySelector('.neighborhood p').hidden=true;
    document.querySelector('.remote-links').hidden=true;
    for(const link of document.querySelectorAll('footer a[href="/signup/"]'))link.href='/signup/#from-visit';
    if(location.hash==='#from-signup'){
      const next=id('visit-next');
      next.href='/features/';
      next.textContent='Explore features';
    }
    contact.reset();step('success');
  }catch(e){
    if(e.status===409){
      await check(true);
      if(!id('times').hidden)message.textContent=e.message;
    }else if(!e.status || e.status>=500){
      message.textContent='We couldn’t confirm your booking. Try again here with the same details or call 914-924-2638.';
    }else error(e);
  }finally{busy(contact,false)}
};

// Leave native submission off until the JSON handlers above are ready.
form.querySelector('.button').disabled=false;
