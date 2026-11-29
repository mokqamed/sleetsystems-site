# Account-alert consent page repair

The owner authorized ISV conversion first, then consent-page repairs on November 29. Twilio ticket 30518013 requests conversion; Twilio has not completed it. The earlier support ticket 28917061 explicitly identifies empty dedicated terms and privacy URL fields as the reason for the registration rejection. URLs in the free-text description alone did not resolve that submission.

## Repair scope

- `/sms-consent-form`: publicly readable, printable optional paper consent for Sleet Systems account and service alerts, with an unchecked choice, mobile number, name, signature, date and form version. It makes no claim that every customer already completed this form.
- `/sms-disclosure` and `/terms#sms`: matching program identity, purpose, variable frequency, rate disclosure, STOP/HELP instructions, contact information, carrier disclosure and privacy links.
- `/privacy`: links to the restored disclosure and form; existing privacy policy wording preserved.
- `/sms-signup` and `/sms-signup/`: temporary redirects to the paper-form information. The old simulated-success web signup is not restored.
- Pages visibly say alerts are not active. No enrollment endpoint, Twilio setting, customer record or message is changed. Product sales pages still do not advertise texting.

## Verification

The full static website suite passes (61 checks). This repository has no frontend compiler or build script. `git diff --check` passes. Chrome preview reviewed at desktop and 390px phone width, including consent and signature fields. Production routing and deployment verification are recorded in the slot 18 branch-dashboard reference after release.

## Before registration and sending

Use this exact form in the actual optional service-agreement process; retain signed records, record their version and connect consent to the intended recipient before sending. Do not claim completed operational steps in the campaign application until they exist. Submit the current published Privacy and Terms URLs in the dedicated fields as well as the description, and read them back. A paid resubmission has not been authorized by this page repair.

Independent merchant receipt/marketing programs need their own registration and enrollment. Kent's proposed alcohol marketing requires the separate age-gated, optional consent flow; the platform account-alert form supplies no shopper marketing permission. App links to `sleetsystems.com/terms` use the updated canonical policy, and the product site's public `/terms` proxies it. Separate legacy app legal pages are outside this account-alert repair and must be reconciled before a merchant texting launch.

Sources checked November 29:

- [Twilio campaign onboarding guide](https://help.twilio.com/articles/11847054539547)
- [Required policy URL fields from June 30, 2026](https://www.twilio.com/en-us/changelog/a2p-10dlc-campaign-registration-will-require-privacy-policy-and-)
