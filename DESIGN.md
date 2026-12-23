# CampusCart Design Direction

Reading this as: Campus personal-shopper request web app for university students, in a crisp Modern Utility style based on the user's reference (`media_1798019580739_14207236.jpg`), dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Color Palette (WCAG AA Verified)

| Token | Hex | Role | Verified Contrast |
| --- | --- | --- | --- |
| `--bg-canvas` | `#F8FAFC` | Page canvas | Body `#0E1E38` is 15.91:1; muted `#475569` is 7.24:1 |
| `--bg-surface` | `#FFFFFF` | Cards, forms, top bar | Body `#0E1E38` is 16.65:1; muted `#475569` is 7.58:1 |
| `--ink-primary` | `#0E1E38` | Headings, body text, solid hero banner | Text `#E2E8F0` on `#0E1E38` is 13.50:1; `#CBD5E1` is 11.21:1 |
| `--ink-muted` | `#475569` | Secondary labels, helper text | 7.58:1 on `#FFFFFF`, 7.24:1 on `#F8FAFC` |
| `--brand-cobalt` | `#1E56FD` | Secondary actions, links, active nav, focus ring | White `#FFFFFF` text on `#1E56FD` is 5.52:1 |
| `--accent-coral` | `#C93B1B` | Primary CTA (`Create Request`) and hover `#B83214` | White `#FFFFFF` text is 5.09:1 (`#B83214` is 5.99:1) |
| `--border-subtle` | `#CBD5E1` | Card dividers and layout borders | Soft visual grouping |
| `--border-control` | `#94A3B8` | Input, select, and textarea boundaries | Clear non-text edge separation |
| `--status-warn-bg` / `--status-warn-ink` | `#FFEDD5` / `#9A3412` | Pending and Shopping status badges | 6.38:1 |
| `--status-ok-bg` / `--status-ok-ink` | `#DCFCE7` / `#166534` | Completed and Paid status badges | 6.49:1 |
| `--status-err-bg` / `--status-err-ink` | `#FEE2E2` / `#991B1B` | Cancelled and Error state boxes | 6.80:1 |

## Visual Decisions (R-31 One-Line Reasons)

- **Solid Deep Navy hero (`#0E1E38`) instead of blue-purple gradient:** Preserves the reference's strong header contrast (>11:1 everywhere on the hero) while avoiding generic blue-to-violet gradient styling (R-01, R-25).
- **Accessible Coral (`#C93B1B`) instead of `#FF5A36` for white-text buttons:** Raw `#FF5A36` with white text fails normal text contrast (3.10:1); `#C93B1B` keeps the warm coral accent from the reference while passing WCAG AA at 5.09:1 (R-25).
- **Plus Jakarta Sans with `tabular-nums` for RM values:** Matches the geometric friendliness of the reference and aligns currency decimals cleanly in fee breakdowns (R-06).
- **Restrained radius scale (`8px` controls, `14px` cards, `18px` hero):** Separates inputs, cards, and the hero by shape instead of making every element a pill (R-11).
- **Flat cards with subtle borders and selective shadow on the Fee Estimate card:** Marks the live fee breakdown as the primary decision card without floating every element on the page (R-12).
- **Custom geometric SVG mark and storefront thumbnails:** Replaces stock icons/emojis with explicit-dimension local SVGs tailored to campus stores (R-04, R-22, R-40).
- **Three responsive layout states (`<640px`, `640px-960px`, `>960px`):** Gives phones a thumb-friendly bottom navigation bar, tablets balanced spacing, and desktops the two-column store + fee layout (R-03).
- **MOTION 1 (hover, focus, and button active states only):** Keeps the student request flow fast and calm while respecting `prefers-reduced-motion` (R-19, R-39).
- **Zero unverified claims:** No fake star ratings, no fake stock counts, no fake "Open now" badges, no invented statistics, and clear "Sample distance" labels until a live routing provider is connected (R-17, R-18, R-36, R-38).
