---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-pack-gate-truth
family: handwritten-yaml-rewrite
---

# BUG-1173: collectRowConfigKeys clears a row's keys at the first list-valued config field: preset-standard clobber passes checkPack

## 症状

pack 顶层 patch 用 `{ id: lead }` 整块替换 `preset-standard` 的 `config`，丢掉 vendor 的
`order` / `plugins`，`checkPack` 却返回 `ok=true`（本应报新的 “config wholesale and drops upstream
key(s)”）。vendor 真值（`vendor/dsh/packages/bundle/web-app/presets/standard.patch.yml`）里
`preset-standard.config = {id, order, plugins}`，`plugins` 是普通 list-valued 字段。

```text
### preset — preset-standard: a config with a list-valued field clears all its vendor keys (false pass)
expected: ok=false (dropped id/order/plugins) — but checkPack returns ok=true
observed: ok=true
```

## 根因

`checks/gates/pack.ts` 的 `collectRowConfigKeys` 在 config block 遇到任何 trimmed 以 `-` 开头的行就
`keys.clear(); break`，以为 YAML list 是 “group entry list, not a mapping config”；但
`preset-standard.config.plugins` 是 mapping config 里的数组字段。clear 后 `keys.size===0`，
结果 map 没有该 id，`vendorWebRowConfigKeys` 无 upstream keys，循环跳过。边界：config 无数组字段的
block-style 行仍会被抓（control 仍 ok=false）。

owner: `checks/gates/pack.ts`（`collectRowConfigKeys`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts preset
# actual: observed: ok=true
```

## 本该红的检查

新 `framework.test.ts` 的 clobber 测试只用 `ui-chat`（config 无 list 字段）；没有 list-valued config。

## 修复编组

- 编组: cluster
- 共同契约: The pack patch gate reads YAML row configs structurally (block scalars, list-valued fields, flow style, quoted keys), uses last-row-wins and contains row ids to real entry-level rows; zero-approval scan accepts quoted YAML keys.
- 同组: BUG-1173, BUG-1174, BUG-1175, BUG-1176, BUG-1196, BUG-1197, BUG-1198
- 类别: handwritten-yaml-rewrite
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-pack-gate-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— `preset-standard` 的 config clobber 必须被 checkPack 报错。
- 保持绿色: 无数组字段的 clobber 仍被报错。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/pack.ts`
- 来源：Round 8 gate-regressions hunter。
