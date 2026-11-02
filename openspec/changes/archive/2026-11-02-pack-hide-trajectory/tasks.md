# Tasks

## 1. The row

- [x] 1.1 Red: `tests/installation/setup-doctor-boundaries.test.mjs` asserts a dedicated setup disables `ui-trajectory` and a shared setup writes nothing
- [x] 1.2 `setup.mjs`: `ensureDedicatedDefaults` appends the `disabled: true` override when the row is absent
- [x] 1.3 `uninstall.mjs`: the row joins the canonical set that is removed only while its text matches

## 2. Round trip

- [x] 2.1 `tests/cli/uninstall.test.mjs`: the row is removed with the others; an edited row is kept

## 3. Docs, trace, closeout

- [x] 3.1 `docs/guides/66-standalone.md`: dedicated profiles also disable the host Trajectory tab; shared profiles keep it
- [x] 3.2 `docs/spec-trace.md` row for the new `deployment` requirement
- [x] 3.3 `pnpm openspec:check`, `pnpm verify`, `pnpm test`; Delivery Record filled

## Delivery Record

- 外部行为: dedicated profile 的 `bsim setup` 现在追加 `- id: ui-trajectory` / `disabled: true`；装好的产品用 `dsh --profile bizsim` 打开时主 Tab 区不再有 Trajectory。共享 profile 不写这一行，宿主默认不变；`bsim uninstall` 把它与其余产品行一起收回，文本被改过则保留并点名。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`（`ensureDedicatedDefaults`）、`packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs`（canonical row set）、`tests/installation/setup-doctor-boundaries.test.mjs`、`tests/cli/uninstall.test.mjs`、`docs/guides/66-standalone.md`、`docs/spec-trace.md`。
- 实际跑了什么: 本机 dev home（`runtime/harness-home`，profile `bizsim`，link 安装）重跑 `bsim setup` → `cordis.patch.yml` 出现该行（T）；`dsh --profile bizsim --dump-config` 显示 `disabled: true`（T）；重启 `dsh --profile bizsim --port 3132` 后无 activation 警告、token 门 303/401 正常（T）。`tests/cli/uninstall.test.mjs` 5 pass、`tests/installation/setup-doctor-boundaries.test.mjs` 8 pass；`pnpm verify` 14 gates PASS；`pnpm test` 827 pass。
- 未执行的检查: **页面截图证据未采集**——本会话没有浏览器自动化，主 Tab 区是否真的少了一个 tab 需要人眼看一次（`--dump-config` 证的是行被禁用，不是它从 UI 消失）。共享 profile 上的"宿主默认不变"由测试断言，未在真实 `web` profile 上肉眼确认。

## Deviation Register

- none: no deviation.
