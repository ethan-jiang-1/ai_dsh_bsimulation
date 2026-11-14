# Tasks

## 1. A detector for the silent skill root

- [x] 1.1 Red: `tests/cli/setup.test.mjs` removes the fake pack's skills and expects `FAIL skill-root`
- [x] 1.2 `doctor.mjs` adds the `skill-root` check next to `pack-cli`
- [x] 1.3 `makeProfile` fixture carries one `presets/lead/skills/intake/SKILL.md` so a clean setup stays green
- [x] 1.4 `docs/spec-trace.md`: one row for the new `deployment` requirement

## 2. Closeout

- [x] 2.1 `pnpm openspec:archive doctor-skill-root --issue BUG-005-doctor-skill-root-unchecked --close --review agent`
- [x] 2.2 `pnpm openspec:check`, `pnpm verify`, `pnpm test`; Delivery Record filled

## Delivery Record

- 外部行为: `bsim doctor` 新增 `skill-root`：已安装 pack 的每个
  `presets/<role>/skills/` 至少要有一个 `<skill>/SKILL.md`，否则非零退出并点名 role。
  这封住了"preset 挂上了、会话开起来了、但 agent 没有任何流程文件"的静默失败。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`、`tests/cli/setup.test.mjs`、
  `docs/spec-trace.md`、卡片 `_backlog/_archive/bugs/BUG-005-doctor-skill-root-unchecked.md`。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/setup.test.mjs` 16 pass（含新负例
  `doctor fails when the installed pack has no skill files`）；`pnpm openspec:check` PASS；
  `pnpm verify` 15 gates PASS；`pnpm test` 全绿。
- 未执行的检查: 没有用真实 `link:`/alias 安装复现空 skill root（本机 dev home 是完整安装）；
  判据是只读检查，不是安装行为。

## Deviation Register

- none: 未偏离。
