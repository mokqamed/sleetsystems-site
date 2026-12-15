import {createHash, createHmac, randomUUID} from 'node:crypto';
import {sendVisitEmail} from './visit-email.mjs';

const hour = 60 * 60 * 1000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export class RequestLimit extends Error {}

// The slot itself is the booking lock. An opaque submission ID lets a browser
// that missed the response recover its own result without reserving it again.
export async function saveVisitRequest(kind, record, {
  db, requestId, network, secret, apiKey, send = sendVisitEmail, now = Date.now(),
}) {
  if (typeof secret !== 'string' || secret.trim().length < 32) throw new Error('Missing request configuration');
  const nonce = typeof requestId === 'string' && uuid.test(requestId) ? requestId : randomUUID();
  const {created, salesInterest, ...details} = record;
  const receipt = createHash('sha256').update(JSON.stringify([kind, nonce, details])).digest('hex');
  const ref = kind === 'booking' ? db.collection('salesVisits').doc(record.slot)
    : db.collection('salesPricingRequests').doc(receipt);

  // Keep only keyed counters for delivery limits. An old counter expires
  // logically even if the optional Firestore cleanup has not run yet.
  const limits = db.collection('visitRequestLimits');
  const counter = (type, value) => limits.doc(createHmac('sha256', secret)
    .update(JSON.stringify(['visit', kind, type, value])).digest('hex'));
  const mailbox = counter('mailbox', record.email.toLowerCase());
  const source = counter('source', network);
  const result = await db.runTransaction(async tx => {
    const saved = await tx.get(ref);
    if (saved.exists) {
      const prior = saved.data();
      return prior.receipt === receipt ? {merchantNotified:prior.merchantNotified === true} : false;
    }
    const [perEmail, perSource] = await tx.getAll(mailbox, source);
    for (const [snapshot, max] of [[perEmail, 5], [perSource, 30]]) {
      const current = snapshot.data();
      const active = current?.until > now;
      const count = active ? current.count : 0;
      if (count >= max) throw new RequestLimit();
      const until = active ? current.until : now + hour;
      tx.set(snapshot.ref, {count:count + 1, until, expiresAt:new Date(until)});
    }
    tx.create(ref, {...record, receipt, salesNotified:false, merchantNotified:false});
    return true;
  });
  if (result !== true) return result;

  // Only the transaction winner sends. Delivery problems must never undo
  // the reservation or make the merchant start a second request.
  async function notify(audience) {
    try {
      await send(kind, record, audience, {apiKey, requestId:ref.id});
      return true;
    } catch {
      console.warn(kind, audience, 'email pending');
      return false;
    }
  }
  const [salesNotified, merchantNotified] = await Promise.all([notify('sales'), notify('merchant')]);
  try {
    await ref.update({salesNotified, merchantNotified});
  } catch {
    console.warn(kind, 'email status update pending');
  }
  return {merchantNotified};
}
