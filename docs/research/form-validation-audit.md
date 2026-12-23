# Form validation audit — 2026-12-22

Scope: every user-input surface in `src/` that validates values before or while
saving, plus the domain boundary schemas those writes pass through.

> **Follow-up 2026-12-23:** the Zod-only route was chosen and implemented — see
> “Implemented: Zod-only consolidation” at the end. The findings below describe
> the codebase as audited before that change.

## Short answer

- **Yes, the project already has a validation library: Zod 4.6.7.** It is used
  for domain/boundary schemas and is exercised by `CustomerService` and
  `ParcelCommands`. Zod 4 schemas also expose the Standard Schema interface
  (`schema["~standard"].validate`), which is what modern Vue form libraries
  consume.
- **No, there is no form library.** `package.json` has no VeeValidate, TanStack
  Form, FormKit, Regle or similar.
- **So yes, form validation is currently hand-rolled.** There are two parallel
  validation layers:
  1. custom draft/coercion validators in `detailFormDrafts.ts`,
     `batchImport.ts`, `useParcelTracks.ts`, and inline view functions
     (`validateItemField`, `saveWeight`, `runCommit`, etc.);
  2. Zod schemas applied again at the write boundary, with two copies of the
     same `validated()` wrapper.

The main problem is not that form validation exists in the presentation layer
— form drafts do need raw-input coercion (trim, empty string → `null`, string →
number) and field focus/UX rules. The problem is that **rules are written twice
and drift**, and that **Zod/boundary validation errors are mostly swallowed
into generic connection-error copy**.

## What exists today

### Zod boundary layer

| Schema                                          | File                                               | Rules                                                                                                                |
| ----------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `CustomerCreateSchema` / `CustomerUpdateSchema` | `src/features/customers/kernel/domain/Customer.ts` | name trimmed? (not trimmed — service trusts input), non-empty (`Имя обязательно`), max 100 (default English message) |
| `ParcelCreateSchema`                            | `src/features/parcels/kernel/domain/Parcel.ts`     | empty object                                                                                                         |
| `ParcelUpdateSchema`                            | same                                               | name ≤ 200, comment ≤ 20000, `boxWeightG` integer ≥ 0, `shippingCostBYN` ≥ 0, imagePath ≤ 500; optional/nullable     |
| `ParcelItemCreateSchema`                        | `src/features/parcels/kernel/domain/ParcelItem.ts` | parcelId > 0, name 1..200, prices ≥ 0, quantity integer ≥ 1, unit enum, customerId > 0                               |
| `ParcelItemBatchCreateSchema`                   | same                                               | `ParcelItemCreateSchema` without `parcelId`                                                                          |
| `ParcelItemUpdateSchema`                        | same                                               | same fields optional + `trackNumbers: string[]`, `weightsG: number[]`, status enum, `tracksCompletedAt`              |

`validated<T>(schema, input)` is duplicated verbatim in
`CustomerService.ts` and `ParcelCommands.ts`; it throws only the **first** issue
message (`result.error.issues[0]?.message ?? "Некорректные данные"`), with no
field path. Zod's default messages are English when not overridden (verified on
the installed 4.6.7: `Too big: expected string to have <=100 characters`,
`Invalid input: expected int, received number`).

Boundary gaps:

- `ParcelCommands.shipParcel()` and `receiveParcel()` do not call `validated()`;
  their numeric arguments go straight into the domain update.
- `CustomerService.ensureAutoPaidCustomerExists()` does not validate its name.
- Duplicate track numbers are checked only in `useParcelTracks.ts`; the command
  and domain accept duplicates.
- `ParcelImage.vue` has no client-side size/type validation (only `accept`).
- `SignInView.vue` relies on native email validation; there is no email schema.
- `useParcelDetail.runForm`, `CustomerForm`, and `useParcelComment` discard the
  thrown validation error and show generic connection copy, so even the Russian
  Zod messages never reach the user.

### Form/input surfaces

