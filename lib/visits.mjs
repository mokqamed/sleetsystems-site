import {contactEmail} from '../assets/counter/contact-inputs.mjs';
import {rangeLabel} from './volume.mjs';
import {validatedInterest} from '../assets/store/interest.mjs';
import {amount,choices,quote} from '../assets/counter/pricing.mjs';

// US Census matched street address, 218 Roberts Ave, Yonkers NY 10703 (2026-12-12).
const office={x:-73.883664997168,y:40.960204594221};
const boroughs=new Set(['36005','36047','36061','36081','36085']);
const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
export function eligible({x,y},county){
  if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(y)>90||Math.abs(x)>180)return false;
  const r=Math.PI/180;
  const h=Math.sin((y-office.y)*r/2)**2+Math.cos(office.y*r)*Math.cos(y*r)*Math.sin((x-office.x)*r/2)**2;
  return boroughs.has(county)||2*3958.7613*Math.asin(Math.sqrt(h))<=50;
}
export async function locate(address){
  const url=new URL('https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress');
  url.search=new URLSearchParams({address,benchmark:'Public_AR_Current',vintage:'Current_Current',format:'json'});
  const response=await fetch(url,{signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error('Geocoder unavailable');
  const matches=(await response.json()).result?.addressMatches;
  if(matches?.length!==1)return null;
  const match=matches[0];
  if(!match.matchedAddress||!match.coordinates)return null;
  return {address:match.matchedAddress,eligible:eligible(match.coordinates,match.geographies?.Counties?.[0]?.GEOID)};
}
// Work in New York civil time. Day arithmetic uses UTC only for calendar dates.
// Slots are local clock labels, so they stay at 7 AM across DST changes.
export function schedule(now=new Date(),taken=new Set()){
  const {year,month,day,hour}=Object.fromEntries(eastern.formatToParts(now).map(p=>[p.type,Number(p.value)]));
  const days=[];
  for(let i=0;i<30;i++){
    const date=new Date(Date.UTC(year,month-1,day+i));
    const weekday=date.getUTCDay();
    if(weekday===0)continue;
    const key=date.toISOString().slice(0,10);
    const slots=[];
    for(let h=7;h<19;h++){
      if(i===0&&h<=hour)continue;
      const id=key+'T'+String(h).padStart(2,'0')+':00';
      const blocked=(weekday===1||weekday===3)&&h>=10&&h<13;
      slots.push({id,hour:h,busy:blocked||taken.has(id)});
    }
    if(slots.length)days.push({key,slots});
  }
  return days;
}
const failure=(status,error)=>({status,body:{error}});
const clean=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f]/.test(s)?s.trim():'';
function contactDetails(body){
  const contact={
    business:clean(body.business,100),person:clean(body.person,100),
    phone:clean(body.phone,24),email:clean(body.email,180)
  };
  if(!contact.business||!contact.person)return null;
  if(!/^(?:\+?1)?\d{10}$/.test(contact.phone.replace(/[ ().-]/g,'')))return null;
  if(!contactEmail(contact.email))return null;
  const interest=validatedInterest(body.salesInterest);
  if(interest)contact.salesInterest=interest;
  return contact;
}
const badContact=()=>failure(400,'Enter your name, store name, US phone number and email.');

async function pricingRequest(body,db,clock){
  const contact=contactDetails(body);
  if(!contact)return badContact();
  const cents=amount(clean(body.volume,24));
  if(cents===null)return failure(400,'Enter your monthly card volume in dollars.');
  // Compute all options from the declared volume. Never take prices or a plan from the browser.
  const offers=choices(cents).map(choice=>quote(cents,choice,false));
  const record={...contact,monthlyCardVolumeCents:cents,offers,created:clock().toISOString()};
  const saved=await db.savePricing(record);
  return confirmed({offers},saved);
}
function confirmed(body,saved){
  if(typeof saved?.merchantNotified==='boolean')body.merchantNotified=saved.merchantNotified;
  return {status:201,body};
}
export async function visit(body,db,lookup=locate,clock=()=>new Date()){
  if(body?.action==='pricing')return pricingRequest(body,db,clock);
  const address=clean(body?.address,180);
  if(!['check','book'].includes(body?.action)||!/^\d+/.test(address)||address.length<9)return failure(400,'Enter a street number, street, city and state or ZIP.');
  let contact;
  if(body.action==='book'){
    contact=contactDetails(body);
    if(!contact)return badContact();
    if(body.offer!=null){
      const {cents,choice,printer}=body.offer;
      contact.offer=quote(cents,choice,printer);
      if(!contact.offer)return failure(400,'Please check your hardware offer again.');
    }else{
      if(!rangeLabel(body.monthlyCardVolumeRange))return failure(400,'Choose your monthly card volume range.');
      contact.monthlyCardVolumeRange=body.monthlyCardVolumeRange;
    }
  }
  const found=await lookup(address);
  if(!found)return failure(422,'We couldn’t match a single street address. Include the city, state and ZIP, and leave off the suite.');
  if(!found.eligible)return {status:200,body:{...found}};
  if(body.action==='check'){
    const window=schedule(clock());
    const taken=await db.taken(window[0].key,window.at(-1).key);
    return {status:200,body:{...found,days:schedule(clock(),taken)}};
  }
  if(found.address!==body.matched)return failure(409,'The address changed. Please check it again.');
  const time=clock();
  const open=schedule(time).some(day=>day.slots.some(slot=>slot.id===body.slot&&!slot.busy));
  if(!open)return failure(409,'That time isn’t available. Please choose another.');
  const record={...contact,address:found.address,enteredAddress:address,slot:body.slot,timeZone:'America/New_York',created:time.toISOString()};
  const saved=await db.reserve(record);
  if(!saved)return failure(409,'That time has just been booked. Please choose another.');
  return confirmed({booked:true,slot:record.slot,address:record.address},saved);
}
