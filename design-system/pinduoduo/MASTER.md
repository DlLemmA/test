# Design System — Pindoчет

> **How to use this file:** before building or restyling a page, read
> `design-system/pinduoduo/pages/<page>.md`. If an override exists, its rules
> win over this Master file. Otherwise follow the rules below.
>
> Tokens live in `src/app/tokens.css`; shared primitives live in
> `src/app/primitives.css`. This document describes those files — it is not a
> second source of truth. When a value changes, change the token and update the
> table here in the same commit.

## 1. Product and direction

Pindoчет is a parcel ledger for a small reseller: parcels, goods, tracks,
weights, payments and customer balances. The audience uses it one-handed on an
iPhone while standing next to a parcel, often with a scanner in the other hand.

The visual direction is **warm paper ledger**:

- Neutral paper surfaces (`canvas` / `paper`) carry the page.
- Pink is a signal for action, selection and debt — never a page background.
- IBM Plex Sans carries the interface; IBM Plex Mono carries numbers, dates,
  track codes and money.
- Structure comes from hairlines and whitespace, not cards, gradients or
  dashboard tiles.
- The interface is dense but never cramped: 44px touch targets, 16px text-entry
  controls, one clear primary action per screen.

Copy is Russian. Keep it short, concrete and in the product's voice
("Партия", "Посылка", "Заказчик", "Трек").

## 2. Platform and layout

| Rule                    | Value                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------ |
| Target                  | iPhone, Safari, portrait                                                             |
| App frame               | `max-width: 42rem`, centred, `height: 100dvh`                                        |
| Horizontal page padding | `16px` (`px-4`)                                                                      |
| Bottom scroll padding   | `7rem` so the dock never covers content                                              |
| Body scroll             | never; `main` is the single scroller                                                 |
| Safe areas              | respect `env(safe-area-inset-*)` in top bars, dock, sheets and toasts                |
| Root header             | `RootTopbar`: brand link + avatar opening `AccountSheet`; no direct sign-out         |
| Nested header           | `ScreenNavBar`: sticky 44px bar with back action, centred title and trailing actions |
| Dock                    | fixed glass bar, `z-nav`, three 44px tabs                                            |

Every route renders inside `.app-shell > main.app-main > #panel-container`.
Pages use `.page` (`flex flex-col gap-3`) and never set their own outer width
or height.

Root tabs (`/parcels`, `/people`) show the brand topbar above the scroller.
Every nested screen renders `ScreenNavBar` at the top of its page instead of a
global app header. Sign out lives only in the avatar account sheet and confirms
in a destructive drawer ("Выйти из аккаунта?", actions "Остаться" / "Выйти").

## 3. Colour

All colours are CSS variables and Tailwind theme colours. Use the Tailwind
utility (`bg-paper`, `text-muted`, `border-line`) or `var(--color-*)`; never a
raw hex.

| Role          | Token                   | Hex       | Use                                    |
| ------------- | ----------------------- | --------- | -------------------------------------- |
| Canvas        | `--color-canvas`        | `#f7f4ed` | App background, sticky search strip    |
| Paper         | `--color-paper`         | `#fdfbf6` | Rows, sheets, fields, dock fallback    |
| Ink           | `--color-ink`           | `#20242c` | Primary text, default button           |
| Ink soft      | `--color-ink-soft`      | `#4a5261` | Secondary labels, inactive dock        |
| Muted         | `--color-muted`         | `#626a78` | Hints, metadata, dates                 |
| Line          | `--color-line`          | `#e7e2d6` | Internal hairlines                     |
| Line strong   | `--color-line-strong`   | `#d8d1c1` | Group and table boundaries             |
| Accent        | `--color-accent`        | `#d81b60` | Primary action, selection, active step |
| Accent strong | `--color-accent-strong` | `#9d1450` | Accent text on tinted surfaces         |
| Accent soft   | `--color-accent-soft`   | `#ffe4ef` | Selected chip, active dock pill        |
| Accent wash   | `--color-accent-wash`   | `#fff4f8` | Hover/selected row tint                |
| Accent line   | `--color-accent-line`   | `#f3ccdc` | Accent borders and dividers            |
| Positive      | `--color-positive`      | `#0f7b5a` | Paid, delivered, success               |
| Warning       | `--color-warning`       | `#92400e` | Outstanding total, missing data        |
| Negative      | `--color-negative`      | `#b42318` | Errors, destructive actions            |
| Negative wash | `--color-negative-wash` | `#fff0f0` | Error banner background                |
| Negative soft | `--color-negative-soft` | `#fee2e2` | Destructive button surface             |
| Night         | `--color-night`         | `#17151c` | Reserved for overlays                  |

Rules:

- Pink marks **interaction and debt**, not decoration. A screen with no action
  should read almost entirely neutral.
