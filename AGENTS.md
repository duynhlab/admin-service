# AGENTS.md

`admin-service` owns the operator-facing **Backoffice Admin Portal** for the
duynhlab platform (RFC-0023). Despite the `-service` suffix this repository is
a **static frontend only**: no Go service, no database, no BFF (ADR-048).
Platform/GitOps/docs live in `duynhlab/homelab`; business logic lives in the
owning `*-service` repos. This file holds what is true of this repository;
the shared rules live in the [duynhlab plugin](https://github.com/duynhlab/skills)
(`git-pr` skill).

## Build, test, lint

Bring up the local platform with
`cd ../homelab/local-stack && docker compose up -d` (Keycloak :8081, edge :8080).

```bash
npm run dev        # :3009
npm run build      # tsc -b && vite build — must stay clean
npm run lint       # oxlint — zero warnings
npm test           # Vitest unit tests (jsdom), no stack needed
npm run test:coverage  # the same, writing coverage/lcov.info for SonarQube
npm run test:e2e   # Playwright (+ axe); requires local-stack up
```

Verification for any change: `npm run build && npm run lint && npm test`, plus
the e2e suite when auth, routing, or an API surface is touched.

Unit tests sit beside the module as `*.test.ts(x)`. A feature `api.ts` test
mocks `apiFetch` and asserts the path and options it sends: that is the
module's contract. They never stand in for the e2e suite, which is the only
proof against real services. CI runs `npm run test:coverage` and the `sonar`
job imports the LCOV report. Coverage excludes generated and bootstrap code
(`vitest.config.ts`); the `sonar` job's `coverage-exclusions` mirror that list,
so change both together. UI work follows the
`product-design` skill's implementation workflow (states, both themes,
responsive, inspect rendered output).

## Architecture

A React SPA for a single platform operator: read-heavy business screens plus
narrow, audited commands, calling `/{service}/v1/protected/…` APIs **directly
through the Envoy Gateway edge** — never `/internal/`, never a service
bypassing the edge (ADR-047/048).

- React 19, TypeScript strict, Vite, TanStack Router/Query/Table/Form, zod,
  Tailwind v4, shadcn/ui (`base-nova`, Base UI primitives — `render` prop,
  **not** `asChild`) and keycloak-js.
- Keycloak **workforce realm `duynhlab-staff`** (ADR-050), public client
  `admin-portal`, PKCE S256, in-memory tokens (`src/lib/auth.ts`).
- Operator role `backoffice_admin` — frontend guard is UX only; services
  re-verify everything.
- API truth lives in homelab **`docs/api/`** (esp. `api.md` § Protected route
  conventions) — never service READMEs.
- The owner's **`product-design`** skill (agent IDE) is the design authority;
  tokens live in `src/index.css`.
- RFC-0023 governs scope; substantial design changes go through the homelab
  RFC/ADR gate, not this repo.

## Invariants

- **No mock data, ever** (owner rule): screens without a shipped backend slice
  render the explicit `AwaitingApi` state. E2E runs against the real compose
  stack.
- **One authority per state type** (ADR-049): URL ↔ Router (`validateSearch`
  with zod), remote records ↔ Query (never copied into component state or a
  store), tables ↔ Table (`manualPagination` + server `rowCount` via
  `DataTable`), drafts ↔ Form, session ↔ keycloak-js.
- **Tokens stay in memory** — never web storage, never logged, never in
  Playwright reports.
- shadcn `src/components/ui/*` stay pristine; customize at call sites.
- Errors surface the shared envelope (`ApiError`: `{status, code, message}`):
  401 → the single re-auth path in `lib/auth`; 403 → permission page, never
  retried; partial failure degrades the panel, never the page.
- English only in UI copy, code, and docs; Mermaid for diagrams.

## Repository map

```text
src/routes/        file-based routes; _authenticated/ is the guarded shell
src/components/    app-shell, data-table, awaiting-api; ui/ = shadcn (pristine)
src/lib/           auth (keycloak singleton) · api (edge fetch + envelope) · query · utils
tests/             Playwright + axe against the real stack
vitest.config.ts   unit tests: jsdom, coverage include/exclude
```

## Gotchas

- `npm run dev` → **http://localhost:3009** (the port the realm client + edge
  CORS allowlist).
- Demo operator **`duyne` / `p@ss1234`** (staff realm). Store accounts
  (alice/bob, customer realm `duynhlab`) cannot sign in here at all — wrong
  realm, wrong issuer. Login by **username**.

## Contribution workflow

- **Integrate on `dev`.** Branch from `dev`, open the PR into `dev`, and
  squash-merge it once CI is green. `main` only takes release promotions
  ([branching and release](https://github.com/duynhlab/homelab/blob/main/docs/platform/ci-cd/branching-and-release.md)).
  Never push to `dev` or `main` directly.
- **One logical change per PR.** Branch names are `<type>/<short-desc>`
  with a prefix CI accepts: `feat/`, `fix/`, `docs/`, `chore/`, `refactor/`,
  `perf/`, `test/`, `ci/`, `build/`.
- **Commits follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/)**
  with the `@commitlint/config-conventional` types: `build`, `chore`, `ci`,
  `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, `test`.
  The header is `type(scope): description`: an optional scope, a lower-case
  imperative description, no trailing period, at most 72 characters. Mark a
  breaking change with `!` after the type or scope. The body explains what
  and why, wrapped at 72 characters.
- **Author every commit** as
  `duynhne <108656040+duynhne@users.noreply.github.com>` (pass `--author`;
  agent machines default to the bot) and end the message with exactly one
  trailer, `Co-Authored-By: duynhbot <bot@duynh.me>`. No other attribution
  trailer, issue reference or `@`-mention goes in a commit; put issue links
  in the PR description.
- Agents with the [duynhlab plugin](https://github.com/duynhlab/skills)
  follow its `git-pr` skill and Ship runbook for the rest.
