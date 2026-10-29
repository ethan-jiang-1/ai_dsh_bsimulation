# Tasks

## 1. Update the issue-to-OpenSpec bridge method

- [x] 1.1 Compare the existing issue readiness rules with the BizSim schema instructions and templates; identify the smallest insertion point without duplicating their field-level shape.
- [x] 1.2 Update `_backlog/methods/issues-to-openspec.md` with readiness inputs, confirmed/assumed/unresolved separation, issue-to-artifact mapping, consequential-unknown handling, and a compact semantic review; verify the existing 0/1/N, capability, approval, and stop rules remain intact.
- [x] 1.3 Add one `docs/decisions.md` index line linking to this change's design; verify the decision id is unique and the link resolves.

## 2. Verify the documentation change

- [x] 2.1 Run `pnpm verify` and confirm the documented owner/path and repository structure remain valid.
- [x] 2.2 Run `pnpm test` and confirm existing method/process gates pass.
- [x] 2.3 Run `pnpm openspec:check` and confirm the issue/change linkage and archived index remain valid; record actual output below.

## Delivery Record

- 外部行为: No product behavior changes; the issue-to-OpenSpec method gains content-readiness, mapping, uncertainty, and semantic-review guidance.
- 影响面: Planned owner files are `_backlog/methods/issues-to-openspec.md` and one index line in `docs/decisions.md`; OpenSpec schemas, templates, specs, gates, tools, and product code remain unchanged.
- 实际跑了什么: `openspec validate issue-to-openspec-readiness --strict` (valid); focused `node --test tests/checks/repo-gates.test.mjs tests/checks/openspec-flow.test.mjs tests/checks/backlog-audit.test.mjs` (56 pass); `pnpm test` (692 pass); `pnpm verify` (13 gates PASS; four existing hygiene warnings); `pnpm openspec:check` (PASS); `pnpm openspec:index` (regenerated after explicit user approval). The index includes `2026-10-29-new-simulation-entry` with D80/D81. `D82` is unique and its design link resolves.
- 未执行的检查: None of the planned repository checks remain unrun. No product behavior or live observation was claimed for this documentation-only change.

## Deviation Register

- none: No deviation identified at proposal time; re-check scope during apply.
