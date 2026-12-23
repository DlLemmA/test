# Tracks — `/parcel/:id/tracks`

Override for `design-system/pinduoduo/MASTER.md`.

## Shape

The page lives inside the normal app shell: the dock stays visible and the page
scrolls inside `#main-content`. Order:

1. Compact nav bar (`ScreenNavBar`): back "К посылке", centred title "Посылка".
2. Page head: `h1` "Треки" with parcel name and tabular goods count beside it.
3. Full-width search field, then one row with the "Не подтверждено" filter
   chip and the customer filter chip ("Заказчик: все"), directly under the
   head.
4. Empty copy when nothing matches or the queue is clear.
5. One flat list of goods rows, grouped by customer. No section headings.

The page is a work queue on paper: hairlines, no cards, no section headers, one
focused editing field per row. It never opens a wizard or a modal; only the
customer filter chip opens a bottom sheet.

## Queue

- The chip is on by default and shows the count of unconfirmed goods. While it
  is on, confirmed rows are hidden; turning it off reveals them in place.
- Search matches item name, customer and any track code.
- The customer filter chip fills the rest of the filter row and opens a drawer
  with "Все заказчики" plus only customers present in the parcel; choosing one
  closes the drawer. A selected chip reads "Заказчик: <name>" and adds a
  separate 44px `×` that resets the filter and returns focus to the chip. The
  filter never creates customers. With more than five customers the drawer
  shows a search field.
- Rows stay grouped by customer in first-appearance order even without a
  filter; goods of different customers are never interleaved.
- A row with no codes keeps its input but hides "Треки заполнены". A row with at
  least one code shows both the input and the checkbox until the flag is set.
- A confirmed row keeps the flag even when the count is short; that is the
  user's explicit "я сверил". Unchecking it returns the row to editing.
- No `filled/needed` counter: 1/1 is not a useful signal when an item may have
  several codes.

## Rows

- Title 13px/650 with owner and quantity on one wrapping meta line.
- Codes are rendered by reka-ui `TagsInput` as mono 12px tags in one wrapping
  field. The field shell is the same 12px-radius, line-strong border as
  `.picker__control` in the add step, with the visible label "Трек-номера".
  Each tag is a quiet outlined chip: 1px `line`, 8px radius, `canvas` surface
  and a compact ×. It is not a card. Delete a tag and enter it again to fix a
  typo.
- The × inside a tag is visually compact, underline-only and without a
  separator line, but keeps a 44px invisible touch target. Keyboard users
  select tags with the arrow keys and delete with Backspace/Delete.
- A save error sits under the row in `field-error` with `role="alert"`. The
  input gets `aria-invalid="true"` and `aria-describedby` pointing at it.
- The "Треки заполнены" checkbox uses `.pay-summary` / `.pay-summary__input`;
  its 44px label row is the target.

## Input and focus

- Use `TagsInputRoot` + `TagsInputInput` + `TagsInputItem` from `reka-ui`; do
  not rebuild chip keyboard behavior by hand.
- The field is 16px mono, at least 44px tall, with `enterkeyhint="done"`,
  `autocomplete="off"`, `autocorrect="off"`, `autocapitalize="none"` and
  `spellcheck="false"`. Its visible label is "Трек-номера"; the placeholder
  is "Введите или вставьте", matching the add-step selector's voice and never
  acting as the only label.
- Enter or a comma adds the trimmed, non-empty code and clears the field.
  Enter during IME composition does nothing.
- Focus stays in the same field after every successful save, including when the
  count reaches 1/1: the user may need several codes for one item.
- A duplicate inside the same item is rejected by the library and shown as a
  row error; the typed value stays. A duplicate in another item is allowed.
- A failed save rolls the optimistic tag back and returns its code to the field
  for retry; the error is announced but focus does not jump.

## Copy

- "Заполнить треки", "Треки", "Трек-номера", "Введите или вставьте",
  "Заказчик: все", "Заказчик: <name>", "Все заказчики", "Не подтверждено",
  "Треки заполнены", "Осталось: N треков" (dashboard only),
  "Этот трек-номер уже есть у этого товара".
- The count in the top bar uses the goods noun form ("1 товар", "2 товара").
- Say what is missing and what was saved; do not reduce failures to "Ошибка".

## Do not

- Do not use the tracks page to change weights, payments or parcel status.
- Do not add a mass "confirm all" action or a batch paste field.
- Do not remove the manual confirmation flag; it is the user's "я сверил" mark
  and is recorded in `docs/adr/0001-keep-manual-track-confirmation.md`.
- Do not block the whole page for a row-level save failure.
- Do not add a second, local chip or checkbox style; use `.filter-chip` and
  `.pay-summary`.
