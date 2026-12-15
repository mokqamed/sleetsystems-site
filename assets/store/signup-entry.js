import { bindPhone } from '../counter/contact-inputs.mjs';

const byId = id => document.getElementById(id);
const entry = byId('join-email');
const verify = byId('join-verify');
const address = byId('join-address');
const code = byId('join-code');
const resend = byId('join-resend');
const change = byId('join-change');
const emailButton = entry.querySelector('[type=submit]');
const verifyButton = verify.querySelector('[type=submit]');
const emailError = byId('join-email-error');
const codeError = byId('join-code-error');
const notice = byId('join-code-status');
const details = byId('existing-signup');
const finalEmail = byId('s-email');
bindPhone(byId('s-phone'));

// Only the route is passed between pages. The visit is already booked.
const visitBooked = location.hash === '#from-visit';
if (visitBooked) {
  const headerAction = document.querySelector('.nav-actions .book-link');
  headerAction.href = 'tel:+19149242638';
  headerAction.textContent = 'Call us';
  const next = byId('signup-next');
  next.href = '/features/';
  next.textContent = 'Explore features';
}

// A refresh starts over. Keep both credentials out of the URL and browser storage.
let challenge = null;
let proof = null;
let busy = false;
let nextSend = 0;
let timer;

function updateResend() {
  clearTimeout(timer);
  const seconds = Math.ceil((nextSend - Date.now()) / 1000);
  resend.disabled = busy || seconds > 0;
  resend.textContent = seconds > 0
    ? 'Resend in ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
    : 'Resend code';
  if (seconds > 0 && !verify.hidden) timer = setTimeout(updateResend, 1000);
}

function pending(active, button) {
  busy = active;
  address.readOnly = code.readOnly = active;
  emailButton.disabled = change.disabled = active;
  verifyButton.disabled = active || !challenge;
  if (active) button.setAttribute('aria-busy', 'true');
  else button.removeAttribute('aria-busy');
  updateResend();
}

function showEntry(message = '') {
  if (busy || byId('signupSubmit').disabled) return;
  if (verify.hidden) challenge = null;
  proof = null;
  code.value = finalEmail.value = '';
  byId('s-password').value = byId('s-confirm').value = '';
  byId('s-agreement').checked = false;
  byId('signupStatus').textContent = '';
  details.hidden = verify.hidden = true;
  byId('join').hidden = entry.hidden = false;
  emailError.textContent = message;
  clearTimeout(timer);
  address.focus();
  address.select();
}

function clearCodeError() {
  code.removeAttribute('aria-invalid');
  codeError.textContent = notice.textContent = '';
  byId('join-login').hidden = true;
}

address.addEventListener('input', () => {
  address.removeAttribute('aria-invalid');
  emailError.textContent = '';
});
code.addEventListener('input', () => {
  code.value = code.value.replace(/\D/g, '').slice(0, 6);
  if (challenge) clearCodeError();
});
change.addEventListener('click', () => showEntry());
byId('s-email-change').addEventListener('click', () => showEntry());

async function request(body) {
  const response = await fetch('/api/signup', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    cache: 'no-store', body: JSON.stringify(body)
  });
  return {status: response.status, data: await response.json()};
}

async function sendCode() {
  if (busy) return;
  const again = !verify.hidden;
  const email = again ? byId('join-destination').textContent : address.value.trim().toLowerCase();
  emailError.textContent = '';
  if (!again && (!address.validity.valid || !email.includes('@') || !email.split('@')[1].includes('.'))) {
    emailError.textContent = address.validationMessage || 'Enter a valid email address.';
    address.setAttribute('aria-invalid', 'true');
    address.focus();
    return;
  }
  clearCodeError();
  // Returning from Change with the same address should keep the code they have.
  if (!again && challenge?.email === email && Date.now() < nextSend) {
    entry.hidden = true;
    verify.hidden = false;
    updateResend();
    code.focus();
    return;
  }
  const button = again ? resend : emailButton;
  const feedback = again ? codeError : emailError;
  pending(true, button);
  try {
    const {status, data} = await request({action:'send-code', email});
    if (status === 429) {
      const seconds = data.retryAfter || 60;
      nextSend = Date.now() + seconds * 1000;
      const minutes = Math.ceil(seconds / 60);
      feedback.textContent = 'Please wait ' + (minutes === 1 ? 'a minute' : minutes + ' minutes') + ' before requesting another code.';
    } else if (status === 400) {
      feedback.textContent = 'Enter a valid email address.';
      address.setAttribute('aria-invalid', 'true');
    } else if (status === 200 && data.ok && data.challengeId) {
      challenge = {email, id:data.challengeId};
      nextSend = Date.now() + data.retryAfter * 1000;
      address.value = byId('join-destination').textContent = email;
      entry.hidden = true;
      verify.hidden = false;
      code.value = '';
      if (again) notice.textContent = 'New code sent. Use the latest email.';
    } else throw Error();
  } catch {
    feedback.textContent = 'We couldn’t send the code. Please try again in a minute.';
  } finally {
    pending(false, button);
    if (!verify.hidden && challenge && !codeError.textContent) code.focus();
  }
}
entry.addEventListener('submit', event => { event.preventDefault(); return sendCode(); });
resend.addEventListener('click', sendCode);
emailButton.disabled = false;

