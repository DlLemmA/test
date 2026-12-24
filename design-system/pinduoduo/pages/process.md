# Process parcel — `/parcel/:id/process`

Override for `design-system/pinduoduo/MASTER.md`.

## Shape

The page lives inside the normal app shell: the dock stays visible, the navbar
highlights `Посылки`, and the page scrolls inside `#main-content`. It is not a
dialog and never covers the shell.

The unit of work is a **track**, not a piece of a particular good. The worker
scans the label in front of them; the app looks the code up among all goods of
the parcel. A track shared by several goods is one ticket: the entered weight is
split across all of those goods.

Order:

1. Compact nav bar (`ScreenNavBar`): back "К посылке", centred title "Посылка"
   and progress (`screen.progressText`) in the trailing slot.
2. Page head: parcel title and remaining work ("Осталось N треков").
3. Hairline progress track with an accent fill.
4. Ephemeral inline notice, then the retryable flow error.
5. Scanning state: inline camera section first (the preferred method), then the
   manual track field as fallback.
6. Ticket state: scanned track code, every good that carries this track, an
   optional split note, the weight field and the save action.
7. Unknown state: the scanned code and a "Сканировать ещё" action.

When no tracks remain, the work area becomes a finished state with "Все треки
обработаны" and a "К посылке" action. There is no separate finish/confirm step
and no "next track" walk: after saving a track the screen returns to scanning.

## Camera

- The camera is an inline `4:3` night-surface section at the top of the work
  area, visible only while the flow is scanning. It never opens a dialog and
  never hides the header or dock.
- The rear camera feed is not mirrored and uses `object-fit: cover`. A centred 64px
  corner-frame reticle marks the aiming area; it is a guide, not a crop.
- Hint copy sits in a night pill over the feed: "Наведите камеру на штрихкод",
  then after 12 seconds "Не вижу штрихкод — поднесите ближе или введите трек".
  When the camera is off the hint reads "Камера выключена"; a camera error keeps
  the action-specific message from `describeCameraError`.
- The bottom bar keeps the camera controls on the right: a 44px toggle pill
  "Остановить камеру" / "Включить камеру" and, when supported, the torch button.
  It does not show the last scanned code.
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
- It is the fallback for the scanner ("Трек-номер"), not a product picker.
- Options list unprocessed **tracks**, one row per distinct normalized code.
  A track shared by several goods appears once, with all item names joined in
  the title and their customers in the detail. Never show "трек 1/2" or any
  ordinal within a good — the code is the identity.
- Search is case-insensitive on the track, its normalized form, item names and
  customers. Hyphens, quotes and spaces do not separate the same track.
- The field submits on Enter or via the 44px arrow button. A typed track that
  matches nothing shows the unknown step; a partial track can be picked from the
  filtered list.
- The input is the default focus target whenever the page returns to scanning
  while the camera is off; an active viewfinder keeps focus off the input.

## Ticket

- Top row: "Найден трек" caption and a 44px "Другой трек" text action that
  cancels the ticket and returns to scanning without saving.
- Track code in 20px mono, then the list of distinct goods carrying this track:
  item name, customer and quantity when above one.
- A scanned good is in hand: there is no "Потерян" toggle in the ticket. Lost
  marking lives only in the pre-scan list below.
- When more than one good shares the track, show a tinted note: "Вес разделится
  на N товаров — доли можно поправить." Editing the total field splits it in
  integer grams across the matching units in parcel order (the remainder goes to
  the first unit) and updates each good's weight field. Editing a good's field
  updates the total to the sum of shares. Saving persists those explicit shares;
  rescanning prefills each field from its saved share.
- There are no sibling tabs, no "Трек N из M" pill, no "Следующий трек" button
  and no "choose item" step. The worker never has to guess which item the track
  belongs to before entering the weight.
- Scanning an already weighed track reopens the same ticket prefilled with the
  sum of its saved shares and "Перезаписать вес". Reweighing replaces the split.
- Weight input: 64px tall, mono 28px/700, centred, 2px line-strong border,
  14px radius. Digits only; invalid values use the negative border and wash.
- Save persists immediately and returns to scanning; there is no batch commit.
  The camera restarts for the next label.
- "Пропустить (0 г)" saves 0 g immediately and also returns to scanning.

## Lost tracks

- In the scanning state a low-emphasis disclosure "Трека нет в посылке?" opens
  the pre-scan lost list. It lists unique tracks that have not been scanned or
  weighed, including already lost tracks so a loss can be undone.
- Each row shows the track code in mono, the goods/customers it belongs to and
  a 44px "Потерян" checkbox. Loss is a track fact: marking a shared track lost
  marks every unit with that code lost; unchecking restores them.
- Marking a track lost persists immediately; the track counts as processed and
  the screen stays on the scanner (or moves to the finished state when nothing
  remains). The detail screen shows "потерян" on that track's weight line.
- A scanned or weighed track is physical proof it arrived: it is absent from the
  lost list and marking it lost is forbidden in both the screen and the reducer.
- Legacy whole-item `status: "lost"` still renders and counts as every track of
  that item lost; restoring a track lifts the legacy flag.

## Progress

- Top-bar text: processed tracks / total distinct tracks and total saved grams,
  tabular. A track shared by several goods counts once.
- Page caption: "Взвешено N из M" and "Осталось N треков" / "Готово".
- Progress bar is a 3px ruling line, accent fill, no percentage label.
- Progress advances after every saved weight, skip or lost toggle.

## Actions

- Primary save: full width, 48px, accent surface.
- Secondary skip: 44px, accent-soft surface.
- Text actions return to the parcel ("К посылке") or cancel the ticket ("Другой
  трек").
- Every field, checkbox and action keeps a 44px touch target.

## Copy

- "К посылке", "Найден трек", "Другой трек", "Трек-номер", "Вес этого трека, г",
  "Сохранить вес", "Перезаписать вес", "Пропустить (0 г)", "Потерян",
  "Трека нет в посылке?", "Вес разделится на N товаров."
- Say what was found, what is still missing and what will be split; never just
  "Ошибка".

## Do not

- Do not open a modal or hide the header/dock.
- Do not add a finish/confirm screen or a manual list mode.
- Do not add "Трек N из M", per-item track tabs, a "Следующий трек" button, or
  a step that asks which item owns a shared track.
- Do not put a "Потерян" checkbox on a scanned/weighed ticket or allow marking a
  scanned track lost. Loss belongs to a track, never to a whole item.
- Do not make a sequential walk through every track of an item; scanning a
  specific track is the only path.
- Do not require a second save for the same track; the weight write is immediate.
- Do not block the whole page for a save failure: keep the inline retry visible
  and let the worker continue.
