# Sleet Systems and SleetPOS public websites

Hand-written static HTML, CSS and JavaScript. No frontend framework or bundler is needed.

- `index.html`: Sleet Systems company website on `sleetsystems.com`.
- `product/index.html`: SleetPOS merchant overview and Pricing view.
- `product/book`, `signup`, `features`, `support`, `partnerships`: related merchant pages.
- `assets/merchant-system.css` and `assets/merchant-pages.css`: shared visual system.
- `TYPOGRAPHY.md`: Manrope sizes, weights, spacing and usage guidelines.
- `api/signup.js` and `api/partner.js`: existing production form endpoints.
- `privacy/` and `terms/`: shared corporate policy pages.
- `sms-disclosure/`, `sms-consent-form/` and the SMS section of `terms/` describe Sleet Systems account and service alerts for merchant contacts. Restored on 2026-11-29 for registration review, with a clear notice that alerts are not active. The consent form is printable paper evidence, with an unchecked choice and signature/date lines; it does not submit or save consent online. `/sms-signup` redirects to it. These pages do not enroll shoppers in independent merchants' programs or enable SMS delivery.

## Local preview

```sh
python3 tools/preview.py
```

Open `http://127.0.0.1:4317/`. Pricing is `/?view=pricing`, Book a Demo is `/book/`, and the company site is `/company/`. Static pages and assets are served with development caching disabled. This server does not implement form submissions.

Login, password reset and activation are real Next.js dashboard pages in the separate `DASH-merchant-auth` worktree. The local website redirects those paths to its production preview on `http://127.0.0.1:4320`. Start that preview from the dashboard worktree with `npm run build` and `npm run start -- --hostname 127.0.0.1 --port 4320`. These preview redirects exist only in `tools/preview.py`.

## Production routing

The Vercel project `sleetsystems-projects/sleetsystems` hosts this static repository. The merchant dashboard proxies its public routes on `www.sleetpos.com` to this repository's `/product/` pages and `/assets/` files. Authenticated dashboard routes and real login stay in the dashboard project. Keep the public proxy allowlist narrow.

The root `vercel.json` redirects company-domain product links to `www.sleetpos.com`. The dashboard proxies to `/product/…` to avoid redirect loops. Login links use `/login/` on the merchant site. The matching dashboard branch also directs the legacy `/pricing` URL to `/?view=pricing`.

## Release and review

The merchant website and matching dashboard auth styles are a coordinated release. Review proofs and verification records are in `../../Design/review/merchant-website-2026-10-06/`. The dashboard auth source is maintained in its own repository. Pushing `main` deploys each project through its existing Vercel integration; verify both production domains and the proxied merchant routes after release.

Preserve form request contracts and authentication behavior while editing visuals. Use the typography guide rather than introducing page-local font stacks. The SMS program terms changed on 2026-11-29; app links to the canonical brand-site policies receive the update. Keep any separately served legal copies synchronized before enabling texting.

## Signup photograph

