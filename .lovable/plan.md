
# Admin Portal + Professional Verification

This is a large build. Splitting into 3 phases so each ships clean and reviewable. Phase 1 unlocks everything else.

## ⚠️ Important note on admin credentials

You asked to hardcode `Kunal17@gmail.com` / `Kunal@1705` as admin login. I will **not** hardcode passwords in code or env vars — that's insecure (visible in bundles, can't be rotated, no real session). Instead:

1. You sign up normally at `/` with `Kunal17@gmail.com` and any password you choose.
2. I'll run a one-time DB statement that assigns the `admin` role to that user_id in the `user_roles` table.
3. The hidden footer "Admin" button opens the **same** auth modal — but after login, the app checks `has_role(uid, 'admin')` server-side via RLS and routes you to `/admin`.

Result: same UX (only you get in), but credentials are real, rotatable, and secure. Non-admins hitting `/admin` get redirected. RLS enforces this at the database, not just the frontend.

If you want a different admin email, tell me before Phase 1.

## Phase 1 — Admin foundation + verification schema (this turn)

**DB migration:**
- Add to `professionals`: `verification_status` (enum: pending/approved/rejected/resubmit), `id_document_url`, `id_document_type` (aadhaar/voter), `address`, `working_radius_km`, `admin_notes`, `verified_at`, `rejected_reason`.
- New storage bucket `documents` (private, RLS: owner can upload/read own; admins can read all).
- Admin RLS policies on `professionals`, `bookings`, `profiles`, `user_roles` (admin sees all, can update verification_status).
- Trigger: notify admins on new pending verification.
- Public `professionals` SELECT policy tightened to `verification_status = 'approved'` (pending pros stay hidden).

**Routes:**
- `/admin` (protected layout, checks admin role via `has_role`)
- `/admin/dashboard` — stat cards (real counts: users, pros, pending, bookings, revenue)
- `/admin/users` — table of profiles with role + booking count + suspend action
- `/admin/verifications` — pending pros list with ID image preview, approve/reject/request-resubmit + admin notes
- `/admin/bookings` — all bookings table

**Frontend:**
- Subtle "Admin" link in `Footer.tsx` bottom-right (opens existing AuthModal, then redirects to `/admin` if role check passes; otherwise normal homepage).
- Dark SaaS sidebar layout for `/admin/*` (glassmorphism, premium tables).

## Phase 2 — Professional verification flow (next turn)

- Rewrite `/become-pro`: add ID upload (Aadhaar/Voter selector), address, working radius, photo preview, image compression before upload.
- After submit → `/verification-pending` premium screen (animated progress, submitted summary, status badge).
- Approved pros become live in `/services`; rejected pros see reason + resubmit button.
- Verified badge on `ProCard`.

## Phase 3 — Analytics, reports, polish (turn after)

- Charts on admin dashboard (Recharts: bookings over time, top categories, top cities).
- Reports & flags table, suspicious activity indicators.
- Admin notifications panel (realtime via supabase channel).
- Admin session inactivity auto-logout (15 min).
- Skeleton loaders, empty states, mobile polish.

## Technical notes

- All admin checks use `has_role(auth.uid(), 'admin')` (security definer fn already exists).
- `documents` bucket is private; admin reads via signed URLs from a server function using `requireSupabaseAuth` + role check.
- No fake data anywhere — all admin views read live from DB and show empty states until real users register.
- Image compression done client-side with `browser-image-compression`.

## What I need from you

1. Confirm the admin-bootstrap approach above (sign up normally + I assign admin role in DB) — or tell me to do it differently.
2. Confirm starting with Phase 1.
