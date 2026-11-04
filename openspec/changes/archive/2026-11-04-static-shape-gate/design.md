# Design

## Context

`packages/bizsim-pack` ships source-mode `.mjs`/`.js`. The runtime already
validates the important boundaries (`validateState`, setup records, gates), so
the missing layer is not "validate data again"; it is the call site: an option
bag whose keys are inferred from a default object silently accepts a typo.

Two measurements on the same file set (excluding the generated
`src/client/client.js`):

- strict `checkJs`: 1106 errors, almost all missing annotations;
- lax `checkJs` (`--strict false --noImplicitAny false`): 11 errors, all
  undeclared option-bag shapes plus one signal type.

The 11 sites are:

- `src/lib/case-archive.mjs` — `purgeCase(archivedDir, { id, yes })`;
- `src/cockpit/new-case.mjs` — `createCase({ question, slug, bpText, ... })`
  (three properties) and the `routes.mjs` call site;
- `src/host/workspace.mjs` — `enterSession(ctx, { sessionId, run })`;
- `src/lib/workspace.mjs` — `assertWorkspace(dir, { packRoot, home })`;
- `scripts/bsim/commands/archive.mjs` — the `purgeCase` call site;
- `scripts/bsim/commands/start.mjs` — `child.kill(signal)` with a string union.

## Goals / Non-Goals

**Goals:**

- one verify gate that catches an unknown property on a known object and a
  wrong call-site property name;
- the 11 current errors fixed with declaration-only changes;
- a red fixture and a green real tree in `pnpm test`/`pnpm verify`;
- under five seconds added to `pnpm verify`.

**Non-Goals:**

- strict typing, `noImplicitAny`, or a TS build;
- checking `src/client/**` (DOM globals and a generated bundle);
- resolving vendor packages' types;
- changing any command behavior or artifact.

## Decisions

### D1 — lax `checkJs` over an explicit product file list

Run `tsc` with `--allowJs --checkJs --strict false --noImplicitAny false` on
`packages/bizsim-pack/src/**/*.mjs|js` (minus `client/`) and
`packages/bizsim-pack/scripts/**/*.mjs`. `--ignoreConfig` avoids the repository
`tsconfig.json` (which has `files: []` and is for vendor/tooling). `--types node`
is passed for the product run; a fixture can pass `types: []`.

No new dependency: `typescript` is already a devDependency; the gate resolves
its `bin/tsc` with `createRequire`.

### D2 — a gate, not a second type system

The gate lives in `checks/gates/static-shapes.mjs` and is registered in
`checks/gates/index.mjs`, so `pnpm verify` and the pre-commit hook run it. A
small `checks/verify/typecheck.mjs` gives `pnpm typecheck` for the edit loop.
`checkStaticShapes(root, { files, types })` is the testable seam; it returns
`{ ok, errors }` and never throws a raw fs/spawn exception.

### D3 — declaration-only fixes

Each of the 11 errors is fixed with a JSDoc shape on the parameter, not by
changing runtime validation. `start.mjs` narrows the signal union with a JSDoc
cast. The runtime checks remain the authority; this gate only checks names and
shapes the compiler can see.

### D4 — exclude the client and vendor

`src/client/client.js` is generated and `src/client/parts/*.js` depend on DOM
globals; including them would either need a DOM lib and a lot of annotations or
produce noise. Vendor declarations are outside the pack's type surface. Document
the exclusion in `checks/README.md`.

## Alternatives

- **Full TypeScript migration.** Rejected: 1106 errors, a large diff, and no
  behavior gain; runtime boundary validation already exists. A later ratchet can
  turn on `noImplicitAny` per directory.
- **ESLint + `eslint-plugin-jsdoc`.** Rejected: a new config surface and new
  deps, narrower than the compiler's property checking.
- **No gate, only a decision entry.** Rejected: the 11 sites are live (this
  session changed `createCase` and `assertWorkspace`); the same drift would
  continue.
- **Check the whole repo.** Rejected: test/check code is not the shipped
  surface, and `client/` would dominate the error list.

## Risks / Trade-offs

- **`tsc` flag drift.** `--ignoreConfig` exists in the installed TypeScript 6;
  the gate must fail loudly if `tsc` cannot start or the flag is unknown, not
  silently pass.
- **False confidence.** With `noImplicitAny` off, unannotated parameters are
  `any`; this gate catches property/call mismatches, not all type errors. The
  D-line states the limit.
- **Time.** A few seconds per `verify`; measured in the Delivery Record.
- **Fixture type resolution.** A temp fixture has no `@types/node`; the test
  passes `types: []` and uses no Node globals.

## Migration Plan

None. No artifact or schema changes; a failing gate is a code fix, not a data
migration.
