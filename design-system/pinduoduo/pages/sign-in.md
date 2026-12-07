# Sign in — `/sign-in`

Override for `design-system/pinduoduo/MASTER.md`.

## Layout

- Full-height canvas, one centred card, max 420px wide, 24px viewport padding.
- The card is paper with a 10px radius and a 3px pink top edge. No drop shadow.
- The header and dock are not rendered on this route.

## Content

1. 40px package mark in an accent-wash tile.
2. `h1` "Pindoчет", 28px/700, `tracking-tighter`.
3. One-sentence lead: parcels, goods and payments in one ledger.
4. Email field + hint.
5. Primary "Отправить ссылку" button.
6. Sent confirmation block (green edge) when the link is sent.
7. Dev-only test-mode block behind a dashed divider.

## Rules

- Email input is 48px, 16px text, paper/white surface, 10px radius.
- The submit button is 48px, full width, accent surface, 700 label.
- Validation and send failures show inline text under the form, never a toast.
- The dev block is clearly labelled "Для разработки" and never appears in
  production.
- Copy is Russian; the product name keeps its mixed-script spelling.

## Do not

- Do not add a password field; access is by magic link.
- Do not add social login or marketing panels.
- Do not show the app shell behind the card.
