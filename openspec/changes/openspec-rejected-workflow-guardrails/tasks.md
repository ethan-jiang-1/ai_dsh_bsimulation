# Tasks

## 1. Read-Only Query Probe (`probes/analyze/`)

- [ ] 1.1 Write red-first tests in `tests/checks/openspec/<rejected-workflow>.test.mjs` covering `queryRejected` / `pnpm openspec:rejected` (`--domain`, `--seam`, `--cap`, `--json`, invalid flags), `backlog:move` advisory reminder, `new-change` domain guardrail printout + `x-schema-rev: 4`, and `designRejectedErrors` (`revision: 4` hard checks vs `revision: 3` compatibility, superseded `R-NNN` refusal, `Supersedes` and `Promote: yes` archive closure)
- [ ] 1.2 Implement `probes/analyze/<rejected>.mjs` (`queryRejected`, `formatRejectedReport`, CLI), wire `"openspec:rejected"` in `package.json`, and document it in `probes/analyze/README.md`, `probes/README.md`, `AGENTS.md`, and `openspec/AGENTS.md`

## 2. Backlog, Scaffold, Template & Gate Guardrails

- [ ] 2.1 Update `tools/backlog/templates/issue.md`, `tools/backlog/templates/bug.md`, and `tools/backlog/move.mjs` (non-blocking advisory reminder on `待落地` / `修就绪` when rejected routes were not explicitly noted)
- [ ] 2.2 Update `tools/openspec/new-change.mjs` (`--domain` + domain inference, automatic Active `R-NNN` + `T-NNN` printout, and `x-schema-rev: 4`), `openspec/schemas/bizsim/templates/design.md`, `openspec/schemas/bizsim/schema.yaml`, and `openspec/config.yaml`
- [ ] 2.3 Implement `designRejectedErrors` in `checks/gates/openspec.mjs`, wire archive-time enforcement (`enforcingArchive: true`) in `tools/openspec/archive-change.mjs`, refresh `checks/test/suite-census.json`, and upgrade this change's own `.openspec.yaml` / `design.md` to `x-schema-rev: 4`

## 3. Sighting & Full Verification

- [ ] 3.1 Real entry: run `pnpm openspec:rejected --domain cockpit`, `pnpm openspec:rejected --seam gate --json`, `pnpm verify -- --strict-warnings`, `pnpm test`, `pnpm openspec:check`, `pnpm openspec:audit --strict`, and `openspec validate --all --strict`
- [ ] 3.2 Falsifier: verify red-first negative tests fail on superseded `R-NNN` in `Checked rejected`, unpromoted `Promote: yes`, and unmoved `Supersedes: R-NNN` at archive, and pass once satisfied

## Delivery Record

- 外部行为: none (repository probe, tooling, template, and OpenSpec gate workflow enhancement; zero `packages/bizsim-pack/**` changes)
- 影响面: `probes/analyze/`, `probes/README.md`, `package.json`, `tools/backlog/`, `tools/openspec/`, `checks/gates/openspec.mjs`, `checks/test/suite-census.json`, `openspec/schemas/bizsim/`, `openspec/config.yaml`, `openspec/AGENTS.md`, `AGENTS.md`, `tests/checks/openspec/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift (stale/superseded `R-NNN` cited in new designs, declared `Promote: yes` or `Supersedes` forgotten at archive, or unbriefed domain guardrails at `openspec:new` / `backlog:move`)
- 选层理由: repository policy/CLI tests (`tests/checks/openspec/`) + real CLI execution (`pnpm openspec:rejected`, `pnpm verify -- --strict-warnings`, `pnpm test`) directly exercise the parser, CLI flags, templates, and archive closeout checks; browser/model layers cannot observe OpenSpec governance workflows.
- 台阶: n/a (repo tooling/gate change; zero pack runtime changes)
- 实际跑了什么: birth open shape validation (`pnpm openspec:check`, `pnpm verify:fast --strict-warnings`)
- 证据坐标: `openspec/changes/openspec-rejected-workflow-guardrails/proposal.md` (birth open record; landing evidence collected at apply)
- 先红检查: `tests/checks/openspec/<rejected-workflow>.test.mjs` to be written red-first in task 1.1 before implementing the probe and `x-schema-rev: 4` gate checks
- 未执行的检查: `pnpm verify -- --strict-warnings`, `pnpm test`, `pnpm openspec:audit --strict`, `openspec validate --all --strict` (deferred to landing tasks 1.1–3.2)

## Deviation Register

- none: no deviations at change creation