The two local `assets/store/bodega*.webp` sizes show [a New York convenience store photographed by Matthew Zheng](https://unsplash.com/photos/inside-a-convenience-store-with-snacks-and-drinks-8ZUcq8z2SMM). Downloaded December 14, 2026 under the [Unsplash License](https://unsplash.com/license). The image illustrates the setting. It does not identify a SleetPOS customer. The booking page keeps its existing market photograph.

## Website requests and CRM

The signup page uses three JSON POSTs to /api/signup. First, send-code emails a six-digit code through Resend. Then verify-code checks the code against the address and the browser’s challenge. Only the final submission consumes the single-use proof, creates an email-verified Firebase login, and records the pending signup for owner review. Store access still requires approval. The business questions can be skipped. The monthly card volume range and current agreement are required.

Before deployment, set SIGNUP_VERIFICATION_SECRET in the site's server environment to an independent random secret generated from at least 32 random bytes. Keep it stable across instances and separate from Firebase and Resend credentials. Rotating it invalidates outstanding codes and proofs. Check the sending domain, the dashboard proxy for /api/signup, the new page and the matching JS module together. A private test inbox does not confirm delivery by the production mail provider.

Keep signupVerifications restricted to the server. Enable [Firestore TTL](https://firebase.google.com/docs/firestore/ttl) on its expiresAt field for cleanup. Verification checks deadlines directly. A code lasts ten minutes with five guesses. Successful verification allows thirty minutes to complete signup. Each address has a one-minute resend delay and five sends per hour. A network can request 60 sends per hour, and the whole site can request 300. Failed sends count toward these limits. The verification records contain keyed digests, times and counters. Avoid logging request bodies or returning provider errors to the browser.

A visitor can choose a visit time before entering contact details. Direct bookings require a volume range. A quote carries the exact amount forward in the same tab only for the same business and contact. A range must never be stored as invented cents.

The website needs FIREBASE_SERVICE_ACCOUNT, RESEND_API_KEY and SIGNUP_VERIFICATION_SECRET. The pricing and visit service checks STORE_VISITS_ENABLED for the value true. Coordinate release with the merchant dashboard rewrites for /api/store-visit and /dual-pricing. Signups, pricing requests and visits stay in their respective request collections. The owner reviews them in Sales intelligence and calls the business before choosing **Add to CRM** and **Save lead**. Account approval and reservations remain separate. Leave the three automatic website-to-CRM triggers out of deployments. The admin review queue needs read access to the same Firebase project. Local previews never send real requests.

Both forms save the request before sending separate transactional emails to sales and the merchant. The notification flags record provider acceptance. A failed or interrupted email leaves the request in manual review. A false flag needs follow-up. Replaying the same form submission returns its saved result without another email. The booking slot is unique across all stores.

The server limits each type of submission to five per mailbox and thirty per network per hour. Keep visitRequestLimits server-only. Configure Firestore TTL on expiresAt for cleanup of hashed counters. Expiration is enforced in the application independently of TTL.

## First-visit opening

The homepage draws the snowflake and moves it to the header. The opening,
header, payment card and footer all use `assets/sleet-mark.svg`. The animation
plays on the first visit and on explicit homepage refreshes. Direct links,
reduced motion, and a scroll or tap skip the sequence.

On other pages the opening appears only if the first visit in a tab is
still preparing its visible content after 600 ms. Readiness means the DOM,
above-the-fold eager images, and fonts. Analytics, offscreen images and embeds
do not hold it open. It disappears as soon as those are ready, without a
minimum display time. Image errors also count as settled.

The 160 CSS px logo is the only visible opening content, with an accessible
"Loading website" status. The two-second intro plays once and then holds its last
frame. It is removed after at most
8 seconds from navigation, or immediately on keyboard/pointer interaction or
leaving the tab/page. Reduced-motion preferences use a still image. Fast first
visits, subsequent pages, reloads, history restores, and browsers that block
session storage do not show it. A session is scoped to each site's origin and tab;
this is not a permanent first-ever-visitor cookie.

The 320 px website artwork is about 729 KB, renders at 160 CSS px for sharpness on
2× displays, retains the approved 1.5× / 60 fps timing, and is fetched only after
a slow first visit is detected. Regenerate it with `python3 tools/export-opening.py` (Pillow
required). The 384 px website intro and loop use the same vector as the header.
The website motion manifest tracks this source and its animation files.

Standalone pending states use a 96 CSS px logo with accessible loading copy.
Ready/error text and the calendar fallback link remain visible. Submit buttons
keep their compact 28 px indicator and action text. The website’s 3.317-second loop
reverses 50 ms after its shine, matching the approved quick-reverse revision.
Reduced motion uses the still artwork. Run `npm test` to verify the fast, slow,
repeat, accessibility, failure and cleanup cases.
