# OpenStreetMap booking tracking

## User-facing changes
- Add an OpenStreetMap map to accepted, active booking cards.
- Customers can see a professional's shared live location; professionals can see a customer's saved GPS pin only when the booking has an authorized location snapshot.
- Keep the existing typed and saved address flow. Do not invent routes or arrival-time estimates.
- Check the reported `src/pages/Index.tsx` TypeScript diagnostic; that legacy file is absent, so leave unrelated active pages unchanged.

## Safety and verification
- Reuse the existing booking-scoped location policies; add no public coordinate access or database permissions.
- Show map attribution and keep precise coordinates out of public discovery.
- Load the map library only in the browser. Preserve the current manual address entry while address-search provider selection remains open.
- Verify the preview and responsive map dimensions without creating users or bookings. If no real active booking is available, report that limitation rather than using sample data.

## Technical details
- Use Leaflet with the standard OpenStreetMap tile endpoint and visible contributor attribution.
- Dynamically import Leaflet after mount to avoid SSR importing browser-only code; add its stylesheet through the existing top-level CSS import block.
- Fetch only the coordinate row permitted for the signed-in booking participant; poll/revalidate with existing realtime behavior. No schema change is planned.
- Record OpenStreetMap as the selected map provider in `AGENTS.md`.