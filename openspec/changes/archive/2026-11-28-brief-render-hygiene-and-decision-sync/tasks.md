# Tasks

## 1. RED Test & Implementation

- [x] 1.1 Add `brief render avoids double route prefix, contradictory decisions recorded, and verified no-owner noise` to `tests/lib/gates/brief.e2e.mjs` and confirm RED.
- [x] 1.2 Update `renderGaps`, `renderCrux`, `renderInstrument`, `writeBrief` (`packages/bizsim-pack/src/lib/brief-render.mjs`), `checkBriefInner` (`packages/bizsim-pack/src/lib/gates/brief.mjs`), and `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md` (+ `pnpm surface:record`).
- [x] 1.3 Align `tests/helpers/bundle/final.mjs` and `tests/lib/gates/artifact-gates.spec.mjs`; record `spec-trace.md` after archive.

## 2. Sighting

- [x] 2.1 Real entry: `node tests/lib/gates/brief.e2e.mjs` and `node tests/cli/lifecycle.e2e.mjs` invoking `bsim brief --write` and `bsim check --gate brief` -> all 176 targeted checks pass.
- [x] 2.2 Falsifier: `git diff -R -- packages/bizsim-pack/src/lib/brief-render.mjs packages/bizsim-pack/src/lib/gates/brief.mjs` breaks `brief render avoids double route prefix, contradictory decisions recorded, and verified no-owner noise` RED then clean restores GREEN (`pnpm backlog:prove-red`).

## Delivery Record

- 外部行为: `bsim brief --write` 消除 `gaps` 路由双前缀、`verified` crux 的 `no owner/no route` 噪音与重复 `- decisions recorded: none` 行，并在写入及 `brief_digest` 计算前自动同步 `DECISIONS.md` 的已确认 `DEC-*`；`checkBrief` 在漏掉已确认 `DEC-*` 时失败。
- 影响面: `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/gates/brief.mjs`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `snapshots/surface/assembled.json`, `tests/lib/gates/brief.e2e.mjs`, `tests/helpers/bundle/final.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm surface:record && node --test tests/lib/gates/brief.e2e.mjs tests/lib/delivery/pack.e2e.mjs tests/contracts/presets.spec.mjs tests/contracts/surface.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/did-settlement.e2e.mjs tests/cli/lifecycle.e2e.mjs tests/lib/gates/iteration-binding.e2e.mjs tests/lib/run/human-control.e2e.mjs tests/lib/gates/candidate-plan.e2e.mjs tests/checks/gates/document-only.test.mjs && pnpm typecheck` -> 176/176 pass + typecheck PASS
- 证据坐标: `tests/lib/gates/brief.e2e.mjs` :: `brief render avoids double route prefix, contradictory decisions recorded, and verified no-owner noise`
- 先红检查: `node --test --test-name-pattern="brief render avoids double route prefix, contradictory decisions recorded, and verified no-owner noise" tests/lib/gates/brief.e2e.mjs` -> FAIL (`AssertionError: doesNotMatch /evidence:evidence:|decision:decision:/`, reproduced all 4 defects)
- 未执行的检查: `pnpm verify`（pre-commit runs `verify:fast`）及全量 `pnpm test` 将于全部 bug 收口后统一执行

## Deviation Register

- none: all changes remain strictly inside the `decision-brief` rendering/gate seam and seeded test harness sync (`syncEvidenceHeaders`, `artifact-gates.spec.mjs`).
