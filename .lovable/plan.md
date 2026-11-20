# ProService Homepage Promotional Carousel

## Deliverable
- Add a four-slide promotional carousel on the homepage between the hero and popular categories, using the four headlines, descriptions, and calls to action from the uploaded brief.
- Create four distinct premium home-services lifestyle images with a white and warm-green visual direction; make no discount or price claims.
- Support 4.5-second auto-advance, smooth motion, previous/next controls, active-slide dots, touch swipes, and pausing while hovered or focused.
- Keep the existing navigation, homepage sections, booking/auth flows, and responsive behavior intact.

## Technical approach
- Build a focused `PromoCarousel` component using the existing Embla-backed carousel primitives.
- Store generated banner images as Lovable Asset pointers and provide meaningful alt text.
- Link service discovery CTAs to `/services` and the professional CTA to `/become-pro`.
- Reuse semantic design tokens and existing button components; avoid global redesign.

## Verification
- Check all four slides, controls, auto-advance/pause behavior, CTA destinations, reduced-motion handling, and mobile/desktop layouts.
- The reported `src/main.tsx` error does not match this project: the active structure uses `src/router.tsx` and route files, and no `src/main.tsx` exists.