# Receive flow — `/parcel/:id/receive`

Override for `design-system/pinduoduo/MASTER.md`.

## Shape

The flow is a full-height modal dialog (`.rf-dialog`) with a fixed top bar, a
scanner area and a bottom sheet. It is the only screen that owns the whole
viewport; the app header and dock are not visible behind it.

Order:

1. Top bar: close, progress (`#rfProgress`), parcel title, secondary action.
2. Camera area: video, reticle, hint, last code, invisible live region.
3. Sheet: prescan weight input, ticket/summary, primary and secondary actions.

Progress is a hairline track with a pink fill; no numeric percentage.

## Scanner

- Camera area fills the free space on the scanning step and shrinks to a 45dvh
  sheet when a ticket opens.
- Reticle is a corner frame, not a full overlay.
- Flash state: success/unknown feedback uses the existing keyframes and respects
  reduced motion.
- Hints are 12px and always describe the next physical action.
- Announcements go through `.visually-hidden` + `aria-live`.

## Sheet

- Paper background, 22px top radius, top hairline, `shadow-sheet`.
- Body scrolls independently; the footer stays pinned and includes
  safe-area-inset-bottom.
- Prescan weight input is parked off-screen (1px) when not scanning; it stays
  mounted so a tap can focus it before the scanning screen renders.
- Weight input: 28px mono, 700, centred, 64px tall, 2px line-strong border,
  14px radius. Invalid state uses the negative border and wash.
- Manual weight inputs are 88px wide, 44px tall, 16px text, right-aligned.
- Ticket chips are 44px targets with done/current/locked states.

## Actions

- Primary: 48px+, full width, accent surface.
- Secondary: paper with accent-soft surface, 48px.
- Icon buttons: 44px square with a 2px focus ring.
- Closing mid-flow asks for confirmation if anything was captured.

## Copy

- "Вес трека, г", "Вес этого трека, г", "Всё принято", "Потерян".
- Say what was scanned and what is still missing; never just "Ошибка".

## Do not

- Do not use a page route for individual steps; the flow is one dialog.
- Do not let the keyboard cover the footer; the sheet scrolls, the footer stays.
- Do not animate the camera area with layout-affecting properties.
