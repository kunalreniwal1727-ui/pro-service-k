# Professional registration fixes

## What will change
- Keep the existing registration steps and styling while adding India’s +91 prefix, ten-digit validation, real SMS verification, and verified-state/resend controls.
- Add a crop-and-adjust step for profile photos before upload; use the adjusted image in the live preview and saved profile.
- Restore safe professional-profile submissions without making the table public-writable or weakening manual approval.

## Technical approach
- Preserve row-level policies and add only authenticated, owner-scoped write permissions for the profile fields users may edit. Keep admin decisions and sensitive fields protected.
- Validate the authenticated user, confirmed phone, identity-document ownership, and allowed application fields in the database; create new profiles as pending and allow only rejected applications to resubmit.
- Use the existing Auth phone-change OTP flow. No SMS connector is linked, so delivery depends on an SMS provider configured for Auth; no paid provider will be added without approval.
- Verify database permissions and privacy rules, run the focused project checks, and avoid creating fake accounts. A signed-in, SMS-delivered end-to-end attempt may remain unavailable without an existing session and configured provider.