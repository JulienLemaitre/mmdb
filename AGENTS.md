# AGENTS.md

This file provides guidance to AI Agents when working with code in this repository.

## Project

The Metronome Mark Database (MMDB): a database of metronome marks and time signatures for classical music
compositions, for musical research. See `README.md` for the domain overview and `prisma/README.md` for DB
workflows. Specs and architectural decision records live in `specs/` (some are in French).

Stack: Next.js 16 (App Router) · React 19 · TypeScript (strict, `noImplicitAny: false`) · Prisma 7 →
PostgreSQL (Neon) · next-auth v4 · Tailwind 4 + daisyUI · Jest 30 + Testing Library · d3 for charts.

## Commands

```bash
npm run dev            # dev server
npm run build          # production build
npm run test           # jest --watch
npm run test:ci        # jest --ci
npx jest path/to/file.test.ts --ci      # single suite
npx jest -t "name substring" --ci       # single test by name
npx eslint .           # lint — see caveat below
```

**`npm run lint` is broken**: it runs `next lint`, which was removed in Next 16. Use `npx eslint .` instead.

Prisma:

```bash
npx prisma migrate dev              # create + apply migration, regenerate client + dbml
npx prisma migrate dev --create-only # edit the SQL before applying (used for partial indexes / raw constraints)
npx prisma generate                 # regenerate client into prisma/client (committed)
npx prisma migrate reset            # drop, re-migrate, re-seed
npx prisma db seed                  # tsx prisma/seedFromXlsx.ts
```

The generated Prisma client lives in `prisma/client/` and **is committed** — regenerate and commit it after any
schema change, along with the migration in `prisma/migrations/` and `prisma/dbml/schema.dbml`.
The seed caches its Excel-parsing output in `prisma/output/parsedDataOutput.js`; delete that file to force a
full re-parse.

