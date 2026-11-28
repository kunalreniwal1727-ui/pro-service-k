# Roadmap

- [x] Audit Admin routes, database permissions, storage and sensitive actions; fix confirmed vulnerabilities without deleting data or changing owner roles. 29 distinct security checks pass across Admin, chat and payment suites; all nine Admin pages redirect signed-out visitors. Protected fields, null-safe owner checks, private append-only audit, sensitive-action limits, password protections and webhook replay checks are applied. Existing public allowlisted functions and policy-free private counters explain the remaining advisory warnings.
- [ ] Verify owner-authorized Admin actions and customer/professional denial in real signed-in sessions — not exercised because no owner sign-in or test accounts were used.
- [x] Check the latest reported utility overload error; the active helper is valid and the preview build passes.

- [x] Fix cropped banner subjects across the homepage hero and promotional carousel at mobile, tablet, laptop, and large desktop widths; preserve existing assets, copy, and layout direction. The hero subject remains visible; all four carousel images use full-image framing, and controls stay outside the photos with mobile clearance. Verified at 320px, 390px, 768px, 1280px, and 1920px with no horizontal overflow or page errors.
- [x] Verify the reported `src/pages/NotFound.tsx` diagnostic against active source and current type-check; the legacy file is absent and active TypeScript check passes.

- [x] Add Admin-only demo marking and removal for explicitly marked non-Admin accounts; database checks protect Admins and identity/profile uploads are cleaned after removal.
- [ ] Verify demo marking and removal in an authorized Admin session using a designated demo account — not exercised to avoid deleting an account without explicit designation.
- [x] Check the reported `src/main.tsx` TypeScript diagnostic; that legacy file is absent from the active project, and the active source type-check passes.

- [x] Restrict chat to assigned accepted/active bookings across discovery, booking cards, inbox, database reads/writes, reports, and attachments; preserve completed-booking chat. Four access tests pass, database policies/grants are confirmed, and public profile controls were checked on desktop and mobile.
- [ ] Exercise messaging in an existing signed-in accepted booking and confirm rejection/cancellation blocks it — requires a real customer or professional session; no test account or booking was created.
- [x] Fix owner-only platform cleanup: preserve the verified super-admin identity through the protected database call, reject missing identities, and confirm no alternate cleanup caller exists.
- [x] Keep booking maps beneath chat and verification dialogs by isolating Leaflet's internal stacking layers.
- [x] Enable Google sign-in in the existing account dialog and import missing Google name/photo into the private profile without replacing edits; five profile tests pass, desktop/phone screens fit, and the managed OAuth handoff is verified.
- [ ] Verify Google account authorization and persisted profile end-to-end — requires the user's Google authorization; no Google credentials, new test accounts, or role changes were used.
- [x] Check the reported `src/lib/utils.ts(2,4)` diagnostic; the current utility uses the valid `twMerge(clsx(inputs))` call and has no two-argument call.

- [x] Restrict full reward configuration reads to the authorized owner and preserve audited writes; live grants/RLS inspection and five read-only security checks confirm the customer-settings allowlist and blocked guest access, without UI changes or account creation.
- [x] Check the reported `src/App.tsx` selectedId diagnostic: that file is absent; selectedId is a package selection value, not a JSX component.

- [x] Recheck signup OTP delivery: email signup is enabled and confirmation remains required; website configuration matches the checked backend, but available recent logs contain no signup/resend attempts, so the current delivery failure cannot yet be attributed to suppression or a sender issue.
- [x] Harden signup/resend error handling, normalize the verification address, prevent concurrent sends, and preserve the existing successful-send cooldown.
- [x] Remove signup/resend messages that claim confirmed delivery when only the request was accepted; preserve existing authentication and verification requirements.
- [ ] Diagnose the missing signup OTP and confirm email arrival/verification — waiting for the exact signup address or a fresh signup attempt with corresponding logs; no accounts, emails, or sender domains were created.

