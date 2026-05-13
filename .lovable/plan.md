## Trust & Safety System — Implementation Plan

This is a large, multi-system upgrade. I'll break it into 3 deliverable phases so each ships in a working state. Confirm scope before I start.

---

### Phase 1 — Reviews & Ratings (real, verified)

**Database**
- New table `review_tags` (review_id, tag) — for "On Time", "Professional", "Clean Work", "Good Behavior", "Fast Service"
- Extend `reviews`: add `photos text[]`, `tags text[]`, unique constraint on `booking_id` (one review per booking)
- Storage bucket `review-photos` (public read, owner write)
- Trigger: only allow review insert if booking.status = 'completed' AND auth.uid() = customer_id
- Trigger to recompute `professionals.rating` + `reviews_count` on insert
- Ranking: update `useProfessionalsQuery` ordering to weight rating × log(reviews_count) and exclude suspended

**UI**
- `ReviewModal.tsx` — star picker, textarea, tag chips, photo upload (max 4)
- `ReviewsList.tsx` — premium cards with verified badge, service date, customer avatar, photos
- "Leave Review" CTA on completed bookings in dashboard
- Pro detail view shows reviews

---

### Phase 2 — Service Packages & Tiered Pricing

**Database**
- New table `service_packages` (id, professional_id, tier 'basic'|'standard'|'premium', name, price, duration_minutes, includes text[], addons text[], description, is_active)
- Unique (professional_id, tier) — prevents duplicate tier creation
- Extend `bookings`: add `package_id uuid nullable`, `duration_minutes int`
- RLS: pros manage own packages, public read

**UI**
- Pro dashboard: "Manage Packages" tab with create/edit form for 3 tiers
- `PackageCards.tsx` — 3-column comparison with highlighted "recommended" middle tier, hover lift
- BookingModal: package selection step → auto-fill price + duration

---

### Phase 3 — Disputes & Reports

**Database**
- New enum `dispute_status` ('open','under_review','resolved','rejected')
- New enum `dispute_category` (no_show, poor_quality, fake_behavior, wrong_pricing, abuse, payment_issue, spam_fraud, other)
- New table `disputes` (id, booking_id, reporter_id, reported_user_id, category, description, evidence_urls text[], status, priority, admin_notes, resolution, created_at, resolved_at)
- New table `dispute_timeline` (id, dispute_id, action, actor_id, note, created_at)
- Storage bucket `dispute-evidence` (private, owner + admin read)
- RLS: reporter sees own, platform owner sees all

**UI**
- `ReportModal.tsx` — accessible from booking cards (both customer + pro side)
- `/dashboard` "My Disputes" tab — status timeline
- `/admin/disputes` — list with priority, filters, action buttons (warn / suspend / refund / resolve / reject)

---

### Phase 4 — Admin analytics (lightweight)

Add cards to `/admin` for: most booked packages, top-rated pros, most reported accounts, satisfaction average, refund count.

---

### Tech notes
- All tables get RLS; admin actions go through `is_platform_owner()`
- Photos uploaded via supabase storage from browser client
- Realtime on disputes for admin
- Glassmorphism + framer-motion already in use — extend same tokens

---

### Question before I start

This is ~3-4 hours of work across ~15 new files and 3 migrations. Do you want me to:

**A)** Build all 3 phases in sequence in one go (long response, full system)
**B)** Start with **Phase 1 (Reviews)** only, then you confirm before Phase 2 + 3
**C)** Different priority order

Reply with A / B / C.