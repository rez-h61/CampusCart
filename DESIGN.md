# CampusCart Design Direction

Reading this as: Warm campus personal-shopper request web app for university students, in a friendly editorial utility style based on the user's reference (`media_1798081402329_9caede81.jpg`), dial ENERGY 2 / RHYTHM 2 / MOTION 2.

## Color Palette (WCAG AA Verified)

| Token | Hex | Role | Verified Contrast |
| --- | --- | --- | --- |
| `--bg-canvas` | `#FAF7F2` | Warm cream page canvas | Ink `#18181B` is 16.58:1; muted `#52525B` is 7.23:1 |
| `--bg-surface` | `#FFFFFF` | Hero card, store cards, forms, header | Ink `#18181B` is 17.72:1; muted `#52525B` is 7.73:1 |
| `--bg-muted` | `#F3EFE8` | Subtle surfaces, table headers, disclaimers | High readability on warm neutral |
| `--ink-primary` | `#18181B` | Headings, body text, strong emphasis | 16.58:1 on `#FAF7F2`, 17.72:1 on `#FFFFFF` |
| `--ink-muted` | `#52525B` | Secondary labels and helper text | 7.23:1 on `#FAF7F2`, 7.73:1 on `#FFFFFF` |
| `--brand-crimson` | `#BE123C` | Primary CTA, headline accent, active borders, map route | White text 6.29:1; on `#FFFFFF` 6.29:1; on `#FAF7F2` 5.88:1 |
| `--brand-crimson-dark` | `#9F1239` | Button hover and crimson badge text | White text 8.02:1; on `#FFE4E6` 6.68:1 |
| `--brand-crimson-tint` | `#FFE4E6` | Active nav, selected store tint | `#9F1239` text is 6.68:1 |
| `--border-subtle` | `#E5DFD5` | Warm hairline card borders | Soft structural separation |
| `--border-control` | `#78716C` | Form inputs, selects, buttons | Strong non-text control edge |
| `--status-ok-bg` / `--status-ok-ink` | `#DCFCE7` / `#166534` | Completed, Paid, Shopper Active | 6.49:1 |
| `--status-warn-bg` / `--status-warn-ink` | `#FFEDD5` / `#9A3412` | Pending, Shopping, CustomerMarkedPaid | 6.38:1 |
| `--status-err-bg` / `--status-err-ink` | `#FEE2E2` / `#991B1B` | Cancelled and Error state boxes | 6.80:1 |
| `--status-info-bg` / `--status-info-ink` | `#EFF6FF` / `#1E3A8A` | Info pills and setup notice | 9.52:1 |

## Visual Decisions (R-31 One-Line Reasons)

- **Warm cream canvas (`#FAF7F2`) with crisp white cards:** Matches the friendly student campus reference without looking sterile or corporate (R-01, R-29).
- **Campus Crimson (`#BE123C`) as the single deliberate accent:** Gives CTAs, the headline accent, the OSRM route line, and active states clear focus while passing WCAG AA at 6.29:1 (R-25).
- **Split hero card with real student photo (`hero-campus.jpg`):** Immediately communicates the student-to-student delivery concept above the fold without a generic blue-purple gradient (R-01, R-22, R-40).
- **4 photo category cards with dark bottom scrims:** Turns starter hints into an inviting visual section and ensures white text over photos keeps high contrast (R-25, R-04).
- **OSRM road-distance preview inside the fee estimate card:** Replaces static placeholder art with a real Leaflet + OpenStreetMap driving route between campus stores and residential colleges.
- **Interactive animated 4-step walkthrough with Play/Pause:** Satisfies the accessible multimedia rubric while respecting `prefers-reduced-motion` (R-19, R-39).
- **Honest omission of fabricated elements:** Excludes fake active shopper counts, fake delivery time guarantees, fake store star ratings, and fake recent-delivery feeds from the reference (R-17, R-18, R-36, R-38).
