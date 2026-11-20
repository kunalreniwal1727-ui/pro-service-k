# ProService Full-Site Visual Redesign

## Outcome
Give the complete ProService experience one premium white, forest-green, and sage visual identity across public, customer, professional, and owner pages, while preserving real data and existing flows.

## Work
1. **Design foundation:** Replace purple/dark visual tokens and hardcoded surfaces with the supplied semantic green palette, light backgrounds, neutral borders, restrained shadows, consistent typography, accessible states, and reduced-motion behavior.
2. **Shared navigation:** Redesign desktop and mobile navigation, footer, page containers, and shared loading/empty/error states. Retain role-aware links and existing destinations; connect the requested About, Contact, Help Center, Trust & Safety, and Refunds items to public informational pages.
3. **Marketplace:** Restyle the homepage around “Your Home, In Good Hands.” with lifestyle photography, search, trust indicators, categories, real professionals, process/benefit sections, and genuine reviews where available. Keep the existing four-slide carousel isolated, preserve its approved wording, and restyle the services search, filters, professional cards, profile/reviews, and booking modal.
4. **Customer and professional flows:** Restyle login/signup/OTP/reset screens, professional onboarding and verification states, and every dashboard tab, including bookings, incoming jobs, realtime tracking/chat/OTP, wallet/payment, packages, notifications, reports, reviews, and profile settings. Keep all current handlers and access rules intact.
5. **Owner portal:** Apply the light green design to its shell and dashboard, users, bookings, disputes, verification/document review, notifications, settings, and data-cleanup confirmation. Preserve the protected role checks and one-time owner setup; do not alter permissions or records.
6. **Informational pages:** Use factual details already in the app. Do not invent refund rules, support contacts, guarantees, reviews, or offers; keep existing support actions as-is and avoid adding backend submission forms.

## Guardrails
- Frontend presentation only: no schema, auth, role, RLS, storage, booking, payment, moderation, or API behavior changes.
- Continue using real marketplace records and verified reviews; never add demo rows or fabricated promotional claims.
- Use the existing TanStack route structure, UI primitives, semantic tokens, and asset-pointer flow; create separate route files for new informational pages.
- Keep the promotional carousel in its focused component and preserve Embla controls and existing CTA destinations.

## Verification
- Run the project TypeScript check and confirm the current preview build is clean.
- Exercise public browsing, search/filter interactions, navigation, auth modal mode changes, booking entry points, and admin screens without changing backend data.
- Review desktop, tablet, and mobile layouts for contrast, legibility, touch targets, fixed navigation clearance, and horizontal overflow.
- Confirm real-data empty/loading states remain truthful and no protected action becomes accessible to guests.

## Current context and assumption
- The reported `src/pages/Index.tsx` path is absent; this project uses `src/routes/index.tsx`, and the current TypeScript check passes.
- The upload contains the written brief only, not its referenced image. Proceed with the supplied palette unless the image is uploaded before approval; refine image-dependent styling if it arrives.
- Several listed informational destinations currently have no routes, so this plan adds frontend-only pages without creating new policies or data flows.