# Tasks

## 1. Gate evidence

- [x] 1.1 Add failing fixtures for empty hooks, a missing hook result, a pass with a fail hook/CRITICAL finding, and iter-4; run `node --test tests/lib/gates/pev-contract.test.mjs`.
- [x] 1.2 Implement the PLAN/VALIDATE/DISPOSITION parsing, coverage, verdict consistency, disposition, and attempt cap in `checkPev`; verify the fixtures pass.
- [x] 1.3 Implement the `validated_by` and validator-child evidence with the unavailable note; verify a temp-home fixture and the no-home note.
- [x] 1.4 Add `validated_by`/`## Disposition` to the templates and the attempt/block wording to the skills/persona; verify the template/skill tests.

## 2. Docs and closeout

- [x] 2.2 Run `pnpm test`/`pnpm verify` and fill the Delivery Record.

## Workflow follow-up

- Add the `docs/spec-trace.md` rows for the new PEV requirements after archive; verify `tests/contracts/spec-trace.test.mjs`.
- Regenerate `_dist/` after the archive so `pack-artifact`/`pack-install` cover the new gate; verify the full `pnpm verify`.

## Delivery Record

- 外部行为: PEV PASS requires hook coverage, per-hook evidence, a consistent verdict, finding dispositions, a validator child when readable, and at most three attempts; fail still blocks and a fourth attempt cannot pass.
- 影响面: PEV gate, PEV templates, simulate/candidate skills, Lead persona; no state format change.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/pev-contract.test.mjs` (4 pass); `pnpm test` 1014 pass; `pnpm verify:fast` PASS. The full `pnpm verify` and `_dist` regeneration run at closeout.
- 未执行的检查: full `pnpm verify` incl. pack-artifact/pack-install after `_dist` regeneration; spec-trace rows after archive.

## Deviation Register

- deviation: `docs/spec-trace.md` rows and `_dist` regeneration land after archive; basis: the proof-row test reads current specs and the artifact is generated from a clean source tree; landing: same closeout.
