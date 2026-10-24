# Tasks

## 1. Schema and class

- [x] 1.1 Add a failing shape test for an active change with `schema: spec-driven`; verify `checkChangeShape` reports it.
- [x] 1.2 Require `.openspec.yaml` `schema: bizsim` and a valid `class` in `checkChangeShape`; update the method's 0-change row and the `openspec-flow` fixture to `bizsim`; verify the test passes and the old fixture fails.
- [x] 1.3 Add failing tests for `protected` with `operator`, `agent`, `decision: approved | rejected`, and a missing `decision_id`; implement `human:` + exact `approved` + resolvable `D<n>`, and require `contract` to write `- none:`; verify all tests pass.
- [x] 1.4 Update the proposal template Approval comment/fields and `openspec/config.yaml` class paragraph; verify `pnpm openspec:check` on a scaffold with protected placeholders fails.

## 2. Process capability map

- [x] 2.1 Add a failing `checkProcess` test that removes a capability row and one that removes a capability `spec.md`; verify both are red.
- [x] 2.2 Parse the Step 2 table rows and cross-check both directions with `openspec/specs/<cap>/spec.md`; remove the six-name hardcode; verify the new tests pass and `pnpm verify` is green.

## 3. Content and capabilities

- [x] 3.1 Add failing tests for a comment-only design, a placeholder `What Changes`, a proposal declaring a capability with no delta, and a delta with no declaration.
- [x] 3.2 Strip HTML comments/placeholders before section checks; check the config-required proposal fields and Delivery Record fields; parse New/Modified Capabilities and compare with delta directories; verify the tests pass.
- [x] 3.3 Update the canonical `openspec-flow` fixture to the complete shape (明确不做, Change Focus fields, Impact fields, Delivery Record fields); verify no test relies on the old minimal fixture.

## 4. Scaffolder, schema, and gate wiring

- [x] 4.1 Fix `--no-issue` to write `source_issue: none`; add a temp-directory test that runs `new-change.mjs` with `--no-issue --no-spec` and asserts the result passes `checkChangeShape`.
- [x] 4.2 Add `openspec schema validate bizsim` to `checkOpenSpec`; verify a deliberately broken schema makes `pnpm openspec:check` red and the real schema is green.
- [x] 4.3 Add `openspec:index` to the config closeout, `docs/guides/60-dev-loop.md`, `docs/evaluation.md`, `README.md`, and `checks/README.md`; verify a stale index is caught after archive.

## 5. Issue, docs, and index

- [x] 5.1 Rewrite `_backlog/issues/run-protocol-split.md`: name the five headline requirements, scope acceptance to headline v7/v8, and list the five embedded clauses for `run-protocol-slim`; verify the card gate and a manual count.
- [x] 5.2 Reconcile `docs/00-index.md` (schema, archive index, no-INDEX rule), `openspec/changes/archive/README.md` (two-latest), and the INDEX header (edit rule); verify links.
- [x] 5.3 Add a Requirements column and exact D matching to `archive-index.mjs`; regenerate `INDEX.md`; verify idempotence and a stale-index failure.
- [x] 5.4 Record the v1/v2 boundary in `docs/decisions.md` (D51) and the archive README; verify the decision line links the change and the archive index shows it.

## 6. Closeout

- [x] 6.1 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`, and `openspec schema validate bizsim`; fill the Delivery Record with the actual results.
- [x] 6.2 Archive `shape-v2-closeout`, regenerate the index, close `shape-v2-closeout` card, and verify the final tree is green.

## Delivery Record

- 外部行为: active changes require `schema: bizsim`, a class-specific approval, and content beyond headings; the process table and scaffolder are checked; the archive index carries a Requirements column.
- 影响面: active OpenSpec change shape, process gate, scaffolder, schema check, archive index, docs; archive v1 is untouched.
- 实际跑了什么: `pnpm openspec:index` wrote the index; `openspec schema validate bizsim` valid; `pnpm openspec:check` PASS; `pnpm verify` PASS (9 gates); `pnpm test` 359/359 pass; `openspec validate shape-v2-closeout --strict` valid.
- 未执行的检查: no real DSH session and no product `bsim` run; this is a repo-tooling change. `pnpm test:coverage` was not run because no library code changed.

## Deviation Register

- born-in-git: the change was opened and archived inside one working session and committed once; the method's open → land → archive three-commit sequence was not observed. Basis: the closeout ran before the first commit. Landing: this note plus the archive README's grandfather rule. The change's conclusion and the gate behavior are unchanged.

