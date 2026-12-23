# Batch form — `/add/:parcelId?`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

- Compact nav bar (`ScreenNavBar`): "Отмена" back action (no chevron, returns to
  `/parcels`) and centred title "Новая партия".
- One long form, no wizard steps: Посылка → Суммы заказа → Товары → В партии →
  Расчёт → Проверка.
- The app bottom dock is hidden on this screen; the save action lives in a
  fixed bottom footer with a live summary (goods count, order total, remaining).
- Page title is a single `h1` «Новая партия». Section titles are small uppercase
  mono labels above full-width paper panels separated by canvas gaps.
- The first panel is «Посылка» (parcel target), not a repeat of the page title.
- The save button is the only primary action; adding a batch is secondary.

## Sections

- **Посылка** — `AppSelect` for appending to a draft parcel or creating a new one.
- **Суммы заказа** — CNY and BYN side by side in two columns, then expected
  item count. Money inputs use mono/tabular numbers.
- **Товары** — paste lines, live numbered preview, required customer field,
  then «Добавить партию».
- **В партии** — added rows, each editable: name + delete, quantity, unit and
  price CNY, then customer inside the item and the BYN amount.
- **Расчёт** — rate, total, added, remaining, progress track and BYN progress.
- **Проверка** — per-customer item counts, auto-pay note, paid totals, expected
  vs actual count, goods sum, commission/overpay/difference and notices.

## Customer and multi-customer batches

- The customer field is required and never preselected; it applies to the batch
  being added and resets together with the pasted lines after «Добавить партию».
- Each added item stores its own customer and can be changed inside the item.
  One batch can therefore cover several customers; review counts per customer.
- Preview lines show the customer from the required field as read-only text —
  no duplicate customer controls inside line previews.

## Selects

- Use `AppSelect` (Reka UI Select) for parcel, unit and per-item customer.
  No native `<select>` on this screen.
- Trigger matches the field shell; menu is portalled with paper surface,
  hairline border, accent check for selected and 44px option rows.

## Inputs and validation

- Text-entry controls are 16px, 12px radius, at least 44px tall; errors sit
  under the affected control.
- Item fields validate on blur and before save; save revalidates sums, counts,
  all rows and customers and focuses the first invalid control.
- Save failure shows an inline error with «Повторить» in the fixed footer.

## States

- Loading: form skeleton, «Загружаем партию…».
- Load error: retry action.
- After adding a batch the pasted lines and the customer field are cleared;
  added rows remain with their customers.
- Saving: button disabled, label «Сохраняем…».

## Do not

- Do not bring back wizard steps or the bottom app dock on this screen.
- Do not preset a customer.
- Do not put duplicate customer selectors inside preview lines.
- Do not shrink touch targets below 44px.