- [x] Check the reported `src/lib/utils.ts(3,14)` diagnostic against the active helper; it only exports `cn` and does not contain a React component requiring `children`.
- [x] Implement real nearby discovery, consent-based foreground location sharing, Quick Service, saved customer addresses, live-sharing status on accepted bookings, and private realtime pre-booking/booking chat with reports, blocks, and owner review; existing booking and reward calculations remain intact.
- [x] Keep precise GPS limited to assigned active bookings; protect public discovery with a private randomized offset, rounded distance bands, and no anonymous access to live-location rows.
- [x] Verify the public services page with real listings at a phone width, confirm no horizontal overflow or page errors, and pass the read-only guest privacy suite without creating users or bookings.
- [x] Add the selected OpenStreetMap view to active customer/professional booking cards using only booking-authorized coordinates; retain manual addresses and make no road-time ETA claims.
- [x] Check the reported `src/pages/Index.tsx(22,19)` diagnostic; that legacy file is absent, so no unrelated source was changed.
- [ ] Verify the live marker and tiles with an existing signed-in active booking — no preview sign-in or active booking was available, and no test data was created.
- [ ] Choose an address-lookup provider if address suggestions are wanted; manual and saved address entry remain available meanwhile.
- [ ] Apply the selected chat-send limit and unanswered Quick Service timeout after the user answers the pending choices.

- [x] Implement Booking Protection, persistent service history, accurate receipts, customer support cases, Admin case handling, configurable eligibility, and role-scoped evidence/updates; the preview build passes, and tests or fake-account flows were not run per request.
- [x] Check the reported `src/main.tsx(4,11)` diagnostic against the active source; the legacy entry file is absent, so no unrelated code was changed.
- [x] Check the latest `src/pages/Index.tsx(5,5)` diagnostic; that legacy file is absent, so the active TanStack homepage was left unchanged.
- [x] Implement the uploaded ProService Professional Growth Program with real performance tiers, transparent earnings, repeat-customer insights, fair retention messaging, audited owner controls, and privacy-safe accepted-booking contacts; database objects and the latest preview build are confirmed. Owner-only UI actions were not exercised because owner sign-in remains deferred.

- [x] Add owner-scoped persistent professional favorites and verified favorite-state controls across discovery, profiles, and completed booking history.
- [x] Add real repeat-booking history, safe prefilled rebooking with current price/rewards, and customer dashboard views.
- [x] Add privacy-safe professional retention aggregates; verify favorite ownership, duplicate prevention, history rebooking, and mobile layout.
- [x] Confirm the reported `src/lib/utils.ts` click-handler error is not present in the active utility file.
- [x] Sweep Favorites and repeat-booking entry points, error states, database visibility, and retention-stat paths; guest sign-in resumes favorites, suspended professionals are hidden/blocked, Book Again restores current details and price, and 37 live checks plus both discovery flows pass.

- [x] Add persistent, transaction-safe rewards earning, redemption, cancellation restoration, expiry, and fraud safeguards.
- [x] Integrate customer rewards into dashboard and booking price breakdown without advance payments.
- [x] Add secured Admin configuration, campaigns, account controls, and audited adjustments.
- [x] Verify 20 rewards rules and nine existing privacy checks; exercise a discounted booking through professional acceptance, OTP, completion, and a persisted customer wallet on mobile.
- [ ] Verify owner-authorized configuration changes, audited adjustments, and campaigns end-to-end — the signed-in account is not an Admin and `/admin` redirects home; requires the existing owner account. No privileges or ownership were changed.

- [x] Fix the six selected scan findings: private profiles, public review/package scope, and public file listings; nine live privacy tests pass and guest reviews/photos plus signed-in account access are verified. Public reviewer name/photo projection is intentional, with no private contact fields.
- [x] Check the latest reported undefined `isOpen` error: `src/pages/Index.tsx` is absent, and the active homepage uses explicitly initialized state; the preview build passes.

