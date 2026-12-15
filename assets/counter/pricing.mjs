export function amount(input){
  const value=input.trim().replace(/^\$\s*/,'');
  if(!/^(?:\d{1,10}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?$/.test(value))return null;
  const [whole,cents='']=value.replaceAll(',','').split('.');
  const result=Number(whole)*100+Number(cents.padEnd(2,'0'));
  return result<=999999999999?result:null;
}

export function choices(cents){
  if(cents==null||cents<2000000)return ['purchase'];
  if(cents<4000000)return ['review','purchase'];
  return ['placement','purchase'];
}

const purchasePrice = 899;
export const labelPrinterPrice = 90;
export const labelPrinterNote = 'A label printer is $' + labelPrinterPrice + ' extra and yours to keep.';

export const plans={
  purchase:{label:'Buy & own',description:'Pay once and own all five pieces.'},
  review:{label:'Custom quote',description:'Ask about a lower purchase price based on your verified card volume. You own the equipment you buy.'},
  placement:{label:'Placement',description:'Sleet owns the five-piece setup. Return all placement equipment within two weeks after service ends.'}
};

const preferredQuote = {
  ...plans.review,
  headline: 'Unlock preferred hardware pricing.',
  description: 'Your processing volume may qualify you for a lower purchase price. The equipment is yours to keep.'
};

// The preferred wording changes the invitation, never the price or eligibility.
export function offerDetails({choice, cents, printer}) {
  const plan = choice === 'review' && cents >= 3000000 && cents < 4000000
    ? preferredQuote : plans[choice];
  if (!printer) return plan;
  const description = choice === 'placement'
    ? 'The $' + labelPrinterPrice + ' buys only the label printer, which you keep. ' + plan.description
    : plan.description + ' Includes a separate $' + labelPrinterPrice + ' label printer purchase.';
  return {...plan, description};
}

export function quote(cents,choice,printer){
  if(!Number.isSafeInteger(cents)||cents<0||cents>999999999999||!choices(cents).includes(choice)||typeof printer!=='boolean')return null;
  return {cents,choice,printer,price:choice==='review'?null:(choice==='purchase'?purchasePrice:0)+(printer?labelPrinterPrice:0)};
}

// Quotes can be carried to booking in this tab, but only for the same contact.
export function sameQuoteContact(saved, current) {
  return ['business','person','email','phone'].every(field=>{
    const normalize=value=>{
      if(typeof value!=='string')return '';
      if(field==='phone')return value.replace(/[ ().-]/g,'').replace(/^\+?1(?=\d{10}$)/,'');
      return value.trim().toLowerCase().replace(/\s+/g,' ');
    };
    const expected=normalize(saved?.[field]);
    return expected && expected===normalize(current?.[field]);
  });
}

export const key='sleet-offer';
export function savedOffer(){
  try{
    const v=JSON.parse(sessionStorage.getItem(key));
    if(v)return quote(v.cents,v.choice,v.printer);
  }catch{}
  return null;
}
