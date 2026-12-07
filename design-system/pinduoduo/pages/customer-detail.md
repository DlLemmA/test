# Customer statement — `/customer/:id`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

1. Back text button "Все заказчики".
2. Detail hero: avatar mark, name, role line, item/parcel/weight facts.
3. Inline error strip when an action fails.
4. Balance summary (`Оплачено` / debt or paid).
5. One `.section.customer-statement` per parcel.
6. Per-parcel payment checks and a collapsible item list.

Sections remove the primitive border and background; the statement reads as one
running page of hairlines.

## Hero

- Same geometry as parcel detail: `max-content` mark + flexible body.
- Avatar mark is 30px (`variant="avatar"`), mono initial.
- `h1` 21px/700, `tracking-tighter`, balanced. Self profile is labelled, not
  hidden.
- Facts: 12px muted; brought weight uses the same unit word as the list.
- Owns `customer-title`, `customer-mark`, `customer-facts` transition names.

## Balance

- `.check-list` with two rows: paid, then remaining.
- Remaining label depends on sign: "Долг", "Остаток" or "Всё оплачено".
- Remaining amount is warning/amber by default, green when paid.
- Self note explains that "Я" counts all spending.

## Parcel block

- Parcel header reuses `.parcel-entry.parcel-line`: date block, title, next step
  and a 44px open button.
- Debt pill (`.parcel-debt`) is 12px tabular; pink when debt, green when paid.
- Payment rows use `.pay-summary`: goods first, delivery second, 44px row.
- The delivery row explains the state in its note: included in item prices,
  not priced, or accounted in the total.
- Items fold (`details`) is closed by default. Summary shows item count, weight
  and goods total; chevron rotates when open.
- Item rows are 44px label rows: name + weight, total, and "без доставки".
- All checks are disabled on the self profile.

## States

- Loading: detail skeleton.
- Missing: "Заказчик не найден".
- Action error: inline strip with "Повторить".
- Empty statement: no parcel sections, keep the balance block.

## Do not

- Do not show an "unpaid" total without saying what it includes.
- Do not hide the delivery explanation; it prevents double counting.
- Do not replace the fold with a separate items screen.
