// Shared by the optional form attachment and the server. Retain only public
// product vocabulary and capped totals. No URLs, timestamps or visitor IDs.
const pages=new Set(['home','features','pricing','book','signup','support','partnerships','dual-pricing','websites','store-signage']);
const features=new Set([
  'checkout','pricing','customer','wholesale','apple-wallet','google-wallet','wallet','apple-phone','google-phone',
  'lemon','lunch','ads','shelf-label','nutrition','sign','modifiers','kitchen-display','kitchen-tickets',
  'inventory','invoices','receiving','counting','reports','sales','sellers','clock','hours','permissions',
  'payments','processing','dual-pricing','display','rewards'
]);
const interactions=new Set([
  'rotate','expand','watch-checkout','watch-demo','compare','label-sizes','call','meet-online','get-pricing',
  'book','signup','cafe','grocery','convenience','restaurant','wallet-pass','feature-info','play','replay',
  'scroll','processing','inside'
]);
const sources=new Set(['direct','search','social','referral','email','google','bing','facebook','instagram','linkedin','tiktok','youtube','partner','other']);
const media=new Set(['none','organic','paid','social','referral','email','display','video','qr','other']);
const token=value=>typeof value==='string' && value.length<=40 ? value.trim().toLowerCase() : '';
const count=(n,min,max)=>Number.isSafeInteger(n) ? Math.max(min,Math.min(max,n)) : min;

function codes(values,allowed){
  if(!Array.isArray(values))return [];
  const result=new Set();
  for(const value of values.slice(0,32)){
    const code=token(value);
    if(allowed.has(code))result.add(code);
    if(result.size===8)break;
  }
  return [...result];
}

export function validatedInterest(raw){
  if(!raw || typeof raw!=='object' || Array.isArray(raw) ||
     !Object.hasOwn(raw,'consent') || raw.consent!==true)return null;
  const seen=codes(raw.pages,pages);
  const demos=codes(raw.features,features);
  const actions=codes(raw.interactions,interactions);
  if(!seen.length && !demos.length && !actions.length)return null;
  const source=token(raw.source);
  let medium=token(raw.medium);
  if(['cpc','ppc','paid-social','paid_social'].includes(medium))medium='paid';
  return {
    consent:true, pages:seen, features:demos, interactions:actions,
    visits:count(raw.visits,1,50), engagements:count(raw.engagements,0,200),
    source:sources.has(source)?source:'other', medium:media.has(medium)?medium:'other'
  };
}

// Read consent at submission time. If preferences are unavailable, the original
// form still submits with no extra fields.
export function interestForSubmission(){
  try{
    const salesInterest=validatedInterest(window.SleetPrivacy?.interest?.());
    if(salesInterest)return {salesInterest};
  }catch{}
  return {};
}