verify.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !challenge) return;
  clearCodeError();
  if (!/^\d{6}$/.test(code.value)) {
    codeError.textContent = 'Enter all six digits.';
    code.setAttribute('aria-invalid', 'true');
    code.focus();
    return;
  }
  pending(true, verifyButton);
  const {email, id} = challenge;
  try {
    const {status, data} = await request({action:'verify-code', email, challengeId:id, code:code.value});
    if (status === 200 && data.ok && data.verificationToken) {
      proof = {email, token:data.verificationToken};
      challenge = null;
      code.value = '';
      byId('join').hidden = verify.hidden = true;
      finalEmail.value = email;
      details.hidden = false;
      const heading = details.querySelector('.step.active h2');
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'center'});
    } else if (status === 400) {
      codeError.textContent = 'That code didn’t match. Check the email and try again.';
      code.setAttribute('aria-invalid', 'true');
      code.select();
    } else if (status === 409 || status === 410) {
      challenge = null;
      code.value = '';
      byId('join-login').hidden = status !== 409;
      codeError.textContent = status === 409
        ? 'You already have an account with this email.'
        : 'This code is no longer valid. Request a new one.';
    } else throw Error();
  } catch {
    codeError.textContent = 'We couldn’t check this code. Please try again.';
  } finally {
    pending(false, verifyButton);
  }
});

// Optional business questions and final application.
var answers = {};
var current = 0;
var firstStep = true;
var steps = document.querySelectorAll(".step");
var TOTAL = steps.length;
var fill = document.getElementById("progressFill");
var backBtn = document.getElementById("backBtn");
var otherWrap = document.getElementById("otherWrap");
var otherInput = document.getElementById("otherInput");

function show(n) {
  current = n;
  steps.forEach(function (s) {
    s.classList.toggle("active", Number(s.dataset.step) === n);
  });
  const activeHeading = document.querySelector('.step.active h2');
  if (activeHeading && !firstStep) { activeHeading.tabIndex = -1; activeHeading.focus({ preventScroll: true });
    if (activeHeading.getBoundingClientRect().top < 94) activeHeading.scrollIntoView({ block: "start" }); }
  firstStep = false;
  document.querySelectorAll('.opts').forEach(function (group) {
    group.querySelectorAll('.opt').forEach(function (button) {
      button.setAttribute('aria-pressed', String(answers[group.dataset.key] === button.textContent.trim()));
    });
  });
  fill.style.width = ((n + 1) / TOTAL * 100) + "%";
  backBtn.classList.toggle("show", n > 0);
  document.getElementById("skipBtn").classList.toggle("hide", n === TOTAL - 1);
  if (n !== 0) otherWrap.classList.remove("show");
}
document.getElementById("skipBtn").addEventListener("click", function () {
  show(TOTAL - 1);
});

document.querySelectorAll(".opts").forEach(function (group) {
  group.addEventListener("click", function (e) {
    var b = e.target.closest(".opt");
    if (!b) return;
    if (b.dataset.other) {
      otherWrap.classList.add("show");
      otherInput.focus();
      return;
    }
    answers[group.dataset.key] = b.textContent.trim();
    show(current + 1);
  });
});

function otherGo() {
  var v = otherInput.value.trim();
  if (!v) { otherInput.focus(); return; }
  answers.storeType = "Other: " + v;
  show(1);
}
document.getElementById("otherGo").addEventListener("click", otherGo);
otherInput.addEventListener("keydown", function (e) {
  if (e.key === "Enter") { e.preventDefault(); otherGo(); }
});

backBtn.addEventListener("click", function () {
  if (current > 0) show(current - 1);
});

