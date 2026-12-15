import {signupEmail, signupVerifier} from "../lib/signup-verification.mjs";
import {sendSignupCode} from "../lib/signup-email.mjs";
import {rangeLabel} from "../lib/volume.mjs";
import {validatedInterest} from "../assets/store/interest.mjs";
// Real account sign-up: creates a Firebase Auth user (no store attached — the
// dashboard bounces store-less logins, so the account is inert until Mohammed
// approves it in sleet-admin), records the questionnaire in signupRequests/,
// and emails everything to sales@sleetsystems.com via Resend.
//
// Required env in the Vercel project (sleetsystems):
//   FIREBASE_SERVICE_ACCOUNT — the service-account JSON, verbatim
//   RESEND_API_KEY
//   SIGNUP_VERIFICATION_SECRET — independent random server key

import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

// The combined account checkbox refers to these versions of /terms and /privacy.
// Change this and the signup checkbox value when either document changes.
const AGREEMENT_VERSION = "2026-12-15";

const esc = (s) =>
  String(s || "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function ensureApp() {
  if (!getApps().length) {
    initializeApp({
      credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
    });
  }
}

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (["https://www.sleetpos.com", "https://sleetpos.com", "https://sleetsystems.com", "https://www.sleetsystems.com"].includes(origin)) return true;
  return process.env.NODE_ENV !== "production" && /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/.test(origin) &&
    origin === "http://" + req.headers.host;
}

function verifier() {
  ensureApp();
  return signupVerifier({
    db:getFirestore(), secret:process.env.SIGNUP_VERIFICATION_SECRET,
    deliver:(email, code, requestId) => sendSignupCode(email, code, {requestId, apiKey:process.env.RESEND_API_KEY}),
  });
}

