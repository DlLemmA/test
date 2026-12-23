# Process parcel — `/parcel/:id/process`

Override for `design-system/pinduoduo/MASTER.md`.

## Shape

The page lives inside the normal app shell: the dock stays visible, the navbar
highlights `Посылки`, and the page scrolls inside `#main-content`. It is not a
dialog and never covers the shell.

Order:

1. Compact nav bar (`ScreenNavBar`): back "К посылке", centred title "Посылка"
   and progress (`screen.progressText`) in the trailing slot.
2. Page head: parcel title and remaining work ("Осталось N треков").
3. Hairline progress track with an accent fill.
4. Ephemeral inline notice, then the retryable flow error.
5. Inline camera section while scanning (not a dialog, never fullscreen).
6. Work area: track search, ticket, ambiguous choice or unknown track.
7. Ticket actions: lost toggle, "Пропустить (0 г)" and the primary save button.

When no tracks remain, the work area becomes a finished state with "Все треки
обработаны" and a "К посылке" action. There is no separate finish/confirm step.

## Camera

- The camera is an inline `4:3` night-surface section at the top of the work
  area, visible only while the flow is scanning. It never opens a dialog and
  never hides the header or dock.
- The video is mirrored (selfie view) and `object-fit: cover`. A centred 64px
  corner-frame reticle marks the aiming area; it is a guide, not a crop.
- Hint copy sits in a night pill over the feed: "Наведите камеру на штрихкод",
  then after 12 seconds "Не вижу штрихкод — поднесите ближе или введите трек".
  When the camera is off the hint reads "Камера выключена"; a camera error keeps
  the action-specific message from `describeCameraError`.
- The bottom bar shows the last scanned code in mono on the left and a 44px
  toggle pill on the right: "Остановить камеру" / "Включить камеру".
- When the rear camera exposes a torch, a 44px round flashlight button sits
  beside the toggle, with `aria-pressed` for its on state. It is hidden when
  the camera does not support torch.
- The hint is a polite live region. On devices with vibration support a short
  pulse accompanies found and not-found scans; colour flashes are never the
  only feedback.
- While the camera is running the manual track combobox is not auto-focused,
  so iOS Safari does not raise the keyboard over the viewfinder. When the
  camera is off or unavailable, the combobox becomes the focus target again.
- A found track opens its ticket and flashes the viewport green; an unknown track
  shows the ephemeral not-found notice and flashes red. The flash is a fixed
  radial gradient at `--motion-flash` (320ms), removed after the animation and
  shown as a static tint under `prefers-reduced-motion`.
- Scan tones are 880Hz for found and 220Hz for unknown. The `AudioContext` is
  created on the first pointer or keyboard gesture on the page and closed when
  the page unmounts.
- A camera failure is recoverable: the inline error keeps a retry action, the
  toggle can restart the camera, and the track combobox stays usable below the
  camera section.
- While a camera error is showing and the camera is off, the night `4:3` frame
  collapses to a compact paper notice with the `Камера недоступна` hint and the
  start-camera pill. Do not keep a dead black viewfinder between the error and
  the manual track field.

## Track search

- The track field is a `reka-ui` Combobox backed by `TrackCombobox.vue`.
- Options list every unprocessed unit: normalized track in mono, then item name,
  customer and unit index.
- Search is case-insensitive on the track, its normalized form, item name and
  customer. Hyphens and spaces do not separate the same track.
- The field submits on Enter or via the 44px arrow button. A typed track that
  matches nothing shows the unknown step; a partial track can be picked from the
  filtered list.
- The input is the default focus target whenever the page returns to
  scanning while the camera is off; an active viewfinder keeps focus off the
  input.

## Ticket

- Header pill: "Трек N из M"; customer name on the right.
- Item title at `text-lg`/700, then the full track in 20px mono.
- When several units share the normalized track, say that the weight will be
  split across them. The split is integer grams with the remainder on the first
  unit.
- Sibling chips are 44px targets: current uses accent, processed uses positive
  text. Selecting a chip opens that unit.
- Weight input: 64px tall, mono 28px/700, centred, 2px line-strong border,
  14px radius. Digits only; invalid values use the negative border and wash.
- Save persists immediately and moves to the next work item. There is no batch
  commit.
- "Пропустить (0 г)" saves 0 g immediately.
- The lost checkbox is a 44px row target; it marks or restores the item without
  leaving the page.

## Progress

- Top-bar text: processed / total tracks and total saved grams, tabular.
- Progress bar is a 3px ruling line, accent fill, no percentage label.
- Progress advances after every saved weight, skip or lost toggle.

## Actions

- Primary save: full width, 48px, accent surface.
- Secondary skip: 44px, accent-soft surface.
- Text actions return to the parcel or clear an unknown/duplicate track.
- Every field and chip keeps a 44px touch target.

## Copy

- "К посылке", "Трек-номер", "Вес этого трека, г", "Сохранить вес",
  "Перезаписать вес", "Пропустить (0 г)", "Потерян".
- Say what was found, what is still missing and what will be split; never just
  "Ошибка".

## Do not

- Do not open a modal or hide the header/dock.
- Do not add a finish/confirm screen or a manual list mode.
- Do not require a second save for the same track; the weight write is immediate.
- Do not block the whole page for a save failure: keep the inline retry visible
  and let the worker continue.
