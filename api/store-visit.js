import {saveVisitRequest, RequestLimit} from '../lib/visit-intake.mjs';
import {visit} from '../lib/visits.mjs';
import {initializeApp,getApps,cert} from 'firebase-admin/app';
import {getFirestore,FieldPath} from 'firebase-admin/firestore';
const origins=new Set(['https://www.sleetpos.com','https://sleetpos.com','https://sleetsystems.com','https://www.sleetsystems.com']);

function calendar(req){
  if(!getApps().length)initializeApp({credential:cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
  const db=getFirestore();
  const bookings=db.collection('salesVisits');
  const network=(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] ||
    req.socket?.remoteAddress || 'unknown').split(',')[0].trim().slice(0,64);
  const settings={db,network,requestId:req.body?.requestId,secret:process.env.SIGNUP_VERIFICATION_SECRET,
    apiKey:process.env.RESEND_API_KEY};
  return {
    savePricing:record=>saveVisitRequest('pricing',record,settings),
    reserve:record=>saveVisitRequest('booking',record,settings),
    async taken(first,last){
      const result=await bookings.orderBy(FieldPath.documentId()).startAt(first).endAt(last+'Z').select().get();
      return new Set(result.docs.map(d=>d.id));
    }
  };
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Vary','Origin');
  if(!origins.has(req.headers.origin))return res.status(403).json({error:'Use the SleetPOS website.'});
  res.setHeader('Access-Control-Allow-Origin',req.headers.origin);
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS')return res.status(204).end();
  if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return res.status(405).json({error:'Use the visit form.'});
  const pricing=req.body?.action==='pricing';
  const unavailable=pricing?'We couldn’t save your request. Please call 914-924-2638.':'Online visits are currently unavailable. Call 914-924-2638.';
  if(process.env.STORE_VISITS_ENABLED!=='true'||!process.env.FIREBASE_SERVICE_ACCOUNT||!process.env.RESEND_API_KEY||!process.env.SIGNUP_VERIFICATION_SECRET){
    return res.status(503).json({error:unavailable});
  }
  try{
    const result=await visit(req.body,calendar(req));
    return res.status(result.status).json(result.body);
  }catch(error){
    if(error instanceof RequestLimit)return res.status(429).json({error:'Too many requests. Try again in an hour or call 914-924-2638.'});
    return res.status(503).json({error:unavailable});
  }
}
