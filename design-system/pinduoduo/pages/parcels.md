# Parcel index — `/parcels`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

- `.page-parcels` is a `ledger` inline-size container; the rows reflow against
  their own column, not the viewport.
- Order: refresh bar → header → sticky search strip → ledger → empty state.
- The search strip is sticky under the header and spans the page gutters with
  `-mx-4 px-4`. It never scrolls away from the list.
- The ledger is a bare `.section` with border, radius, padding and background
  removed. Rows own the hairlines.

## Header

- Root topbar: brand mark + "Pindoчет" link to `/parcels` on the left, 44px
  avatar button ("Я") opening the account sheet on the right. No subtitle and no
  direct "Выйти" action in the bar.
- `h1` "Посылки" (`text-2xl`, 700, `tracking-tighter`) sits below the topbar.
- Note: "Сначала свежие — черновики в конце" (`text-sm`, muted).

## Search and filters

- Search input is 48px, paper background, 10px radius, 16px text.
- Filter chips are 44px tall, pill-adjacent (`radius-sheet`), horizontally
  scrollable, no scrollbar. Active chip: accent border, accent wash, strong
  accent text.
- Both controls live inside one `<search>` landmark.

## Row

- Grid: 46px date column, flexible body, action column. 11px gap, 13px block
  padding. Hairline above; none on the first row.
- Date: mono, 24px, 700, tightest tracking; month as a 12px uppercase label.
  Draft rows use muted for the numeral.
- Title: 15px, 700, one line with ellipsis. In the narrow container it wraps to
  two lines instead of clipping.
- Hint: 12px muted, one line with ellipsis.
- Actions: 44px primary open button and 44px overflow menu. Both tinted with
  accent soft.
- The row is the view-transition source for `parcel-title`, `parcel-date` and
  `parcel-next`.

## States

- Loading: list skeleton, "Загружаем посылки…".
- Error: message + "Повторить".
- No results: "Ничего не найдено" + "Сбросить фильтры".
- No parcels: "Посылок пока нет" + "Добавить посылку".

## Do not

- Do not wrap rows in individual cards.
- Do not add a floating action button; the dock already owns "Создать".
- Do not show a parcel status chip next to the next step; the hint carries it.