- [x] Inspect the existing Admin login and credential recovery flow.
- [x] Remove the obsolete hardcoded owner-email dependency without weakening role checks.
- [x] Add verified one-time owner setup with a persisted completion lock.
- [x] Add authenticated email and password changes in Admin Settings.
- [ ] Configure the new owner email and complete setup — waiting for confirmation of a valid address.
- [ ] Verify setup is closed after use and existing marketplace records remain untouched — blocked by pending owner setup above.
- [x] Confirm the reported entry file and `navItems` prop are absent; the current build passes.
- [x] Verify current `src/lib/utils.ts` has no React or `navItems` reference; the reported error is stale for this source.
- [x] Confirm the reported `src/pages/NotFound.tsx` is absent; the active not-found route uses no `useState`, and the preview build passes.
- [x] Add the four-banner homepage carousel from the uploaded brief, preserving current app features and navigation.
- [x] Verify carousel controls, CTA destinations, and responsive presentation.
- [x] Confirm the reported `src/main.tsx` TypeScript error is not from this project’s active entry structure.
- [x] Confirm the reported `src/App.tsx` TypeScript error is not from this project; that file is absent.
- [x] Confirm `src/pages/Index.tsx` is absent and the current TypeScript check passes; the reported error is stale for this project.
- [x] Rebuild the full ProService interface from the uploaded visual reference, not just recolor existing layouts; preserve data and functionality and generate no new images.
- [x] Redesign shared navigation, discovery, booking, dashboards, professional onboarding, authentication, and owner portal for desktop and mobile.
- [x] Review the requested informational pages without inventing support details or refund-policy claims.
- [ ] Verify remaining owner-only redesigned interactions — requires the owner account sign-in; public and customer flows have been verified.
- [x] Confirm the latest `src/main.tsx` and `src/pages/NotFound.tsx` diagnostics reference absent files; the active route is `src/routes/index.tsx` and the current TypeScript check passes.
- [x] Verify the newly reported src/pages/Index.tsx theme prop error is not present in the active TanStack route source.
- [x] Correct only the homepage hero photo crop responsively; preserve the current text, layout, colors, navigation, and all other sections.
- [x] Improve mobile usability across the shared shell, discovery, booking, dashboard, and Admin layouts; preserve existing workflows and verify public screens at 320px, 390px, tablet, and desktop widths.
- [ ] Verify the owner-only Admin navigation and tables on mobile in an authorized session — owner access remains deferred, and no test account or role change was used.
- [x] Add assigned-professional booking navigation with consent-based foreground GPS, private OSM booking pins, on-demand free OSRM driving routes, and Google Maps directions; show distance only and keep address-only bookings usable without fabricated routes.
- [ ] Verify the new navigation in an existing signed-in accepted booking — requires a real professional session and booking; no accounts or bookings were created.

- [x] Restore Become a Pro submissions through a secure owner-bound database action; restrict normal profile edits to editable fields and preserve owner-only verification decisions. Verified database access now denies anonymous writes, normal users cannot edit approval fields, and owner decisions follow the existing Admin action limit.
- [x] Keep real Auth-backed +91 mobile OTP behind a disabled-by-default switch, preserve exact ten-digit validation and photo adjustments, and avoid sending SMS in the current setup; four focused registration safeguards pass and the preview build is clean.
- [x] Verify registration database grants and privacy rules; identity documents remain private and the existing owner-row RLS policies are unchanged.
- [ ] Exercise the complete registration flow with an existing signed-in account and its real identity documents — not exercised because no eligible session or documents were provided; no account or fake OTP was created.
- [x] Confirm the reported `src/pages/Index.tsx` diagnostic is from an absent legacy path; the active registration page is `src/routes/become-pro.tsx`.
- [x] Allow professional registration to proceed without SMS OTP while keeping valid +91 phone numbers explicitly unverified. The timestamp is private and set only from matching Auth confirmation; live checks confirm unchanged policies, no anonymous submit/read access, and authenticated submission; four focused tests and the preview build pass.
