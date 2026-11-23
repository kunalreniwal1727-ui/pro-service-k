# ProService Booking Protection and Support

## User-facing changes
- Add a customer **My Service History** view using real completed bookings, with booking details, available reviews, recorded status events, and completion dates only when recorded.
- Add a printable service receipt from the booking record. Show the service value, included platform fee, reward discount, final amount, and the real payment status; never label an unpaid booking as paid.
- Upgrade the existing booking report flow into trackable support cases for customers and assigned professionals, with a unique reference, status, visible updates, replies, and notifications.
- Show **ProService Protected Booking** only for bookings that meet the configured eligibility rules and are confirmed or completed. Explain that this means access to platform records and support—not insurance, a guaranteed refund, or a warranty.
- Keep non-protected booking reports available as general support, clearly distinguishing them from protection eligibility.

## Admin changes
- Extend the existing Admin disputes area with case/booking ID search, status and issue filters, related booking details, private evidence previews, internal notes, customer-visible updates, responses, resolution details, and an append-only action history.
- Add owner-authorized settings for protection enablement, eligible service categories, issue categories, support window, and resolution labels. Use a configurable **7-day** default after completion; these labels do not automatically promise or issue refunds.

## Technical approach
- Reuse the existing bookings, disputes, dispute timeline, notifications, and private evidence bucket rather than creating parallel case or service-history records.
- Add an accurate completion timestamp and append-only booking event history; preserve existing booking records and do not invent missing historical completion times.
- Add idempotent, database-validated case submission/reply/admin operations; enforce customer, assigned-professional, and platform-owner access in database policies/functions, not by hiding controls.
- Keep case evidence private, restrict new uploads to photos with a size limit, validate ownership and case references, and use short-lived signed links for authorized viewers.
- Record case actions and protection-setting changes with actor and timestamp; notify affected booking parties through the existing notification system.

## Verification
- Add live checks for customer/professional/admin access, duplicate submission retries, protection deadlines, booking history events, receipt totals/payment labels, notifications, audit records, and private evidence access.
- Exercise customer and professional case flows in the preview and check mobile layout. Admin-only live verification remains limited to the existing authorized Admin account; no roles or ownership will be changed.

## Assumptions
- The 7-day period is a provisional default because the brief requests a reasonable, configurable value but does not specify one.
- Existing completed bookings without a stored completion timestamp will show that the date is unavailable rather than infer one from unrelated timestamps.