| Surface                                                                                      | Local validation today                                                                                                                                                | Error/focus UX                                                                                                                                                                | Drift / gaps                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CustomerForm.vue`                                                                           | `name.trim()` non-empty, message `Укажите имя заказчика`                                                                                                              | `novalidate`; `.field-error` only for that exact message, otherwise `.inline-error` banner with retry; `aria-invalid`                                                         | max 100 and unique name only in service; catch replaces all failures with `Не удалось сохранить заказчика…`; `role`/message branching is string-coupled                                                                                                                        |
| `CustomerCombo.vue`                                                                          | trim, non-empty, existing-name lookup, explicit `name.length > 100`, then `customerService.createCustomer()`                                                          | own `.customer-combo__error`, `aria-invalid`/`aria-describedby`                                                                                                               | repeats empty/max rules from `CustomerCreateSchema`; separate error markup/class from every other field                                                                                                                                                                        |
| `ParcelEditForm.vue` + `parcelEditDraft`                                                     | trim name/comment; optional weight/cost parsed as finite ≥ 0; empty → `null`                                                                                          | `novalidate`; top `.inline-error` banner with retry; clears on input                                                                                                          | decimal weight passes local check but fails boundary `int()` → shown as connection error; no name/comment max checks locally; no field-level focus/aria-invalid                                                                                                                |
| `ParcelShipForm.vue` + `parcelShipDraft`                                                     | weight/cost required, finite > 0                                                                                                                                      | `novalidate`; `setCustomValidity` + `aria-invalid` + focus; keeps Russian `validationMessage` for assistive tech/e2e                                                          | `shipParcel` has no boundary schema check; decimal weight passes both local and boundary; field error via native `validationMessage` only                                                                                                                                      |
| `ParcelItemWizard.vue` + `detailFormDrafts`                                                  | `itemMainDraft` (name, customerId, priceCNY > 0, priceBYN > 0, quantity ≥ 1), `itemTracksFailure` (only when editable + confirmed), `itemWeightsFailure` (finite ≥ 0) | `novalidate`; single top `.inline-error` banner; moves focus to first panel/input; no field `aria-invalid`                                                                    | quantity `1.5` passes `Number >= 1` but boundary rejects `.int()`; price local `> 0` vs schema `min(0)`; track/weight gating is presentation-only logic                                                                                                                        |
| `ParcelAddView.vue`                                                                          | step 1 `batchTotalsDraft`; step 2 CSV preview via `previewImport`; item rows via inline `validateItemField` (name, integer qty ≥ 1, finite price > 0)                 | `novalidate`; step 1 uses `setCustomValidity` + `aria-invalid` + focus; item rows use DOM queries + `setCustomValidity` + blur checks; CSV errors per line; save error banner | three implementations of item rules (`validateItemField`, `batchUiItemDraft`, CSV parser). `batchUiItemDraft` is never imported by app code (tests only); CSV requires price > 0 while `ParcelItemCreateSchema` allows 0; count mismatch is a warning that does not block save |
| `ParcelProcessView.vue`                                                                      | `saveWeight`: non-empty, integer, ≥ 0 on digit-only input                                                                                                             | error under field + `aria-invalid`                                                                                                                                            | duplicates weight/quantity rules from `detailFormDrafts`; stricter than boundary (`weightsG` is `z.number()`, not int)                                                                                                                                                         |
| `ParcelTracksView.vue` + `TrackTagsInput.vue` + `useParcelTracks.ts`                         | trim/filter blanks; case-insensitive duplicate check; optimistic update + rollback                                                                                    | row error + attempted tag restored/focused                                                                                                                                    | duplicate rule lives only in controller, not in domain/command; no max length/format rule                                                                                                                                                                                      |
| `ParcelComment.vue` + `useParcelComment.ts`                                                  | trim, empty → `null`, dirty check                                                                                                                                     | inline error under note; generic save-failure copy                                                                                                                            | max 20000 exists only in Zod, and the boundary message is hidden behind `Не удалось сохранить заметку…`                                                                                                                                                                        |
| `ParcelMoveForm.vue`                                                                         | early return if `!itemId                                                                                                                                              |                                                                                                                                                                               | !targetId`                                                                                                                                                                                                                                                                     | no inline error; save failure goes to toast via controller | no field/form validation; relies on select default |
| `SignInView.vue`                                                                             | native `required` + `type=email`; no `novalidate`                                                                                                                     | browser-native validation bubble; status line for send errors                                                                                                                 | only form using native constraint validation; copy/UX differs from all others                                                                                                                                                                                                  |
| Filters/search (`CustomersView`, `ParcelListView`, `ParcelTracksView`, `CustomerFilterChip`) | none needed (client-side filtering)                                                                                                                                   | —                                                                                                                                                                             | —                                                                                                                                                                                                                                                                              |

Cross-cutting observations:

1. Five forms use `novalidate` and implement validation manually, while
   `required`, `min`, `step`, `type=number`, `pattern` remain in the markup as
   decorative/user-agent hints. Only `SignInView` actually relies on native
   constraint validation.
2. `draftText()` and `DetailFormDrafts` exist to absorb Vue's `v-model` quirks
   on numeric inputs. That coercion concern is real, but it is currently mixed
   with business rules and Russian copy in one 224-line file that only covers
   parcel forms.
3. The accessibility contract is inconsistent: some forms mark fields
   `aria-invalid` and focus the first invalid field; others only show a top
   banner. `setCustomValidity` is used in two forms specifically to keep
   `validationMessage` in Russian for assistive tech and e2e assertions
   (`e2e/make-an-order.spec.ts`, `e2e/send-a-parcel.spec.ts`).
4. Concrete drift bugs found while reading:
   - `ParcelEditForm` with weight `1.5`: `parcelEditDraft` accepts it,
     `ParcelUpdateSchema.boxWeightG` (`z.number().int()`) rejects it, UI shows
     “Не удалось сохранить посылку. Проверьте соединение…”.
   - `ParcelItemWizard` with quantity `1.5`: `itemMainDraft` accepts it
     (`Number("1.5") >= 1`), boundary `quantity` (`z.number().int()`) rejects
     it, UI shows the generic save error.
   - `CustomerForm` with 101-character name: local check passes; boundary
     defaults to English; catch shows generic connection copy.
   - `ParcelShipForm` with fractional weight: form only checks finite > 0 and
     `shipParcel` does not run `ParcelUpdateSchema`, so the integer rule is
     never enforced on this path.
   - `ParcelAddView` has an unused `batchUiItemDraft` while the view re-implements
     the same rules against DOM inputs; `batchImport.ts` also exports
     `parseItems`/`fromSelect` helpers that no view imports (`parseItems` is
     tested only).

## Library options (checked against npm on 2026-12-22)

| Option                                       | Current state                                                                                                                                                                       | Fit for this repo                                                                                                                                                                               |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Zod 4 only**                               | Already installed (`^4.6.7`), Standard Schema compatible                                                                                                                            | Rules stay single-source; a small shared raw-input/error-mapping helper replaces `detailFormDrafts`; still own field state/submit wiring, but no new dependency                                 |
| **TanStack Form** (`@tanstack/vue-form`)     | Stable `1.33.6` (Nov 2026); `@tanstack/form-core` includes a Standard Schema validator; works with Zod 4 directly; 2.0 is still alpha                                               | Headless, typed, active; can use existing Zod schemas directly and keep our design primitives/aria/focus. Best fit if we want a form-state lib now                                              |
| **VeeValidate**                              | Stable `4.15.1` (Jun 2025); `@vee-validate/zod@4.15.1` peer-depends on `zod ^3.24.0` and imports Zod 3 internals; `5.0.0-beta.1` (Mar 2026) is Standard Schema based but still beta | Very familiar Vue API, but stable Zod integration is not aligned with the repo's Zod 4. Would need a custom validator function or v5 beta. Worth considering if team familiarity outweighs that |
| **Regle** (`@regle/core` + `@regle/schemas`) | `1.31.0`; Vue-native headless; peer Vue ≥ 3.5 and Pinia ≥ 2.2.5 (repo has Vue 3.5.46, Pinia 4.1.0); schema adapter supports Zod `^3.24 \|\| ^4.0`                                   | Good Vue/Pinia fit and Zod 4 support; smaller ecosystem and different model-based API; worth a look if we want Vue-native rather than framework-agnostic                                        |
| **FormKit + @formkit/zod**                   | `@formkit/zod@2.10.0` peers on `zod ^3.0.0`; full form framework/UI                                                                                                                 | Too heavy/opinionated for this app's custom ledger design system; Zod 4 mismatch                                                                                                                |
| **Native constraint validation**             | Already present on markup, but bypassed by `novalidate` in 5 forms                                                                                                                  | Not sufficient for Russian copy, cross-field/wizard rules, dynamic arrays, and consistent mobile/AT behaviour                                                                                   |

## Recommendation

### 1. Make Zod the single source of truth for rules

Keep Zod at the domain/command boundary as defence in depth. Define raw form
schemas (or shared field schemas) for the presentation layer that:

- take the actual bound model (string / string|null for numeric inputs);
- trim and normalise empty to `null` where the write input expects it;
- validate the same constraints as the domain schema (including integer weight
  and integer quantity);
- carry Russian messages and field paths, so the view can map errors to fields.

Then delete parallel rule code:

- replace the hand-written rules in `detailFormDrafts.ts` with these schemas
  (keep a thin `DraftResult` adapter if views/tests still want `{ ok, value,
  fields }`);
- remove the unused `batchUiItemDraft` and make `ParcelAddView` use the same
  item schema as the CSV parser and the boundary;
- make `CustomerForm` and `CustomerCombo` share the customer schema and copy;
- apply the same approach to `saveWeight`, duplicate tracks, and comment limits;
- share one `validated()`/`parseSchema()` boundary helper instead of two copies;
- add schema validation to `shipParcel`/`receiveParcel` or their input builders,
  and move duplicate-track validation into the domain/command if it is an
  invariant.

### 2. Fix error propagation and presentation

- Do not let validation failures fall into “Проверьте соединение…” copy.
  Distinguish validation errors from transport errors (e.g. a typed
  `ValidationError` carrying issues/paths or an issue-code map); show the field
  message or first issue message, and reserve connectivity copy for transport
  failures.
- Ensure every Zod message has intentional Russian copy; never leak Zod's
  default English messages.
- Standardise one form-error contract: `aria-invalid`, `aria-describedby`,
  focus first invalid field, `.field-error` next to fields, `.inline-error`
  with retry for async failures, and keep `validationMessage` via
  `setCustomValidity` where the e2e/accessible contract expects it.
- Use `novalidate` consistently if we keep custom UI; keep `type`, `inputmode`,
  `step`, `min`, `required` for semantics/mobile keyboards, not as the primary
  validation. Treat `SignInView` the same way.

### 3. Should we add a form library?

- **Recommended if the goal is to stop owning form state/validation plumbing:
  pilot TanStack Form** (`@tanstack/vue-form` + existing Zod 4). It accepts
  Standard Schema directly, so the schemas from step 1 plug in without a
  version adapter. Start with one medium form (`ParcelItemWizard` or
  `ParcelEditForm`), keep our markup/focus/aria contract, and check route
  bundle size and iOS behaviour before rolling out.
- **If we do not want a new dependency:** stay on Zod + Vue refs with a small
  shared `parseForm`/`applyFieldErrors` helper. That is still "own glue" for
  field state, but rules and messages stop being duplicated.
- **If the team prefers VeeValidate:** plan around its Zod 3 adapter (custom
  Standard Schema validator function on v4, or wait for v5 stable); do not
  assume `@vee-validate/zod@4.15.1` officially supports Zod 4.
- Regle is a credible Vue-native alternative, especially with Pinia already in
  the stack, but has a smaller ecosystem; FormKit is a poor fit.

### Suggested migration order

1. **Phase 0 — correctness without restructuring:** add shared boundary helper
   and validation tests for the concrete drift cases (integer weight/quantity,
   max lengths, boundary errors reaching views, `shipParcel`/`receiveParcel`
   args, duplicate tracks if domain invariant). Fix swallowed error messages.
2. **Phase 1 — consolidate rules on Zod:** move `detailFormDrafts` rules and
   batch import/item rules onto Zod form schemas; remove dead helpers; unify
   `CustomerForm`/`CustomerCombo`, comment, process-weight, and tracks rules.
   Keep existing visual markup and e2e selectors.
3. **Phase 2 — pilot a form-state library:** try TanStack Form on one drawer or
   wizard; compare code size, bundle impact, validation timing, error/focus
   behaviour, and tests. Roll out only if it wins clearly.
4. **Phase 3 — migrate remaining forms and delete custom validation code**
   (`detailFormDrafts.ts`, inline validators in views/controllers, duplicate
   `validated()`).

## Open questions

- Do we want TanStack Form (or another form library), or Zod-only with a shared
  helper? — **Decided 2026-12-23: Zod-only, no new form library.**
- Should UI copy (`Укажите имя…`) and domain copy (`Имя обязательно`) be
  unified, or should domain issues expose stable keys that the UI maps to copy?
- Are integer weights and duplicate tracks domain invariants (enforce in
  commands/domain) or only form-level rules?
- Is preserving Russian `validationMessage` for assistive tech/e2e part of the
  contract? (Current tests say yes for ship and batch steps.)
- What bundle budget is acceptable given the Lighthouse 100 target and prefetched
  route chunks?

## Implemented: Zod-only consolidation (2026-12-23)

- Added `src/core/validation.ts`: `parseForm` (Zod schema → `{ ok, value }` or
  field-keyed failures), `assertValid` + `ValidationError` for write boundaries,
  `messageFromError` to keep validation copy separate from transport copy, and
  raw-input helpers (`draftText`, text/number form fields). Removed the two
  duplicate `validated()` wrappers.
- Domain schemas now export reusable field schemas and consistent Russian copy:
  customer name, parcel name/comment/weight/cost, parcel-item name/prices/
  quantity/unit/customer, and duplicate-track validation. Boundary commands
  `shipParcel`/`receiveParcel` and `ensureAutoPaidCustomerExists` are validated
  too; duplicate tracks are now a domain invariant.
- `detailFormDrafts.ts` is now built on Zod schemas instead of hand-written
  conditionals. Drift cases are fixed: fractional parcel/item weights and
  quantities are rejected client-side with the same rules as the boundary;
  name/comment lengths are enforced in forms; `batchUiItemDraft` is used by
  `ParcelAddView`; CSV import rows validate through the same item field schemas
  (`batchImport.ts`).
- Forms use Zod drafts and field-keyed errors: `CustomerForm`, `CustomerCombo`,
  `ParcelEditForm`, `ParcelShipForm`, `ParcelItemWizard` (including per-field
  `aria-invalid`), `ParcelAddView`, `ParcelProcessView` (new
  `receiving/model/weightDraft.ts`), `SignInView` (now `novalidate` + email
  schema), and `useParcelTracks` (duplicate rule from the domain schema).
- Validation errors from the boundary now surface as user-facing messages
  instead of generic connection copy (`useParcelDetail.runForm`,
  `useParcelComment`, `CustomerForm`, `CustomerCombo`, `ParcelAddView`).
- Preserved existing Russian field copy and `validationMessage`/`aria-invalid`
  contracts asserted by e2e tests.
- Unit tests cover the shared seam, drift cases, weight draft, and new boundary
  checks (`npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`).
