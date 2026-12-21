# Batch wizard — `/add/:parcelId?`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

- Three steps: order details → goods → review.
- Step 1 collects who the batch is for and the order totals: customer first,
  then parcel target, CNY/BYN totals, then expected item count.
- Step 2 puts the text input and "Add batch" action first, with the added-goods
  overview and the calculation strip below.
- Added-goods rows are always editable: name, quantity and unit on the first
  line, price on the second line with a visible CNY suffix and the BYN amount
  alongside. BYN price is recalculated from the batch rate when the price
  changes.
- `h1` changes per step: "Новая партия", "Товары партии", "Проверка партии".
- No explanatory note under the title; the heading and stepper carry the context.
- `WizardSteps` sits between the header and the form.
- The form is one vertical stack of `.field` groups.

## Wizard steps

- Steps are buttons with a numbered mono dot and a label.
- Labels: "Данные заказа", "Товары", "Проверка".
- Active: ink label, accent dot, white numeral.
- Done: ink-soft label, accent outline dot.
- Locked: 55% opacity, dashed dot, disabled.
- Touch devices get 44×44px targets; keep them at least 44px when the step is
  the only navigation to an earlier stage.
- Connector hairline between steps, 10px long, vertically centred.

## Inputs

- All fields use the shared `.field` stack; label 13px/600 in slate-600.
- Text-entry controls are 16px, 12px radius, 10px vertical padding.
- Money and weight inputs use mono and tabular numbers; weights carry a unit
  suffix or a label.
- Native selects and `CustomerCombo` share `.picker`; reserve 38px inline end
  padding for the caret.
- Inline errors sit under the control (`field-error`), never in a global banner.
- Customer is selected on step 1; step 2 uses that selection when adding goods.
- Row edits validate on blur; the review action revalidates and normalizes all
  rows before advancing.
- The review step shows the customer and an accent info box when that customer
  is auto-paid (`isSelf`), explaining that their purchases are not a debt.

## Import block

- Step 2 adds goods by pasted lines only (no file upload, no per-field UI mode).
  Input sits above the added-goods list.
- Preview rows show parsed name, price and a 12px success/error note in the
  second column.
- The "Add batch" action validates the text and appends parsed rows to the list.

## Review step

- Review rows reuse the ledger `.parcel-entry` geometry and the batch totals row.
- Grand total uses the warning colour only when it differs from expected.
- The final action is full width and pinned above the dock.
- Back and next are separate; next is primary, back is secondary/text.

## States

- Loading: form skeleton, "Загружаем партию…".
- Save failure: inline error with the affected field, or a retry toast.
- Leaving a dirty step asks before discarding.

## Do not

- Do not introduce a progress bar; the step dots are the progress.
- Do not put each step in a card with its own shadow.
- Do not shrink the step targets below 44px on touch.