var form = document.getElementById("signupForm");
var agreement = document.getElementById("s-agreement");
var btn = document.getElementById("signupSubmit");
var status = document.getElementById("signupStatus");
form.addEventListener("input", function () {
  if (!btn.disabled) {
    status.textContent = "";
    status.className = "form-status";
  }
});
form.addEventListener("submit", async function (e) {
  e.preventDefault();
  if (btn.disabled) return;
  if (!proof || form.email.value !== proof.email) {
    showEntry("Please verify your email to continue.");
    return;
  }
  var data = {
    verificationToken: proof.token,
    agreement: { accepted: agreement.checked, version: agreement.value },
    salesInterest: window.SleetPrivacy?.interest() || undefined,
    name: form.name.value.trim(),
    store: form.store.value.trim(),
    email: proof.email,
    phone: form.phone.value.trim(),
    monthlyCardVolumeRange: form.elements.monthlyCardVolumeRange.value,
    password: form.password.value,
    notes: form.notes.value.trim(),
    website: form.website.value,
    storeType: answers.storeType || "",
    registers: answers.registers || "",
    currentPos: answers.currentPos || "",
    timeline: answers.timeline || "",
    websiteInterest: answers.websiteInterest || ""
  };
  status.textContent = "";
  status.className = "form-status";
  if (!data.name || !data.store || !data.email || !data.phone || !data.password) {
    status.textContent = "Please fill in your name, store name, email, phone, and password.";
    status.className = "form-status err";
    return;
  }
  if (!form.phone.reportValidity() || !/^(?:\+?1)?\d{10}$/.test(data.phone.replace(/[ ().-]/g, ""))) {
    form.phone.focus();
    status.textContent = "Enter a 10-digit US phone number with area code.";
    status.className = "form-status err";
    return;
  }
  if (data.password.length < 8) {
    status.textContent = "Your password needs at least 8 characters.";
    status.className = "form-status err";
    return;
  }
  if (data.password !== form.confirm.value) {
    status.textContent = "The passwords do not match.";
    status.className = "form-status err";
    return;
  }
  if (!form.elements.monthlyCardVolumeRange.reportValidity()) return;
  if (!agreement.reportValidity()) return;
  btn.disabled = backBtn.disabled = byId('s-email-change').disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.textContent = "Creating your account…";
  try {
    const result = await request(data);
    if (result.status === 403 && result.data.error === 'verification-required') {
      btn.disabled = false;
      showEntry('Please verify your email again. Your business details are still here.');
      return;
    }
    if (result.status === 412) {
      agreement.checked = false;
      status.textContent = 'Our terms changed. Refresh this page to review the latest version before signing up.';
    } else if (result.status === 409) {
      status.innerHTML = 'This email already has an account. <a href="/login/">Log in instead</a>, or use a different email.';
    } else if (result.status === 200 && result.data.ok) {
      proof = null;
      form.password.value = form.confirm.value = '';
      details.hidden = byId('quiz').hidden = true;
      byId('doneEmail').textContent = data.email;
      const confirmation = byId('doneView');
      byId('join').hidden = confirmation.hidden = false;
      if (!visitBooked) {
        document.querySelector('.nav-actions .book-link').href = byId('signup-next').href;
      }
      confirmation.querySelector('h1').focus({preventScroll: true});
      window.scrollTo({top: 0, behavior: 'instant'});
      window.SleetPrivacy?.signupComplete();
      return;
    } else {
      status.textContent = 'We couldn’t create your account. Please try again or email sales@sleetsystems.com.';
    }
  } catch {
    status.textContent = 'We couldn’t confirm your signup. Check your connection and try again.';
  } finally {
    btn.removeAttribute('aria-busy');
    if (byId('quiz').hidden === false) {
      btn.disabled = backBtn.disabled = byId('s-email-change').disabled = false;
      btn.textContent = 'Create account';
    }
  }
  status.className = 'form-status err';
});

// arriving from an industry card on the front page: preselect the store
// type and start at question two
var pre = new URLSearchParams(location.search).get("type");
if (pre && pre !== "other") {
  var valid = Array.prototype.some.call(
    document.querySelectorAll('.opts[data-key="storeType"] .opt'),
    function (b) { return b.textContent.trim() === pre; }
  );
  if (valid) {
    answers.storeType = pre;
    show(1);
  } else {
    show(0);
  }
} else if (pre === "other") {
  show(0);
  otherWrap.classList.add("show");
  otherInput.focus();
} else {
  show(0);
}
