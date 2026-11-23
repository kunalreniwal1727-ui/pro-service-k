# ProService live location, Quick Service, and private chat

## What will change

- Add a real nearby-services flow with GPS permission, manual address/pin fallback, map/list views, category and availability filters, and only professionals whose current location and coverage are actually eligible.
- Add separate professional controls for Online/Offline, Quick Service, and location sharing. Existing professionals will start Offline until they explicitly opt in; existing availability, bookings, rewards, favorites, support, and history remain intact.
- Add Quick Service requests through the existing booking and rewards validation. A request remains pending until the professional accepts or rejects it; no unavailable or busy professional is shown as dispatch-ready.
- Upgrade the existing booking chat into private customer-professional conversations, including pre-booking inquiries, booking context, inbox/unread state, realtime updates, reports/blocks, and private image attachments where storage policies support them.
- Add owner-only Location & Quick Service controls, aggregate activity counts, eligibility rules, and an audit trail. Admin views will not expose precise live coordinates by default.
- Remove personal phone numbers and call buttons from public-facing cards, profiles, and client responses. Keep stored account numbers unchanged; communication moves to chat.
- Keep exact locations consent-based and booking-scoped, overwrite rather than retain location history, stop collection when sharing ends, and never invent distances, availability, or arrival times.

## Mapping and timing

- The map provider is awaiting your choice. Until then, location capture and list discovery can be designed independently; map tiles, address lookup, and route calculations remain held.
- A ten-minute arrival label will only appear when fresh location, availability, service radius, and a reliable routed estimate all pass validation. Otherwise show “Nearby & Available” or “Arrival time needs confirmation.”
- Quick-request expiry and custom message send limits are also held for your answers; reporting and blocking do not depend on the rate-limit choice.

## Technical approach

- Extend the existing TanStack/Supabase app and booking schema with opt-in presence, private current-location and saved-address records, Quick Service settings, and conversation/participant/read/report records. Preserve existing bookings and messages with additive backfill; no demo rows or fake users.
- Enforce ownership and booking-party access with RLS, explicit grants, server-side validation, and narrowly scoped functions for nearby matching, booking creation, location reads, conversation creation, and owner configuration. Precise coordinates will never be part of public professional queries.
- Reuse the published messages table for realtime chat with cleaned-up, uniquely named subscriptions. Use private data-free location notifications and re-fetch authorized coordinates only for the assigned customer during an accepted active booking.
- Use only private attachment access for chat images. Keep all professional location updates foreground-only and stop browser watches on opt-out, Offline, page exit, or stale presence.
- Add focused database and UI checks, plus desktop/mobile layout verification, without seeding production with fake professionals or bookings.

## Reported TypeScript diagnostic

`src/lib/utils.ts` currently only exports the `cn` class-name helper; it has no React component or `children` prop. The reported `PropsWithChildren` error does not match that active file, so the feature work will not alter it.