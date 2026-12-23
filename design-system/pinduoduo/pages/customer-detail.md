# Customer statement — `/customer/:id`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

1. Compact nav bar (`ScreenNavBar`): back "Заказчики", centred title
   "Заказчик".
2. Detail hero: avatar mark, name, role line, item/parcel/weight facts.
3. Inline error strip when an action fails.
4. Balance summary (`Оплачено` / debt or paid).
5. One `ParcelReceipt` card per parcel, separated by `var(--space-5)` (20px).
6. Each receipt has its goods fold/rows and a dashed settlement footer.

The statement cards use the shared `ReceiptCard` shell: the same warm `canvas`
surface as the page (no white sheet), a 1px `line-strong` border, `radius-lg`
and `shadow-card`. They mirror `UserReceipt` on the parcel detail screen.

## Hero

- Same geometry as parcel detail: `max-content` mark + flexible body.
- Avatar mark is 30px (`variant="avatar"`), mono initial.
- `h1` 21px/700, `tracking-tighter`, balanced. Self profile is labelled, not
  hidden, with an "Автооплата" pill beside the name.
- Facts: 12px muted; brought weight uses the same unit word as the list.
- Owns `customer-title`, `customer-mark`, `customer-facts` transition names.

## Balance

- `.check-list` with two rows: paid, then remaining.
- Remaining label depends on sign: "Долг", "Остаток" or "Всё оплачено".
- Remaining amount is warning/amber by default, green when paid.
- Self note explains that "Я" counts all spending.

## Parcel receipt

- Header reuses the shared `.parcel-entry` typography: date block, parcel title,
  next step with debt pill (`.parcel-debt`), and a 44px open-link button tinted
  with accent soft. The header is not clickable as a whole.
- Goods fold is closed by default. Its button (`[data-parcel-fold]`) shows a
  rotating chevron, the item count and the right-aligned weight + goods total.
  Opening it reveals the ledger item rows; folding never removes them from the
  DOM.
- Item rows are 44px label rows: name + weight, total, and "без доставки".
  They keep the shared checkbox treatment and toggle per-item payment.
- Settlement lives in the same dashed footer as `UserReceipt`, with caption
  "Оплата заказчика" and stacked `.pay-summary` checks: goods first, delivery
  second. Notes say "оплачено/не оплачено · без доставки" and
  "оплачено/не оплачено · включена в цены товаров"; a missing delivery price
  reads "цена не задана". Checked rows turn green.
- All checks are disabled on the self profile; the delivery check is also
  disabled when delivery has no price. Payment toggles still work through the
  same controller seam.

## States

- Loading: detail skeleton.
- Missing: "Заказчик не найден".
- Action error: inline strip with "Повторить".
- Empty statement: no parcel receipts, keep the balance block.

## Do not

- Do not show an "unpaid" total without saying what it includes.
- Do not hide the delivery explanation; it prevents double counting.
- Do not replace the fold with a separate items screen.
- Do not use a white card surface on the canvas page; receipts stay uniform.
