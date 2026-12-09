# Tasks

## 1. Spine

- [x] 1.1 Red test first: `tests/contracts/stage-spine.spec.ts` (.spec lane) is red while `client/contract/stage-spine.ts` does not exist
- [x] 1.2 `stage-spine.ts`, the dock and the not-ready rail use it; the dock shows the need tag
- [x] 1.3 Dictionaries zh/en (stages, need tags, roadmap line, Basis word) and the hero roadmap line
- [x] 1.4 Existing fixtures that relied on raw steps now carry a real phase/type; dock render test added; client map, README, census updated; `client.js` rebuilt

## 2. Sighting

- [x] 2.1 Real entry: render `CaseProgressDock` over a live and a waiting projection through the real component; record the labels seen
- [x] 2.2 Falsifier: map `reviewed` to Decide for a full run; `stage-spine.spec.ts` must go red; restore it

## Delivery Record

- 外部行为: 输入框上方进度条与未就绪简报显示五段（确认问题·整理依据·推演测算·专家会审·定案交付；快速复核无「专家会审」）；有待决时标签「等你：<决策名>」，无待决时「推演中 · 暂不需要你」；zh 的 Basis 三条词条改「推演依据/依据授权」；首屏副标题下新增一行路线预告。
- 影响面: `packages/bizsim-pack/src/client/contract/stage-spine.ts`, `packages/bizsim-pack/src/client/ambient/ambient.tsx`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/contract/helpers.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/package.json`, `package.json`, `packages/bizsim-pack/CHANGELOG.md`, `README.md`, `docs/distribution/release.md`, `_dist/安装手册.md`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`, `snapshots/session/lead-bsim-init/workspace.expected/runs/.bizsim.json`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/state.json`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/RUN_RECORD.md`, `probes/analyze/surface-audit.ts`, `snapshots/session/lead-short/system-prompt.expected.md`, `tests/contracts/kickoff-briefing.spec.ts`, `tests/contracts/stage-spine.spec.ts`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/README.md`, `checks/test/suite-census.json`, `snapshots/surface/assembled.json`, `_backlog/issues/2026-12-09-kickoff-briefing-and-stage-spine.md`, `openspec/changes/stage-spine-copy/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: browser / rule drift
- 选层理由: the derivation is a pure function and the labels are dictionary rows; a keyless `.spec` over the pure function plus a component render with mocked DSH primitives is the lowest rung that sees a wrong mapping or a missing tag. A real browser rung exists but was not run.
- 台阶: 1
- 实际跑了什么: 在 0.6.1 settle（export-dist、mutants 基线均已提交）之后的最终树上: `pnpm verify` 全量（含 pack-artifact、pack-install）PASS; `pnpm test` 全量各 lane PASS; `pnpm test:coverage` + `pnpm posttest:coverage` PASS; `pnpm typecheck` PASS; `openspec validate --all --strict` PASS; `pnpm -C packages/bizsim-pack build` 重建 `client.js`。此前审查修复轮: `tests/contracts` 相关套件逐一转绿。
- 证据坐标: `tests/contracts/stage-spine.spec.ts` (4: 全表映射、需要人、降级、词典与一词一义), `tests/contracts/cockpit-client-surfaces.spec.ts :: CaseProgressDock strip shows the five stages…`, `tests/contracts/cockpit-client.spec.ts` (词典键完整/无 CJK 字面量、Ambient dock), `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/client-modules.spec.ts`
- 先红检查: `tests/contracts/stage-spine.spec.ts` 在 `stage-spine.ts` 不存在时导入即红；falsifier: 把 `reviewed` 在完整运行下映射成 Decide，`the stage spine maps every run phase, run type and review progress onto the five stages` 红，还原后 4/4 绿
- 未执行的检查: 真实模型 `probe:trajectory`（n≥3，需登录模型，因此 Lead 实际是否按开场白/简报脚本说话未采集）；真实浏览器/dev GUI 目视观察（未采集，3132 的实例仍是旧构建）；`pnpm release:preflight` 与打 tag（未打 tag、未 push，属发布负责人决定）。`pnpm test:coverage` 见归档备注。

## Deviation Register

- 2026-12-09 | Existing fixtures were updated because they relied on raw evidence steps with no run phase: `cockpit-client.spec.ts` (ambient fixture now carries `phase: 'simulated'`, dock expectation is the five stages) and `cockpit-intake-concierge.spec.ts` (live rail fixture is a quick review, four visible stages). Both are the intended behaviour change, not weakened assertions.
- 2026-12-09 | `start/SKILL.md`: restored the phrase `up to 3 plain-language questions` that change A's compaction had dropped; `cockpit-intake-concierge.spec.ts` (client project) caught it, and change A's commit had only run the node project. Landing place: this change.
- 2026-12-09 | Independent review (subagent 7ba4686d, verdict pass-with-fixes) found and this change fixed: (M1) `reviewed` mapped to Review even on the finalize/H2 route, so Decide was unreachable — now Review only while the route choice is pending/blocked/stopped; (M2) a run stopped at the route choice read "in progress" — now `stopped` need and tag; (M4) triage `ask_user_question` cards preceded the briefing — declared clarifying (not decision cards) in the start skill and persona, ordering asserted; (M5) the start skill now carries the English labels, opening line and header so a pre-case English run is self-sufficient; (M3) change A's archived Delivery Record sentence about post-settle results was corrected to say what was not run; (m1) banned-word and ordering tests made non-tautological; (m4) the zh/en "in progress" tag no longer says 推演中 at intake/framed and an English dock render is tested; (m5) closed/stopped dock cases and the hero route line render are tested; (m8) the H0 `header` is one plain label; (m9) the example numbers were removed. Not fixed, documented in design.md: a superseded run is not distinguishable in the projection, rerun resets the strip to Basis, Review starts only once panel/PEV-A evidence exists.
- 2026-12-09 | `probes/analyze/surface-audit.ts`: the `start/SKILL.md` audited ceiling is 5700 B after the bilingual additions (change A set 5400 B); same on-demand rationale as change A's register, resident R-015 ceilings untouched.
- 2026-12-09 | `docs/reference/spec-trace.md` row for the new requirement is added in the archive commit (the archive map guard runs before the delta merges).
- 2026-12-09 | Version bump to 0.6.1 (untagged): `export-dist` refuses to re-cut the tagged 0.6.0, so both package.json files, CHANGELOG, README install path and Status, `docs/distribution/release.md`, `_dist/安装手册.md`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json` and the `lead-bsim-init` oracle version strings moved to 0.6.1. No tag, no push; the release owner may revert or re-version.
