# CampusCart Design Direction

CampusCart uses a Warm Cream & Campus Crimson palette built for UTHM students, balancing clean readability with clear actions across mobile and desktop screens.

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

## Key UI Decisions

- **Warm cream canvas (`#FAF7F2`) with white cards:** Keeps the interface approachable and easy to scan without feeling stark.
- **Single Campus Crimson accent (`#BE123C`):** Highlights primary buttons, the hero accent, route lines, and active navigation states while meeting WCAG AA contrast (6.29:1).
- **Split hero with real campus photo (`hero-campus.jpg`):** Shows the student personal-shopper concept immediately alongside the quick shopping-request bar.
- **4 category photo cards with dark bottom scrims:** Gives students quick item-starter examples while keeping white overlay labels readable.
- **OSRM and Leaflet route preview:** Displays an actual driving route between the selected store and residential college or Parit Raja housing zone inside the fee estimate card.
- **4 clickable "How CampusCart works" step cards:** Lets visitors step manually through the order flow from request submission to handover confirmation.
- **Honest shopping-request scope:** Avoids fabricated store ratings, live stock claims, guaranteed arrival times, and mock activity feeds.
