# Performance and clarity audit — 2026-12-21

Scope: cold start, screen-to-screen latency, network round trips, loading/error
clarity and mobile layout of the main screens (iPhone 12 Pro, 390×844).

## Lighthouse

The public `/sign-in` screen is the only route Lighthouse can load without a
real Supabase session. Production build (`npm run build` + `npm run preview`),
mobile preset, simulated throttling:

| Category       | Score |
| -------------- | ----- |
| Performance    | 100   |
| Accessibility  | 100   |
| Best practices | 100   |
| SEO            | 100   |

Metrics: FCP 0.9 s, LCP 0.9 s, TBT 0 ms, CLS 0, Speed Index 0.9 s (was 1.6 s
before the boot splash). Remaining insights: unused JS estimate 63 KiB (vendor
chunk), render-blocking CSS ~300 ms, no bfcache hit on the audit navigation.

Authenticated screens were checked with Playwright on an iPhone 12 Pro profile
and seeded data: no console errors, no horizontal overflow (390×844), and each
screen renders loaded / empty / error / refreshing states.

## What was slow or unclear

1. **Blank cold start.** `main.ts` awaited `initAuth()` and then the
   `is_workspace_member` RPC before mounting Vue, so the document stayed an
   empty `#app` for one or two network round trips. `App.vue` already had
   "Проверяем доступ…" / "Загружаем данные…" states, but they never rendered.
2. **Serial statement loading.** Parcel detail made 3 sequential requests
   (parcel → items+payments → customers); customer detail made 4
   (customer+items → parcels/items/payments → customers → maybe all customers).
3. **Lazy route chunks waited for auth.** Vue Router resolves the route
   component after the guard, so the first screen's chunk was fetched only
   after the session check.
4. **Boot network failure logged the user out.** Any startup error called
   `signOut()`, including transient connection failures, and showed only a
   toast.
5. **Dead camera frame.** On the process screen a camera error kept the large
   black 4:3 viewfinder between the error banner and the manual track field,
   pushing manual entry below the fold. The hint under the manual field
   repeated "Камера недоступна" instead of saying what to do.
6. **Clipped track placeholder.** With two track chips on one line the "Введите
   или вставьте" placeholder was cut to "Введите или вс".

## Changes made

- **Instant first paint:** a boot splash injected by Vite (`vite/bootSplash.ts`,
  `transformIndexHtml`) paints the brand and "Загружаем приложение…" before the
  JS bundle parses. `index.html` stays a plain shell.
- **Mount first, boot after:** `main.ts` mounts the shell immediately and runs
  `bootApp()` in the background. `App.vue` shows visible progress states.
- **Guard waits for auth:** `waitForAuth()` lets the router wait for the stored
  session/PKCE exchange instead of redirecting a signed-in deep link to
  sign-in.
- **Retryable boot:** a transient workspace-check failure keeps the session and
  shows an error state with "Повторить" and a way out. Only a confirmed
  non-member is signed out.
- **Route chunk prefetch:** `prefetchAppRoutes()` warms lazy chunks on idle
  after a signed-in boot, so opening a parcel/customer/tracks/process/add is
  instant.
- **Fewer round trips:** parcel statement now loads in one parallel batch;
  customer statement in two instead of four (shared `customers` read).
- **Clearer process error state:** the camera frame collapses to a compact
  paper notice while the camera is unavailable, the manual track field moves
  into view, and its hint says "Введите номер с этикетки или выберите товар из
  списка."
- **Tracks input:** wider flex basis so the full placeholder stays visible.

## Remaining roadmap (highest leverage first)

1. **Service worker / offline shell.** The manifest exists but there is no
   service worker: every cold open revalidates the bundle. Cache hashed assets
   and the shell for instant repeat opens (`vite-plugin-pwa`), then add an
   offline/online banner.
2. **Optimistic list paint.** Persist the last parcel/customer list snapshot
   and show it immediately with a `RefreshBar` while the fresh query runs.
3. **Embedded selects or a plain view, not statement RPCs.** Keep balance and
   payment rules in `Statement.ts` (single source of truth, unit-tested).
   If payload or request count ever becomes a problem, use PostgREST resource
   embedding (`parcels` with `parcel_items` and `customers`) or a thin SQL view
   that returns rows, then assemble in the existing domain layer. Do not move
   business rules into `get_*_statement` RPCs — that duplicates the domain in
   SQL and creates drift. RPC stays appropriate for atomic writes
   (`create_parcel_with_items`, `replace_workspace`), not for read assembly.
4. **Cache workspace membership.** `is_workspace_member` runs on every cold
   start after `getSession`; cache the result for the session or fold it into
   the session claim to remove a startup RTT.
5. **New screens worth adding:**
   - **«Обзор»** as the first tab: parcels waiting for an action (ship, receive,
     tracks, finish), total debt, today's changes, quick jump into the next
     task.
   - **«Долги»** aggregated across customers and parcels with a one-tap "оплатил
     всё".
   - **«Настройки»** for account/sign-out, default units and data refresh, so
     the header stops carrying admin actions.
6. **UI clarity polish:** global offline/refresh status, "сохранено" tick on
   optimistic toggles, and per-screen next-step copy on the overview.
