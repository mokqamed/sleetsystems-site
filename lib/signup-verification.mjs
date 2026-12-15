import {createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual} from 'node:crypto';

const minute = 60_000;
const hour = 60 * minute;
const opaque = () => randomBytes(32).toString('hex');
const isToken = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const same = (saved, digest) => isToken(saved) && timingSafeEqual(Buffer.from(saved, 'hex'), Buffer.from(digest, 'hex'));

export function signupEmail(raw) {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length > 200 || email.indexOf('@') > 64) return null;
  return /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) ? email : null;
}

// Only keyed digests and short-lived counters go into this server-only collection.
// expiresAt is for physical cleanup. Every authorization decision checks its own deadline.
export function signupVerifier({db, secret, deliver, now = Date.now}) {
  if (typeof secret !== 'string' || secret.trim().length < 32) throw Error('Missing signup verification configuration');
  const digest = (...values) => createHmac('sha256', secret).update(JSON.stringify(values)).digest('hex');
  const records = db.collection('signupVerifications');
  const address = email => records.doc('address-' + digest('email', email));
  const expiry = t => new Date(t + 2 * hour);
  const closed = {status:410, error:'new-code-required'};
  const busy = seconds => ({status:429, error:'try-later', retryAfter:Math.max(1, Math.ceil(seconds / 1000))});

  async function send(email, network) {
    const ref = address(email);
    const source = records.doc('source-' + digest('network', network));
    const budget = records.doc('delivery-budget');
    const challengeId = opaque();
    const id = digest('challenge', email, challengeId);
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const reservation = await db.runTransaction(async tx => {
      const [account, origin, total] = await tx.getAll(ref, source, budget);
      const t = now();
      const recent = doc => (doc.data()?.sent || []).filter(at => at > t - hour);
      const sends = recent(account), networkSends = recent(origin), all = recent(total);
      if (sends.length >= 5) return busy(sends[0] + hour - t);
      if (sends.length && sends.at(-1) + minute > t) return busy(sends.at(-1) + minute - t);
      if (networkSends.length >= 60) return busy(networkSends[0] + hour - t);
      if (all.length >= 300) return busy(all[0] + hour - t);
      const expiresAt = expiry(t);
      tx.set(ref, {...account.data(), sent:[...sends,t], pending:id, expiresAt});
      tx.set(source, {sent:[...networkSends,t], expiresAt});
      tx.set(budget, {sent:[...all,t], expiresAt});
      return null;
    });
    if (reservation) return reservation;

    // Firestore may retry transaction callbacks. Deliver exactly once outside them.
    // A failed resend preserves the previous usable code and the rate limit.
    await deliver(email, code, randomUUID());
    return db.runTransaction(async tx => {
      const doc = await tx.get(ref);
      const state = doc.data();
      if (state?.pending !== id) return closed;
      delete state.pending;
      const t = now();
      state.challenge = {id, hash:digest('code', email, challengeId, code), until:t + 10 * minute, attempts:5};
      tx.set(ref, state);
      return {status:200, challengeId, retryAfter:60};
    });
  }

  async function verify(email, challengeId, code) {
    if (!isToken(challengeId) || typeof code !== 'string' || !/^\d{6}$/.test(code))
      return {status:400, error:'invalid-code'};
    const ref = address(email);
    const verificationToken = opaque();
    return db.runTransaction(async tx => {
      const doc = await tx.get(ref);
      const state = doc.data(), challenge = state?.challenge;
      const t = now();
      if (!challenge || !(challenge.until > t) || !(challenge.attempts > 0) ||
          !same(challenge.id, digest('challenge', email, challengeId))) return closed;
      if (!same(challenge.hash, digest('code', email, challengeId, code))) {
        challenge.attempts--;
        if (!challenge.attempts) delete state.challenge;
        tx.set(ref, state);
        return challenge.attempts ? {status:400, error:'incorrect-code'} : closed;
      }
      delete state.challenge;
      state.grant = {hash:digest('grant', email, verificationToken), at:t, until:t + 30 * minute};
      tx.set(ref, state);
      return {status:200, verificationToken};
    });
  }

  // Only final signup may consume a grant. A duplicate delivery cannot create
  // a second login, even if the first request has not finished creating it.
  async function consume(email, token) {
    if (!isToken(token)) return null;
    const ref = address(email);
    return db.runTransaction(async tx => {
      const doc = await tx.get(ref);
      const state = doc.data(), grant = state?.grant;
      if (!grant || !(grant.until > now()) || !same(grant.hash, digest('grant', email, token))) return null;
      delete state.grant;
      delete state.challenge;
      delete state.pending;
      tx.set(ref, state);
      return grant.at;
    });
  }

  return {send, verify, consume};
}
