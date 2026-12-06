# Phase 5 security review notes

Scope: local source review of the improved application, plus the isolated
verification recorded in the implementation report. This is not a penetration
test, compliance claim, or approval to expose the system to real patient data.
Detailed runtime observations must be recorded only after the applicable tests
run successfully.

| Severity | Condition / affected code | Finding and disposition |
| --- | --- | --- |
| Medium, fixed | Successfully authenticated dashboard or profile page; `middleware.ts` | Protected page shells previously advertised a shared-cache lifetime. The APIs already sent `private, no-store`, and the shell contained no patient records. Middleware now marks successful protected page responses `private, no-store` as well. |
| Medium, fixed | Concurrent app startup / model initialization; `app/api/appointments/route.js`, `lib/database-health.js` | One process could keep rejecting bookings after its local model initialization failed, even when MongoDB had the correct slot index. The app now reports that model event separately and checks the live topology and exact slot index. Missing or invalid slot indexes still block writes. |
| Medium | Patient or active-doctor logout; `lib/auth.js`, `app/api/users/route.js`, `app/api/doctors/login/route.js` | These logout routes clear cookies but do not revoke copied JWTs server-side. Expiry and doctor suspension still apply, and admin logout is revocable. Approve a narrowly scoped revocation policy separately before changing the session contract. |
| Medium | Password guessing or subscriber lockout pressure; `lib/auth-rate-limit.js`, `lib/auth-store.js` | The shared limiter uses fixed windows with both account and role budgets. It can briefly reject legitimate attempts against a busy account or role. Measure false positives and consider trusted edge controls, then review options before changing the policy. |
| Low | Public review submitted by its owning patient; `services/appointment-reads.js`, `app/my-appointments/page.tsx` | Public response hides patient identity but does not remove identifying text a patient types into the review. Review explicit disclosure, moderation and retention with the product owner. React renders text, not arbitrary HTML. |
| Low | External profile photo is viewed; `lib/profile-image.js`, `app/components/profile-photo.tsx` | Legacy external image URLs are rendered directly to preserve historical records. The browser can disclose its IP to the image host; the application does not fetch untrusted hosts on the server. Review whether a future upload/link policy should disallow new third-party hosts. |
| Low | A valid upload is not saved, or a doctor is suspended before saving it; `app/api/profile/image/route.js` | An unused image may remain with the provider. Profile writes still require a verified session. Plan a separately approved retention/cleanup policy rather than deleting existing assets. |

Test isolation fix: the new shared fixture refuses runtime dotenv files and
passes empty Cloudinary values to the app it starts. This prevents the test
photo route from inheriting external provider settings from a developer checkout.
The test stacks generate their own signing keys, only start loopback listeners,
and do not accept external target URLs.

Read checks covered the explicit appointment scopes and immutable ownership
filters, role cookies, redirects, same-origin mutations, expiry, query allowlists,
typed update fields, JSON size, image MIME and pixel bounds, MongoDB transaction
prerequisites, bounded migration guards, and private API caching. The gate
tests known regressions in these areas; logs are allowlisted operational
metadata, not raw exception or user content. No broad security guarantee is
inferred from those controls. Re-run live registry audits and the full synthetic
network suite before treating this phase as verified.
