# Batch wizard — `/add/:parcelId?`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

- Three steps: order amounts → goods → review.
- `h1` changes per step: "Новая партия", "Товары партии", "Проверка партии".
- Note under the title states the step's job, not the step number.
- `WizardSteps` sits between the header and the form.
- The form is one vertical stack of `.field` groups inside `.section` blocks.

## Wizard steps

- Steps are buttons with a numbered mono dot and a label.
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

## Import block

- CSV import is optional and collapsed behind the mode switch.
- Preview rows show parsed name, price and a 12px success/error note in the
  second column.
- File input row wraps on narrow screens; buttons stay 44px tall.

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