Env vars (`.env`): `DATABASE_URL` (pooled, runtime), `DIRECT_URL` (direct, for migrations — bypasses pgBouncer),
`NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `JWT_SECRET_KEY`, `RESEND_API_KEY`.

## Layout

| Path | Contents |
|---|---|
| `app/` | App Router. Route groups `(public)`, `(auth)`, `(signedIn)`; API handlers under `app/api/` |
| `features/<entity>/` | Domain UI, one folder per entity (`feed`, `review`, `piece`, `metronomeMark`, …) |
| `context/` | React reducers + providers for the three form states |
| `ui/` | Generic presentational components (`ui/form`, `ui/modal`, `ui/svg`) |
| `utils/` | Pure client-safe helpers |
| `utils/server/` | Server-only helpers (`db.ts`, auth guards, email, DB queries) — never import from client components |
| `types/` | Shared types, all derived from Prisma types where possible |
| `prisma/` | Schema, migrations, generated client, seed |
| `__tests__/` | Most tests; small utils colocate a `*.spec.ts` next to the module |

Path aliases: `@/*` → repo root, `@/prisma/client` → `prisma/client/client`, `@/auth` → `auth.ts`.

## Architecture

### Database

The database is PostgreSQL, with Prisma as the ORM. The schema is in `prisma/schema.prisma`, and the migrations are in `prisma/migrations`. The generated Prisma client is in `prisma/client`. A dbml diagram is in `prisma/dbml/schema.dbml`.

### Domain model

`MMSource` (a manuscript/edition) is the aggregate root of the whole app. It links to many `PieceVersion`s
through `MMSourcesOnPieceVersions` (ranked), and carries `Reference`s, `Contribution`s (person **xor**
organization, enforced only by convention — see the TODO in the schema) and `MetronomeMark`s.
A `PieceVersion` decomposes into `Movement`s → `Section`s; a `MetronomeMark` belongs to a
(`MMSource`, `Section`) pair. `Piece` optionally belongs to a `Collection` (with `collectionRank`).

Several constraints are raw SQL only (partial unique indexes on `Piece` and `Reference`) — read the migration
SQL, not just the schema, when reasoning about uniqueness.

### The three form states (most important thing to understand)

Data entry is a multi-step wizard over `MMSource`, backed by three separate reducer contexts, each persisted
to `localStorage` under its own key:

1. **`FeedFormState`** (`context/feedFormContext.tsx` + `feedFormReducer.ts`) — the global, flat state for the
   whole MM Source. Entities are stored as **flat arrays** (`persons`, `pieces`, `pieceVersions`,
   `collections`, `tempoIndications`, `metronomeMarks`, `mMSourceOnPieceVersions`, …) referencing each other
   by id. Steps are declared in `features/feed/multiStepMMSourceForm/stepsUtils.ts`; each step lists the
   `actionTypes` it may dispatch, and the reducer rejects any action type not declared by some step.
   Generic array actions carry `{ array, reset, deleteIdArray, idKey, next }` and go through
   `utils/upsertEntityInState.ts`.
2. **`SinglePieceVersionFormState`** (`context/singlePieceVersionFormContext.tsx`) — sub-wizard for one
   composer/piece/pieceVersion.
3. **`CollectionPieceVersionsFormState`** (`context/collectionPieceVersionForm/`) — sub-wizard for a collection.

**State isolation rule** (spec: `specs/singlePiece_form_state/20260420_regles_essentielles_singlePiece_form_state.md`,
`specs/collection_form_state/`): while a sub-wizard is open, its own state is the single source of truth.
`FeedFormState` is read **only** to hydrate it at open, and written **only once** at final confirmation via
`utils/commitSinglePieceVersionFormToFeedForm.ts` / `utils/commitCollectionPieceVersionsFormToFeedForm.ts`.
Do not add intermediate writes back into `FeedFormState`, and do not add compensating rollback logic — cancel
must be a no-op on the global state. Sub-form reducers apply dependency invalidation (changing composer
invalidates piece and pieceVersion; changing piece invalidates pieceVersion).

### Local storage persistence

Form drafts and active session metadata are persisted client-side in `localStorage` so users can resume
unfinished work across reloads or pauses. All app-owned persistence follows strict rules (versioning spec:
`specs/20260512_versioned_localStorage_persistence.md`):

#### 1. Centralized, versioned helpers only
- Always read/write/delete via `utils/localStorage.ts` (`localStorageGetItem`, `localStorageSetItem`,
  `localStorageRemoveItem`, `localStorageRemoveItems`, `purgeReviewLocalDrafts`, `purgeSelfEditLocalDrafts`).
  Never call `window.localStorage` directly in app code, never `JSON.stringify`/`JSON.parse` manually, and
  never call `localStorage.clear()` outside tests.
- Every value is wrapped in `{ version: LOCAL_STORAGE_SCHEMA_VERSION, payload }`. There are **no schema
  migrations**: corrupted JSON, non-envelope data, or version mismatches are removed on read, return `null`,
  and dispatch `STORAGE_INVALIDATED_EVENT` (which `ToastNotificationProvider` surfaces as a warning toast).
- **Bump `LOCAL_STORAGE_SCHEMA_VERSION` in `utils/localStorage.ts` whenever any persisted form state or
  session metadata shape changes incompatibly.**
- All helpers guard against SSR via `isLocalStorageAvailable()`; never touch `localStorage` on the server.

#### 2. Strict key isolation per form session
The multi-step form runs in three mutually isolated modes via `FormSessionProvider`
(`context/formSessionContext.tsx`). Key constants and builders live in `utils/constants.ts`:

| Mode | Route | `session` | `feedForm` | `singlePieceVersionForm` | `collectionPieceVersionForm` |
|---|---|---|---|---|---|
| `data-entering` | `/feed` | — | `feedForm` | `singlePieceVersionForm` | `collectionPieceVersionForm` |
| `review` | `/review/[reviewId]` | `review:<id>:session` | `review:<id>:feedForm` | `review:<id>:singlePieceVersionForm` | `review:<id>:collectionPieceVersionForm` |
| `self-source-edit` | `/dashboard/edit/[sourceId]` | `selfEdit:<id>:session` | `selfEdit:<id>:feedForm` | `selfEdit:<id>:singlePieceVersionForm` | `selfEdit:<id>:collectionPieceVersionForm` |

- **Always resolve keys through `useFormStorageKeys()` / `getFormStorageKeys(session)`**
  (`context/formSessionContext.tsx`) in shared form components, sub-form providers, and discard/submit
  handlers. Never hardcode global keys (`FEED_FORM_LOCAL_STORAGE_KEY`,
  `SINGLE_PIECE_VERSION_FORM_LOCAL_STORAGE_KEY`, `COLLECTION_PIECE_VERSION_FORM_LOCAL_STORAGE_KEY`) in
  components shared across modes.
- Every mounted `FeedFormProvider`, `SinglePieceVersionFormProvider`, and
  `CollectionPieceVersionsFormProvider` **must** receive the session-scoped `storageKey` (and `key` on
  sub-form providers so a mode/session change forces a clean remount).
- `FormSessionProvider` validates stored `session` metadata against the server session (`reviewId`/`reviewerId`
  or `mMSourceId`/`authorId`) and purges mismatched drafts (`purgeReviewLocalDrafts` /
  `purgeSelfEditLocalDrafts`) with a warning toast.

#### 3. Reducer persistence & hydration strategies
- Reducers are wrapped with `withLocalStorage(reducer, storageKey, initialState, options)`
  (`context/utils/localStorageReducerWrapper.ts`), which skips writes when state is deeply unchanged
  (`lodash.isEqual`).
- Choose `hydrationStrategy` deliberately:
  - `"merge"` (default) or `"replace"` — when resuming a draft (`FeedFormProvider`, or a sub-form opened
    with `initialState == null`).
  - `"none"` — **required** when opening a sub-form in edit mode with an explicit `initialState` computed
    from `FeedFormState` (`SinglePieceVersionFormProvider`, `CollectionPieceVersionsFormProvider`). It
    prevents stale data in `storageKey` from merging into `initialState` on the first dispatch, while the
    provider persists `initialState` to `storageKey` on mount so reloading mid-edit restores the edited
    entity instead of an empty form.

#### 4. Cleanup & reset boundaries
- Never let a reset, discard, submit, or abort in one mode delete keys belonging to another mode.
- **Sub-form commit or discard**: remove only the active session's sub-form key(s) via `useFormStorageKeys()`.
- **Full form reset / submit / abort**:
  - `data-entering`: remove only the 3 global keys (`ResetAllForms`, `FeedSummary`).
  - `review`: call `purgeReviewLocalDrafts(reviewId)` (`FeedSummary`, `AbortReviewButton`).
  - `self-source-edit`: call `purgeSelfEditLocalDrafts(mMSourceId)` (`FeedSummary`, `SelfEditSessionBanner`,
    `ResetSourceChanges`, `UserMMSourcesTable`); `ResetSourceChanges` immediately re-writes
    `selfEdit:<id>:session` so the active edit session stays valid.
- Prefer removing keys and dispatching `init` over overwriting storage with empty objects.

### MM Source data display - Explore interface

When there is a change to the MM Source data structure or fields, the display must be updated to reflect the change.
There are many places where the MM Source data is displayed:
- the form where it is edited
- `features/explore/ComposerPiecesDetails.tsx`
- `features/explore/MMSourceDetails.tsx`
- `features/explore/MMSourceDetailsCompact.tsx`
- `features/feed/multiStepMMSourceForm/stepForms/FeedSummary.tsx`
- `features/movement/ui/MovementOverview.tsx`
- `features/section/ui/SectionOverview.tsx`
- `features/review/reviewDiffFieldsSchema.ts` (review diff & audit field declarations)

### state ⇄ DB conversion

State shapes and Prisma input shapes are deliberately different. Conversion is done by a family of pure
helpers in `utils/` with a strict naming convention — follow it when adding one:

- `get<Entity>StateFromInput.ts` — DB row → form state
- `get<Entity>InputFromState.ts` / `get<Entity>NestedDBInputFromState.ts` / `get<Entity>CreateInput.ts` — form
  state → `Prisma.*CreateInput`

`app/api/feedForm/route.ts` is the single persistence entry point: it asserts the state is persistable
(`assertsIsPersistableFeedFormState`), creates persons/organizations/collections first, then the MM Source
and its metronome marks in a transaction.

### Review process

Reviewers (`REVIEWER`/`ADMIN`) validate and edit submitted MM Sources directly within the feed form interface at `/review/[reviewId]`.

- `MMSource.reviewState` (`PENDING` → `IN_REVIEW` → `APPROVED`/`ABORTED`) acts as a lock; `Review`,
  `ReviewedEntity` (entities validated once, never re-reviewed: `doNotReviewTwice`) and `AuditLog`
  (before/after JSON per field change) record the outcome.
- **Concurrency & single-active review constraints**: at most one review can be active per MM Source (`review_unique_in_review_per_source`) and at most one active review per reviewer (`review_unique_in_review_per_reviewer`), both enforced via partial unique indexes in PostgreSQL.
- **Server layout & baseline loading**: `app/(signedIn)/review/[reviewId]/layout.tsx` validates session ownership (`requireOwner: true`) and loads the baseline via `getReviewBaseline(reviewId)` as a `FeedFormState`.
- **Form session & storage keys**: review runs in `FormSessionProvider` with `mode = "review"`. Local storage keys are scoped per review: `GET_REVIEW_STORAGE_KEYS(reviewId)` (`review:<reviewId>:session`, `review:<reviewId>:feedForm`, `review:<reviewId>:singlePieceVersionForm`, `review:<reviewId>:collectionPieceVersionForm`). If session metadata diverges or storage invalidates, drafts are purged (`purgeReviewLocalDrafts`) and a warning toast is shown.
- **UI & shell**: `FeedFormShell` embeds `ReviewSessionBanner` (overall comment modal, live diff modal via `computeChangedFieldPaths(baseline, state)`, and abort review button). Step forms `Intro` and `FeedSummary` adapt polymorphically to review mode.
- **Diff & audit schema**: `features/review/reviewDiffFieldsSchema.ts` declares field paths and `doNotReviewTwice` metadata for diff and audit. `features/review/reviewDiff.ts` diffs `FeedFormState` trees.
- **Submission pipeline**: `POST /api/review/[reviewId]/submit` executes server-side validation and a 4-phase transaction (`db.$transaction`):
  1. Extends baseline with existing unlinked entities (`extendBaselineByExistence`) and normalizes state (`normalizeFeedFormStateForPersistence`, stripping `noMM: true` and UI flags).
  2. Forks modified shared `PieceVersion`s (`forkModifiedSharedPieceVersions`) to protect original versions referenced by other sources.
  3. Recomputes diff and audit entries (`composeAuditEntries` excluding protected entity deletions) and derived source data (`computeMMSourceDerivedData`).
  4. Applies deletions (phase 1), reference data & musical tree updates with 2-phase rank collision prevention (`applyRankUpdatesInTwoPhases`) (phase 2), source & metronome marks upsert (phase 3), and audit log creation / `ReviewedEntity` tracking / `Review` & `MMSource` approval (phase 4).

### Auth & authorization

next-auth (credentials + JWT) configured in `auth/options.ts`. Roles are ordered:
`USER < EDITOR < REVIEWER < ADMIN` (`utils/constants.ts`).

- **Page routes**: `proxy.ts` at the repo root (Next 16's renamed `middleware.ts`) guards `/feed`, `/explore`,
  `/review`, `/admin` by role and rewrites to `/logout` or `/not-authorized`. New protected route segments
  must be added both to the checks and to `config.matcher`.
- **API routes**: two coexisting mechanisms — older routes use a bearer JWT
  (`utils/server/isReqAuthorized.ts` + `getDecodedTokenFromReq.ts`, with `utils/fetchAPI.ts` sending the
  token), newer review/admin routes use `getServerSession(authOptions)` plus an explicit role check or
  `utils/server/hasMinimalRole.ts`.

## Conventions

- **Language**: all code and test files (including variable/type names, comments, docstrings, test suites and descriptions, log/error messages, and UI copy) must be written in **English**. French is reserved solely for conversational exchanges with AI and specification/roadmap documents in `specs/`.
- **Types are derived from Prisma**, not hand-written: `Prisma.XGetPayload<...>`, `satisfies Prisma.XSelect`
  (see `types/prismaSelections.ts`, `types/formTypes.ts`). Add to `types/` only what the client actually needs.
- Naming: PascalCase types/enums/components, camelCase functions/variables/files, UPPER_CASE constants,
  camelCase singular directories for entity folders.
- use `getNewUuid` from `@/utils/getNewUuid` to generate new UUIDs. DO NOT import from `uuid` package directly.
- **Log/error messages are prefixed with the source in brackets**: `` `[feedFormReducer] action :` ``,
  `"[review start] Unauthorized"`. Keep this — triage depends on it.
- Use `debug` from `utils/debugLogger.ts` for development logging (no-ops in production); `prodLog` only when
  the message must survive to production.
- Route URLs are centralized in `utils/routes.ts` (`URL_*` constants, `GET_URL_*` builders) — add new ones
  there rather than inlining strings.
- Zod schemas live in `types/zodTypes.ts` and are used with `react-hook-form` + `@hookform/resolvers`.
- Styling is Tailwind 4 + daisyUI; the light/dark themes are defined inline in `styles/globals.css`.
- Jest 30 removed `toThrowError` — use `toThrow`.
- Prefer targeted edits over rewriting whole files; ask before a full rewrite (`.aiassistant/rules/mmdb.md`).
- `git add` newly created files — the generated Prisma client and migrations in particular.

## How to use the app in a browser

When you need to use the app in a browser, you can run the following command:

```bash
npm run dev
```

This will start the development server and you can access the app at `http://localhost:3000`.

To use a browser, use the chrome-devtools-cli available in WebStorm.
You can find test credentials and test database access you can use in `.env.test`.
You can create/modify/delete data in this test database.

Always provide me a way to see the browser while you use it.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
