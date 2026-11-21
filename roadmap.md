# Roadmap

- [x] Fix the six selected scan findings: private profiles, public review/package scope, and public file listings; nine live privacy tests pass and guest reviews/photos plus signed-in account access are verified. Public reviewer name/photo projection is intentional, with no private contact fields.
- [x] Check the latest reported undefined `isOpen` error: `src/pages/Index.tsx` is absent, and the active homepage uses explicitly initialized state; the preview build passes.

- [x] Inspect the existing Admin login and credential recovery flow.
- [x] Remove the obsolete hardcoded owner-email dependency without weakening role checks.
- [x] Add verified one-time owner setup with a persisted completion lock.
- [x] Add authenticated email and password changes in Admin Settings.
- [ ] Configure the new owner email and complete setup — waiting for confirmation of a valid address.
- [ ] Verify setup is closed after use and existing marketplace records remain untouched.
- [x] Confirm the reported entry file and `navItems` prop are absent; the current build passes.
- [x] Verify current `src/lib/utils.ts` has no React or `navItems` reference; the reported error is stale for this source.
- [x] Confirm the reported `src/pages/NotFound.tsx` is absent; the active not-found route uses no `useState`, and the preview build passes.
- [x] Add the four-banner homepage carousel from the uploaded brief, preserving current app features and navigation.
- [x] Verify carousel controls, CTA destinations, and responsive presentation.
- [x] Confirm the reported `src/main.tsx` TypeScript error is not from this project’s active entry structure.
- [x] Confirm the reported `src/App.tsx` TypeScript error is not from this project; that file is absent.
- [x] Confirm `src/pages/Index.tsx` is absent and the current TypeScript check passes; the reported error is stale for this project.
- [ ] Rebuild the full ProService interface from the uploaded visual reference, not just recolor existing layouts; preserve data and functionality and generate no new images.
- [ ] Redesign shared navigation, discovery, booking, dashboards, professional onboarding, authentication, and owner portal for desktop and mobile.
- [ ] Review the requested informational pages without inventing support details or refund-policy claims.
- [ ] Verify the redesigned screens, responsive layouts, and existing interactions without changing backend behavior.
- [x] Confirm the latest `src/main.tsx` and `src/pages/NotFound.tsx` diagnostics reference absent files; the active route is `src/routes/index.tsx` and the current TypeScript check passes.
- [x] Verify the newly reported src/pages/Index.tsx theme prop error is not present in the active TanStack route source.
- [x] Correct only the homepage hero photo crop responsively; preserve the current text, layout, colors, navigation, and all other sections.
