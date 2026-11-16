# Tasks

## 1. Proof title

- [ ] 1.1 Red: `tests/contracts/spec-trace.spec.mjs` :: `a proof must name a real test title`
- [ ] 1.2 Add `testTitles` / `proofTitleErrors` to `checks/gates/openspec.mjs`
- [ ] 1.3 Use the shared checker in the trace test and `checkOpenSpec`
- [ ] 1.4 State the exact-title rule in `docs/spec-trace.md`

## 2. Sighting

- [ ] 2.1 Real entry: change one `docs/spec-trace.md` proof to `:: trace gate`; `pnpm openspec:check` and the trace test must go red; restore
- [ ] 2.2 Falsifier: restore the substring `includes` check; the new test goes red; restore

## 3. Landing

- [ ] 3.1 `pnpm backlog:prove-red BUG-090-spec-trace-substring-proof`; record RED/GREEN
- [ ] 3.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: a proof that names a substring, a comment, or a different title is rejected by both the trace test and `pnpm openspec:check`; an exact test title, `gate:`, and `human:` forms pass.
- 影响面: `checks/gates/openspec.mjs`, `tests/contracts/spec-trace.spec.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new temp proof-title case (RED under the substring check, GREEN after); the real trace table; `pnpm backlog:prove-red BUG-090-spec-trace-substring-proof`; `pnpm test:spec`; `pnpm test:checks`; `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/contracts/spec-trace.spec.mjs` :: `a proof must name a real test title`; the doctored-row sighting; prove-red output
- 先红检查: with `read(file).includes`, a proof of `trace gate` passes (6 pass); the new test fails because the substring is accepted, and the reverse patch restores that behavior.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