async function verificationStep(req, res, email) {
  const sending = req.body.action === "send-code";
  try {
    const checks = verifier();
    // Use the platform-provided client address as an additional delivery limit.
    const network = (req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"] ||
      req.socket?.remoteAddress || "unknown").split(",")[0].trim().slice(0, 64);
    const {status, ...result} = sending
      ? await checks.send(email, network)
      : await checks.verify(email, req.body.challengeId, req.body.code);
    if (status === 429) res.setHeader("Retry-After", String(result.retryAfter));
    if (!sending && status === 200) {
      // Check existing accounts only after proving control of this mailbox.
      try {
        await getAuth().getUserByEmail(email);
        return res.status(409).json({ok:false, error:"email exists"});
      } catch (e) {
        if (e?.code !== "auth/user-not-found") throw e;
      }
    }
    return res.status(status).json({ok:status === 200, ...result});
  } catch {
    console.error("Signup email verification unavailable");
    return res.status(503).json({ok:false, error:"verification-unavailable"});
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "method not allowed" });
  }
  if (!allowedOrigin(req)) return res.status(403).json({ok:false, error:"invalid origin"});
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || ""))
    return res.status(415).json({ok:false, error:"use JSON"});
  const email = signupEmail(req.body?.email);
  if (!email) return res.status(400).json({ok:false, error:"invalid email"});
  if (req.body.action === "send-code" || req.body.action === "verify-code")
    return verificationStep(req, res, email);
  if (req.body.action !== undefined) return res.status(400).json({ok:false, error:"invalid action"});
  const {
    name, store, phone, password, agreement, monthlyCardVolumeRange,
    storeType, registers, currentPos, timeline, websiteInterest, notes, website,
  } = req.body || {};

  // honeypot field: real people never fill it in
  if (website) return res.status(200).json({ ok: true });

  if (agreement?.accepted !== true) {
    return res.status(400).json({ ok: false, error: "account terms must be accepted" });
  }
  if (agreement.version !== AGREEMENT_VERSION) {
    return res.status(412).json({ ok: false, error: "review current account terms" });
  }
  const volume = rangeLabel(monthlyCardVolumeRange);
  if (!volume) return res.status(400).json({ ok: false, error: "select a monthly card volume range" });
  if (phone && (typeof phone !== "string" || !/^(?:\+?1)?\d{10}$/.test(phone.replace(/[ ().-]/g, "")))) {
    return res.status(400).json({ ok: false, error: "invalid phone number" });
  }
  const acceptedAt = Date.now();

  if (typeof name !== "string" || !name.trim() || typeof store !== "string" || !store.trim() || typeof password !== "string" || !password) {
    return res.status(400).json({ ok: false, error: "missing required fields" });
  }
  if (String(password).length < 8 || String(password).length > 200) {
    return res.status(400).json({ ok: false, error: "password must be at least 8 characters" });
  }
  for (const v of [name, store, email, storeType, registers, currentPos, timeline]) {
    if (String(v || "").length > 200) {
      return res.status(400).json({ ok: false, error: "field too long" });
    }
  }
  if (String(phone || "").length > 50 || String(notes || "").length > 5000) {
    return res.status(400).json({ ok: false, error: "field too long" });
  }

  const websiteAnswer = websiteInterest ?? "";
  if (!["", "Yes", "I have one that needs updating", "Not sure yet", "No"].includes(websiteAnswer)) {
    return res.status(400).json({ ok: false, error: "invalid website interest" });
  }

  let emailVerifiedAt;
  try {
    emailVerifiedAt = await verifier().consume(email, req.body.verificationToken);
  } catch {
    console.error("Could not validate signup proof");
    return res.status(503).json({ok:false, error:"verification-unavailable"});
  }
  if (!emailVerifiedAt) return res.status(403).json({ok:false, error:"verification-required"});

  // ── Create the Auth user. No custom claims and no store doc: the dashboard
  // signs out any login without a storeId claim, so the account stays inert. ──
  let uid;
  try {
    const rec = await getAuth().createUser({
      email,
      password,
      displayName: String(name).slice(0, 100),
      emailVerified: true,
    });
    uid = rec.uid;
  } catch (e) {
    if (e && e.code === "auth/email-already-exists") {
      return res.status(409).json({ ok: false, error: "email exists" });
    }
    if (e && e.code === "auth/invalid-email") {
      return res.status(400).json({ ok: false, error: "invalid email" });
    }
    console.error("Could not create signup account");
    return res.status(500).json({ ok: false, error: "could not create account" });
  }

  // ── Pending request record for the sleet-admin approval list. ──
  const salesInterest = validatedInterest(req.body?.salesInterest);
  const request = {
    ...(salesInterest ? { salesInterest } : {}),
    uid,
    name: String(name),
    store: String(store),
    email,
    emailVerifiedAt,
    phone: String(phone || ""),
    monthlyCardVolumeRange,
    storeType: String(storeType || ""),
    registers: String(registers || ""),
    currentPos: String(currentPos || ""),
    timeline: String(timeline || ""),
    websiteInterest: websiteAnswer,
    agreement: {
      termsAccepted: true,
      privacyAcknowledged: true,
      version: AGREEMENT_VERSION,
      acceptedAt,
      method: "signup-checkbox",
    },
    notes: String(notes || ""),
    status: "pending",
    createdAt: Date.now(),
    source: "sleetsystems.com",
  };
  try {
    await getFirestore().collection("signupRequests").doc(uid).set(request);
  } catch {
    // Only roll back the new, store-less login from this request.
    console.error("Could not save signup request and terms acceptance");
    try {
      await getAuth().deleteUser(uid);
    } catch {
      console.error("Signup rollback needs manual review", uid);
    }
    return res.status(503).json({ ok: false, error: "could not finish signup" });
  }

  // ── Notify sales@. Best-effort: the account exists either way. ──
  try {
    const html = `
      <h2>New account sign-up from sleetsystems.com</h2>
      <p>The login account was created and is <strong>pending approval</strong> —
         it cannot reach a store until you attach one in sleet-admin.</p>
      <p><strong>Name:</strong> ${esc(name)}</p>
      <p><strong>Store:</strong> ${esc(store)}</p>
      <p><strong>Email:</strong> ${esc(email)}</p>
      <p><strong>Phone:</strong> ${esc(phone) || "—"}</p>
      <hr>
      <p><strong>Estimated monthly card volume</strong> ${esc(volume)}</p>
      <p><strong>Store type:</strong> ${esc(storeType) || "— (skipped)"}</p>
      <p><strong>Registers needed:</strong> ${esc(registers) || "—"}</p>
      <p><strong>Using today:</strong> ${esc(currentPos) || "—"}</p>
      <p><strong>Do they need a website?</strong> ${esc(websiteAnswer) || "— (skipped)"}</p>
      <p><strong>When they want to start:</strong> ${esc(timeline) || "—"}</p>
      <p><strong>Anything else:</strong></p>
      <p>${esc(notes || "—").replace(/\n/g, "<br>")}</p>
      <hr>
      <p><strong>Auth UID:</strong> ${esc(uid)}</p>
    `;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Sleet Systems Website <noreply@sleetsystems.com>",
        to: ["sales@sleetsystems.com"],
        reply_to: String(email),
        subject: `New account sign-up — ${String(store).slice(0, 80)}`,
        html,
      }),
    });
    if (!r.ok) console.error("Signup notification failed", r.status);
  } catch {
    console.error("Signup notification unavailable");
  }

  return res.status(200).json({ ok: true });
}
