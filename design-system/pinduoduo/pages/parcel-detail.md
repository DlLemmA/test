# Parcel detail — `/parcel/:id`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

Order:

1. Compact nav bar (`ScreenNavBar`): back "Посылки", centred title "Посылка",
   trailing icon actions (copy tracks, edit).
2. Detail hero: date block, title, next step, facts, weight/status.
3. Inline error strip when an action fails.
4. Action row; it opens the tracks page (`/parcel/:id/tracks`) for `draft` and
   `shipped`, the ship form for a ready `draft`, the process page for `received`,
   or the export action for a finished parcel. The row sits immediately under
   the hero so the next step is reachable without scrolling.
5. Comment block, then the attachments strip ("Документы" — compact
   `Фото заказа` and `Накладная` tiles, uploadable and editable from the
   tile), then customer goods cards with their settlement checks.
6. Timeline comes last, after the goods list; it is reference material, not the
   work queue.

The screen is a waybill on a desk: no dashboard tiles and no per-section cards.
`.page-parcel-detail .section` removes the primitive border/background; sections
are separated by hairlines and whitespace. The goods list is the one exception:
each customer's goods and settlement form a bounded `UserReceipt` card so
related things stay together and unrelated customers stay apart. It shares the
`ReceiptCard` shell with `ParcelReceipt` on the customer statement.

## Hero

- Two columns: `max-content` date block + flexible body.
- Date numeral: mono, 30px, 700, `tracking-tightest`; month: 12px uppercase.
- `h1`: 21px, 700, `text-wrap: balance`, `tracking-tighter`. Falls back to
  `Посылка №<id>` when the parcel has no name. The hero owns `parcel-title`,
  `parcel-date` and `parcel-next` transition names.
- Next step: 14px, 650, ink.
- Facts: 12px muted, one wrapping line.
- Top and bottom hairline; 14px block padding.

## Documents

- The strip is a compact row of 78×52 tiles under a muted uppercase
  "Документы" heading. Empty tiles show a plus on `canvas` and open the file
  picker; filled tiles show the photo thumbnail and open a sheet to replace or
  delete it.
- Two slots: `Фото заказа` (`imagePath`) and `Накладная` (`waybillImagePath`).
  Both use the private `parcel-images` bucket through signed URLs; replacing or
  deleting a photo removes the previous object.
- Tile labels are 12px and stay below the thumbnail, matching the prototype C
  drawing.

## Settlement rows

- Settlement lives in the bottom footer of each receipt, visibly detached from
  the goods rows: dashed top border, 12px uppercase caption "Оплата заказчика".
  The footer and card share the same `canvas` surface as the page.
- Checks stack full-width, one per row inside `.settle-entry__checks`:
  `.pay-summary` (16px checkbox, label stack, right-aligned mono amount).
- Label 13px/600; note 12px muted; amount 13px mono 650.
- A checked row turns green, including its note and amount.
- The checkbox is 16px but the entire row is the target.
- Disabled/locked rows keep muted text and a not-allowed cursor.
- The delivery row is disabled when delivery has no price; show "цена не задана".

## Items

- Search follows the tracks page: one `.search-field` input matching name,
  customer or track, a `CustomerFilterChip` below it that opens the customer
  drawer, and the optional "Без веса" chip. Escape clears the query and all
  filters. The result count is a quiet status line under the filters.
- Customer groups are `UserReceipt` cards separated by `var(--space-5)` (20px):
  1px `line-strong` border, `radius-lg`, the same `canvas` background as the
  page (no white sheet), `shadow-card`. The customer header is not sticky.
- Card header: 30px mark, name and a small count/weight line, debt pill, and a
  fold chevron button. Auto-paid cards tint the mark with accent wash and add a
  small "автооплата" pill next to the customer name so the status is not colour
  alone. Folding hides the goods rows only; the settlement footer stays visible.
- Goods rows sit inside the card with 12px inline padding. The 16px payment
  checkbox is at the left edge of every row; the name, lost tag, facts and
  tracks form the middle; the mono price and small edit/overflow actions sit on
  the right. The customer is already named in the card header, so rows do not
  repeat the owner.
- The meta line only appears when it carries something: a quantity other than
  `1 шт`, a finished-parcel weight (`вес N г`) or "без доставки". A default
  single piece has no second line.
- Item actions are quiet 24px icon buttons on fine pointers (44px touch targets
  on coarse pointers): edit pencil, then an overflow menu for move and delete
  when the parcel is still a draft. Actions are visually separate from the
  payment checkbox and the money.
- The payment amount is the item total with its delivery share, the same figure
  as on the customer statement. A paid row turns its name and amount green;
  there is no repeated "Оплачено" label.
- Tracks for `received` are an inline mono line under the meta line: index, code
  and per-track weight, with no bordered chips and no extra row per track.
  Copying a code stays available on the tap target.
- Missing tracks: warning text, never a blocking dialog.
- Lost item: a danger pill tag with the word "Потерян" and a muted,
  strikethrough name, not colour alone. The tag is display-only on this screen;
  marking a goods item lost or restoring it stays in the receiving flow.

## Actions

- `draft` that is not ready: primary "Заполнить треки" with the remaining-track
  hint (`Осталось: N треков`); "Отправить" is hidden, "Партия товаров" stays
  secondary.
- `draft` that is ready: primary "Отправить", secondary "Треки" and "Партия
  товаров".
- `shipped`: primary "Получить посылку", secondary "Треки".
- `received`: primary "Завершить", secondary "Сканировать ещё" and the hints.
- A finished parcel keeps the export text action.
- The primary action sits above the dock with safe-area padding and a paper
  background. It never overlaps the last row; the scroll container reserves
  `7rem` plus the dock.

## Goods rows

- For `draft` and `shipped` the row shows name, price and the lost/payment
  facts only. Tracks are managed on the tracks page, not inline. Quantity is
  shown only when it is not the default `1 шт`. Draft rows offer move and
  delete in the overflow menu.
- For `received` the row adds one inline track line with per-track weights
  because that is how goods are identified during weighing. It never turns into
  a stack of bordered track chips.
- For `done` the row folds weight into the meta line and keeps only the compact
  name/money line.
- "Треки заполнены" is never shown on the parcel dashboard; the confirmation
  lives on the tracks page.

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
- Do not put a lost toggle or lost menu item on the parcel detail screen.
