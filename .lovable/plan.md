# Mobile-friendly layout pass

## Goal
Make ProService comfortable to browse and use on narrow phones while preserving its existing features, brand direction, and desktop layouts.

## Work
- Prevent the fixed mobile navigation from covering the final page content or footer, including device safe areas.
- Review the shared header, search and filter controls, booking cards and maps, dashboard navigation, forms, dialogs, and Admin tables at phone widths; adjust only where controls or content feel cramped, clipped, or hard to use.
- Keep the changes in presentation code. Do not add imagery, sample data, accounts, or new workflows.

## Technical details
Use the existing shared shell, design tokens, and responsive Tailwind/CSS patterns. Keep fixed navigation and its content clearance aligned at the mobile breakpoint; avoid changes to booking, authentication, or database behavior.

## Validation
Visually inspect public pages and signed-out dashboard at 320px, 390px, tablet, and desktop widths. Confirm no horizontal overflow and that the mobile navigation does not obscure page content. Do not create accounts or run tests.
