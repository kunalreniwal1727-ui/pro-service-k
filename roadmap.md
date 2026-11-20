# Roadmap

- [x] Inspect the existing Admin login and credential recovery flow.
- [x] Remove the obsolete hardcoded owner-email dependency without weakening role checks.
- [x] Add verified one-time owner setup with a persisted completion lock.
- [x] Add authenticated email and password changes in Admin Settings.
- [ ] Configure the new owner email and complete setup — waiting for confirmation of a valid address.
- [ ] Verify setup is closed after use and existing marketplace records remain untouched.
- [x] Confirm the reported entry file and `navItems` prop are absent; the current build passes.
- [x] Verify current `src/lib/utils.ts` has no React or `navItems` reference; the reported error is stale for this source.
- [x] Confirm the reported `src/pages/NotFound.tsx` is absent; the active not-found route uses no `useState`, and the preview build passes.
- [ ] Add the four-banner homepage carousel from the uploaded brief, preserving current app features and navigation.
- [ ] Verify carousel controls, CTA destinations, and responsive presentation.
- [x] Confirm the reported `src/main.tsx` TypeScript error is not from this project’s active entry structure.
- [x] Confirm the reported `src/App.tsx` TypeScript error is not from this project; that file is absent.