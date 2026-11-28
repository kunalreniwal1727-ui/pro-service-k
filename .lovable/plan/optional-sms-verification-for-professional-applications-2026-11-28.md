# Optional SMS verification for professional applications

## Scope
- Keep the existing signed-in/email-auth flow and exact +91 ten-digit validation. Let applicants continue when phone verification is unavailable, clearly label the saved number unverified, and do not send SMS in the current setup.
- Preserve the real Auth OTP implementation behind a disabled-by-default switch so it can be enabled after a provider is configured. Never simulate OTP or show an unverified number as verified.
- Add a nullable `phone_verified_at` value and update the secure submission/phone guard so it keeps the existing owner, input, upload, and application-status checks. Set verification time only when Auth confirms the same number; clear it when the number changes. Keep RLS, grants, private documents, and Admin approval protections intact.

## Validation
- Update focused registration tests for exact mobile validation, unverified/verified display state, and submission without SMS confirmation.
- Check the preview build and inspect the resulting database safeguards; do not create accounts or send SMS.

## Technical details
- Apply the database function/column changes through the Lovable database migration workflow. Keep the existing authenticated RPC signature and table access policies.