- Paid and delivered states are green; never use green as a general accent.
- Errors appear next to the field or action that caused them, or in a toast.
  Never as a page-level red banner for a recoverable field error.
- Do not introduce a second red or a second green. `--color-danger` aliases
  `--color-negative`.

## 4. Typography

Fonts are self-hosted IBM Plex Sans (400/500/600/700) and IBM Plex Mono
(400/600/700), including Cyrillic subsets. No Google Fonts, no fallback web
fonts.

| Token       | Size | Line-height | Use                                           |
| ----------- | ---- | ----------- | --------------------------------------------- |
| `text-2xs`  | 10px | 1.3         | Reserved for tiny marks; avoid for content    |
| `text-xs`   | 12px | 1.35        | Dates, notes, badges, dock labels             |
| `text-sm`   | 13px | 1.4         | Metadata, dense row labels, secondary actions |
| `text-base` | 15px | 1.45        | Body copy, field values                       |
| `text-lg`   | 17px | 1.35        | Sheet titles                                  |
| `text-xl`   | 20px | 1.25        | Section heroes                                |
| `text-2xl`  | 24px | 1.15        | Page `h1`                                     |
| `text-3xl`  | 28px | 1.1         | Sign-in `h1`                                  |
| `text-4xl`  | 30px | 1           | Detail date numeral                           |

Weights: 400 body, 500 secondary, 600 labels/controls, 700 headings and money.
Tracking: `tracking-tight` (`-0.015em`) for headings, `tracking-tighter`
(`-0.03em`) for brand and large numerals, `tracking-wide` (`0.06em`) for
uppercase micro-labels.

Rules:

- 12px is the floor for text that carries meaning. 10px and 11px are not used
  for content.
- Money, weights, dates and track codes use `font-mono` and
  `tabular-nums`.
- Do not set a text-entry control below 16px; iOS zooms the page. The primitive
  layer enforces this and a coarse-pointer rule is the backstop.
- Headings use `text-wrap: balance` on detail screens; body copy stays normal.

## 5. Spacing

A 2px rhythm, exposed as literal CSS variables and matching Tailwind's numeric
spacing utilities (`p-0.5` = 2px … `p-8` = 32px). Prefer utilities; use the
variable when a scoped rule cannot.

| Token         | Value | Typical use                |
| ------------- | ----- | -------------------------- |
| `--space-0-5` | 2px   | Optical nudges, separators |
| `--space-1`   | 4px   | Icon gap, tight row gap    |
| `--space-1-5` | 6px   | Inline label gap           |
| `--space-2`   | 8px   | Control gap, compact stack |
| `--space-2-5` | 10px  | Row padding, chip gap      |
| `--space-3`   | 12px  | Standard gap and padding   |
| `--space-3-5` | 14px  | Section inner padding      |
| `--space-4`   | 16px  | Page inline padding        |
| `--space-5`   | 20px  | Large group gap            |
| `--space-6`   | 24px  | Sheet body padding         |
| `--space-7`   | 28px  | Hero spacing               |
| `--space-8`   | 32px  | Empty-state padding        |

Values such as 1, 3, 5, 7, 9, 11 and 13px in existing feature CSS are optical
nudges. Do not copy them into new code; use the scale.

## 6. Radii, elevation and motion

Radii are one family. Tailwind's `rounded-*` names are remapped to these
values, so `rounded-lg` is 12px, not Tailwind's default.

| Token             | Value | Use                                |
| ----------------- | ----- | ---------------------------------- |
| `radius-2xs`      | 2px   | Checkbox                           |
| `radius-xs`       | 4px   | Tiny mark                          |
| `radius-sm`       | 8px   | Menu item, compact control         |
| `radius-md`       | 10px  | Search, field group, header action |
| `radius-lg`       | 12px  | Buttons, inputs, cards             |
| `radius-xl`       | 14px  | Large weight input                 |
| `radius-2xl`      | 24px  | Sheet top corners (legacy)         |
| `radius-sheet`    | 22px  | Filter chip                        |
| `radius-drawer`   | 20px  | Bottom sheet                       |
| `radius-pill`     | 999px | Debt pill, status pill             |
| `radius-nav`      | 26px  | Dock shell                         |
| `radius-nav-item` | 18px  | Dock tab / active pill             |

Elevation is warm and restrained:

| Token           | Use                              |
| --------------- | -------------------------------- |
| `shadow-card`   | Barely-there lift on a paper row |
| `shadow-menu`   | Dropdown menu                    |
| `shadow-dock`   | Floating dock                    |
| `shadow-sheet`  | Bottom sheet                     |
| `shadow-toast`  | Toast                            |
| `shadow-accent` | Primary button hover             |

