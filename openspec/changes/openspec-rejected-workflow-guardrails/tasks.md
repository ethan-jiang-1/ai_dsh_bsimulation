# Tasks

## 1. Read-Only Query Probe (`probes/analyze/`)

- [x] 1.1 Write red-first tests in `tests/checks/openspec/rejected-workflow.test.mjs` covering `queryRejected` / `pnpm openspec:rejected` (`--domain`, `--seam`, `--cap`, `--json`, invalid flags), `backlog:move` advisory reminder, `new-change` domain guardrail printout + `x-schema-rev: 4`, and `designRejectedErrors` (`revision: 4` hard checks vs `revision: 3` compatibility, superseded `R-NNN` refusal, `Supersedes` and `Promote: yes` archive closure)
- [x] 1.2 Implement `probes/analyze/rejected.mjs` (`queryRejected`, `formatRejectedReport`, CLI), wire `"openspec:rejected"` in `package.json`, and document it in `probes/analyze/README.md`, `probes/README.md`, `AGENTS.md`, and `openspec/AGENTS.md`

## 2. Backlog, Scaffold, Template & Gate Guardrails

- [x] 2.1 Update `tools/backlog/templates/issue.md`, `tools/backlog/templates/bug.md`, and `tools/backlog/move.mjs` (non-blocking advisory reminder on `待落地` / `修就绪` when rejected routes were not explicitly noted)
- [x] 2.2 Update `tools/openspec/new-change.mjs` (`--domain` + domain inference, automatic Active `R-NNN` + `T-NNN` printout, and `x-schema-rev: 4`), `openspec/schemas/bizsim/templates/design.md`, `openspec/schemas/bizsim/schema.yaml`, and `openspec/config.yaml`
- [x] 2.3 Implement `designRejectedErrors` in `checks/gates/openspec.mjs`, wire archive-time enforcement (`enforcingArchive: true`) in `tools/openspec/archive-change.mjs`, refresh `checks/test/suite-census.json`, and upgrade this change's own `.openspec.yaml` / `design.md` to `x-schema-rev: 4`

## 3. Sighting & Full Verification

- [x] 3.1 Real entry: run `pnpm openspec:rejected --domain cockpit`, `pnpm openspec:rejected --seam gate --json`, `pnpm verify -- --strict-warnings`, `pnpm test`, `pnpm openspec:check`, `pnpm openspec:audit --strict`, and `openspec validate --all --strict`
- [x] 3.2 Falsifier: verify red-first negative tests fail on superseded `R-NNN` in `Checked rejected`, unpromoted `Promote: yes`, and unmoved `Supersedes: R-NNN` at archive, and pass once satisfied

## Delivery Record

- 外部行为: none (repository probe, tooling, template, and OpenSpec gate workflow enhancement; zero `packages/bizsim-pack/**` changes)
- 影响面: `probes/analyze/`, `probes/README.md`, `package.json`, `tools/backlog/`, `tools/openspec/`, `checks/gates/openspec.mjs`, `checks/test/suite-census.json`, `openspec/schemas/bizsim/`, `openspec/config.yaml`, `openspec/AGENTS.md`, `AGENTS.md`, `tests/checks/README.md`, `tests/checks/openspec/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift (stale/superseded `R-NNN` cited in new designs, declared `Promote: yes` or `Supersedes` forgotten at archive, or unbriefed domain guardrails at `openspec:new` / `backlog:move`)
- 选层理由: repository policy/CLI tests (`tests/checks/openspec/rejected-workflow.test.mjs`) + real CLI execution (`pnpm openspec:rejected`, `pnpm verify -- --strict-warnings`, `pnpm test`) directly exercise the parser, CLI flags, templates, and archive closeout checks; browser/model layers cannot observe OpenSpec governance workflows.
- 台阶: n/a (repo tooling/gate change; zero pack runtime changes)
- 实际跑了什么: `node --test tests/checks/openspec/rejected-workflow.test.mjs` (10/10 PASS after red-first fail), `pnpm openspec:rejected --domain cockpit` (10 active), `pnpm openspec:rejected --domain repo` (12 active + `T-023`), `pnpm openspec:rejected -- --seam gate --json` (valid JSON), `pnpm verify -- --strict-warnings` (23/23 gates PASS, 0 warnings), `pnpm test` (235 suites, 2262 executed cases, 0 fail), `pnpm openspec:check` (PASS), `pnpm openspec:audit --strict` (470/470 complete), `npx openspec validate --all --strict` (18/18 passed), `node checks/quality/baseline-guard.mjs --base HEAD` (PASS)
- 证据坐标: `tests/checks/openspec/rejected-workflow.test.mjs` (10/10 PASS), `runtime/reports/verify/2026-12-04T07-50-22-718Z.json` (23/23 gates PASS), `checks/test/suite-census.json` (235 suites)
- 先红检查: `node --test tests/checks/openspec/rejected-workflow.test.mjs` initially failed with `ERR_MODULE_NOT_FOUND` for `probes/analyze/rejected.mjs`, then passed 10/10 after implementing `probes/analyze/rejected.mjs`, `tools/backlog/move.mjs`, `tools/openspec/new-change.mjs`, `checks/gates/openspec.mjs`, and `tools/openspec/archive-change.mjs`; negative assertions in `rejected-workflow.test.mjs` also verify refusal of superseded `R-NNN` in `Checked rejected`, unpromoted `Promote: yes`, and unmoved `Supersedes` at archive
- 未执行的检查: none

## Deviation Register

- none: all tasks landed cleanly within scope without touching `packages/bizsim-pack/**` or `openspec/specs/**`
