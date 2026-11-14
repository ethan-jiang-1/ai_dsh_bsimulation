# Tasks

## 1. Two guards around one judgement

- [x] 1.1 Red: `tests/cli/setup.test.mjs` fails a profile with the pack but no `@deepseek-ai/dsh-web-app`, and refuses `--profile owned` when `profiles/owned/` holds a file
- [x] 1.2 `doctor.mjs` adds the `web-surface` check next to `pack-selected`
- [x] 1.3 `setup.mjs` refuses a non-empty profile directory without `package.json` before it calls the host
- [x] 1.4 `docs/spec-trace.md`: one row per new `deployment` requirement

## 2. Closeout

- [x] 2.1 `pnpm openspec:archive install-web-profile-guard --issue BUG-007-install-profile-not-a-web-profile --close --review agent`
- [x] 2.2 `pnpm openspec:check`, `pnpm verify`, `pnpm test`; Delivery Record filled

## Delivery Record

- 外部行为: `bsim doctor` 对一个"有 pack 没有 Web 框"的 profile 报 `FAIL web-surface`，并说明 `bsim start` 开不出页面；`bsim setup` 遇到已存在且非空的 `profiles/<p>/`（没有 `package.json`）直接拒绝，点名目录与两条补救（移走 / 换 `--profile`），不删任何文件。空目录仍照常创建。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`、`packages/bizsim-pack/scripts/bsim/commands/setup.mjs`、`tests/cli/setup.test.mjs`、`docs/spec-trace.md`、卡片 `_backlog/_archive/bugs/BUG-007-install-profile-not-a-web-profile.md`。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/setup.test.mjs` 15 pass（含两条新负例：`doctor fails a profile that carries the pack but no Web surface`、`setup refuses to replace a directory that is not a profile`）；`pnpm openspec:check` PASS；`pnpm verify` 15 gates PASS；`pnpm test` 全绿。
- 未执行的检查: 没有在真实 `dsh plugin add` 先建的 base-only profile 上跑一次端到端 `bsim start`（本机 dev home 有完整 web profile）；该场景的判据是 doctor 的只读检查，不是启动行为。

## Deviation Register

- none: 未偏离。原计划只加 `web-surface`；实现时把"目录存在且非空"也并入同一 change，因为两者是同一个判断（什么算可用的 profile）在两处命令里的缺口。