Motion uses `--motion-fast` (120ms), `--motion-base` (150ms),
`--motion-enter` (180ms) and `--motion-slow` (260ms) with `ease-out`. Shared
element transitions use `ease-page` at `--motion-slow`. Every animation must
have a `prefers-reduced-motion` fallback; route transitions and the nav pill are
the only large movements.

## 7. Component primitives

Use these classes before writing new CSS. They are defined in
`src/app/primitives.css` and compose with utilities.

| Class                               | Purpose                                                |
| ----------------------------------- | ------------------------------------------------------ |
| `.page`                             | Vertical page stack, 12px gap                          |
| `.page-head` + `__note`             | Editorial page title block                             |
| `.section` + `.section-title`       | White paper section with hairline                      |
| `.btn-primary`                      | Pink primary action                                    |
| `.btn-secondary`                    | Tinted secondary action                                |
| `.btn-danger` / `.btn-danger-solid` | Destructive action                                     |
| `.btn-icon`                         | 44px square icon button                                |
| `.text-btn`                         | 44px inline text action                                |
| `.field`                            | Label + control + hint stack                           |
| `.field-check`                      | 44px checkbox row                                      |
| `.field-error` / `.inline-error`    | Local validation feedback                              |
| `.ledger`                           | Hairline-separated list container                      |
| `.item`                             | Hairline row                                           |
| `.check-list` / `.check-row`        | Settlement summary rows                                |
| `.pay-summary`                      | Checkbox + label + amount row (customer/parcel detail) |
| `.settle-entry__checks`             | Stacked settlement rows in a `ReceiptCard` footer      |
| `.search-field`                     | 48px search control                                    |
| `.empty`                            | Empty-row copy                                         |
| `.visually-hidden`                  | Screen-reader-only label                               |
| `.toast*`                           | Toast presentation                                     |

Buttons default to the ink surface from the base layer; always add a variant
class. Never style a bare `button` in a feature file if a primitive matches.

## 8. Tailwind usage

- Use utilities for layout, spacing, typography, colour, borders, radius and
  simple states.
- Use `@apply` in the primitive layer when a class must stay global (test hooks,
  view-transition names, container queries, `:deep`).
- Keep scoped CSS for `:deep()`, pseudo-elements, keyframes, `:has()`,
  container queries, safe-area math and multi-part state selectors.
- Do not use arbitrary values when a token exists. Arbitrary values are for
  optical one-offs only.
- Do not add a one-off `--color-*` or `--radius-*`; extend the token file.
- Page templates should read as composition: primitives + utilities, with the
  scoped block under ~60 lines.

## 9. UX rules

1. **One primary action per screen.** It is pink, full width on mobile, and
   stays reachable above the dock.
2. **Touch targets are at least 44×44px.** A 16px checkbox is acceptable only
   when its label row is the target (`.field-check`, `.pay-summary`).
3. **Every async action has four states:** idle, busy (label changes, control
   disabled), success (toast or inline confirmation) and failure (inline error
   with retry, or a toast with retry).
4. **Destructive actions confirm in a drawer.** Say what will be deleted and
   what happens to it.
5. **Search and filters stay under the header** and never scroll away from the
   list they filter.
6. **The back path is always visible.** Nested screens open with `ScreenNavBar`
   (44px back action and centred title); root tabs own the brand topbar. Sheets
   have a close button.
7. **Empty states explain the next step** and offer the action that performs it.
8. **Numbers align.** Money is right-aligned and tabular; weights and counts are
   tabular and use the same unit label.
9. **Debt is pink, paid is green, warning is amber.** Never rely on colour
   alone: pair it with a word or an icon.
10. **Do not move focus or scroll on optimistic updates.** A checkbox toggles in
    place; a comment saves without jumping.

## 10. Page map

| Page               | Route                 | Override                   |
| ------------------ | --------------------- | -------------------------- |
| Parcel index       | `/parcels`            | `pages/parcels.md`         |
| Parcel detail      | `/parcel/:id`         | `pages/parcel-detail.md`   |
| Batch form         | `/add/:id?`           | `pages/add.md`             |
| Tracks             | `/parcel/:id/tracks`  | `pages/tracks.md`          |
| Process parcel     | `/parcel/:id/process` | `pages/process.md`         |
| Customers          | `/people`             | `pages/people.md`          |
| Customer statement | `/customer/:id`       | `pages/customer-detail.md` |
| Sign in            | `/sign-in`            | `pages/sign-in.md`         |

Cross-screen checks before calling a UI change done:

- The same fact has the same word and the same unit on every screen.
- Amounts agree between parcel and customer views.
- Hairlines, paddings and date typography match the ledger pages.
- The dock and header are unchanged unless the change is explicitly global.
- 390×844 has no horizontal overflow and no clipped tap target.
