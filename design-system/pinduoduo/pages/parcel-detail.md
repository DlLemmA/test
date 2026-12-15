# Parcel detail — `/parcel/:id`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

Order:

1. Back text button ("Все посылки").
2. Detail hero: date block, title, next step, facts, weight/status.
3. Inline error strip when an action fails.
4. Comment block.
5. Customer settlement groups.
6. Items per customer, tracks and payment checks.
7. Timeline and photo.
8. Pinned primary action when the parcel is awaiting processing; it opens the
   process page (`/parcel/:id/process`).

The screen is a waybill on a desk: no dashboard tiles, no per-section cards.
`.page-parcel-detail .section` removes the primitive border/background; sections
are separated by hairlines and whitespace only.

## Hero

- Two columns: `max-content` date block + flexible body.
- Date numeral: mono, 30px, 700, `tracking-tightest`; month: 12px uppercase.
- `h1`: 21px, 700, `text-wrap: balance`, `tracking-tighter`. Falls back to
  `Посылка №<id>` when the parcel has no name. The hero owns `parcel-title`,
  `parcel-date` and `parcel-next` transition names.
- Next step: 14px, 650, ink.
- Facts: 12px muted, one wrapping line.
- Top and bottom hairline; 14px block padding.

## Settlement rows

- Use `.pay-summary` (16px checkbox, label stack, right-aligned mono amount).
- Label 13px/600; note 12px muted; amount 13px mono 650.
- A checked row turns green, including its note and amount.
- The checkbox is 16px but the entire 44px label row is the target.
- Disabled/locked rows keep muted text and a not-allowed cursor.
- The delivery row is disabled when delivery has no price; show "цена не задана".

## Items

- Item rows reuse `.parcel-entry` + `.item-entry` for the shared ledger
  geometry.
- Item title 13-15px, owner name in ink-soft, self in accent-strong.
- Weight, track count and "без доставки" are 12px muted/mono.
- Tracks: mono 12px codes, index and weight 12px muted. Track rows are 44px
  targets when they open a sheet.
- Missing tracks: warning text, never a blocking dialog.
- Lost item: danger state badge with the word "Потерян", not colour alone.

## Pinned action

- The primary action sits above the dock with safe-area padding and a paper
  background. It never overlaps the last row; the scroll container reserves
  `7rem` plus the dock.

## States

- Loading: detail skeleton.
- Missing/invalid id: empty state "Посылка не найдена" and a link back.
- Action error: inline strip with "Повторить" near the action, or a toast with a
  retry action for non-blocking failures.
- Comment autosaves on blur; no save button, no page jump.

## Do not

- Do not show the parcel status twice (hero + next-step line).
- Do not convert the settlement checks into switches.
- Do not move the scroll position when a checkbox or comment saves.
