# Customers — `/people`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

- Order: refresh bar → root topbar (brand + avatar) → header → search → ledger
  → empty state.
- Header: "Заказчики" plus the note "Товары, посылки и остатки по каждому
  человеку". Optional `page-head__row` holds the create action.
- Search is a single 48px field; no filter chips.
- The list is a bare `<ul>` (`.customer-index`) with `.customer-line` rows, not
  a section card.

## Customer row

- Grid: 28px mark, flexible body, actions.
- Mark: mono initial, 28px, 8px radius, line-strong border, muted text.
- Name: 15px/700, one line with ellipsis. The self row appends a muted "вы".
- Meta: 12px muted — item count, parcel count, brought weight.
- Balance: 13px/700 tabular; debt pink, paid green.
- Actions: 44px icon buttons with accent-soft surface.
- Row owns `customer-title`, `customer-mark` and `customer-facts` transition
  names through `.customer-line.is-vt-source`.

## Interactions

- Tapping the row opens the statement; the action buttons never trigger the row.
- Create opens the customer drawer with a name field and a self flag.
- Delete lives inside the detail screen, not the list row.

## States

- Loading: list skeleton.
- Error: message + "Повторить".
- Empty: "Заказчиков пока нет" + create action.

## Do not

- Do not show per-customer cards; the ledger is one continuous list.
- Do not colour the whole row for debt; only the balance value changes.
- Do not add avatars or photos; the initial mark is the identity.
