---
status: 修就绪
opened: 2026-12-25
severity: P2
source: gate
fix: round8-pack-gate-truth
family: handwritten-yaml-rewrite
---

# BUG-1197: collectRowConfigKeys unions duplicate top-level rows, masking the last (clobbering) row

## 症状

两条 `session-query-sqlite` 行（第一条 path+openAt，第二条只 path）按顺序应用后 openAt 已丢，
`checkPack` 却 `ok=true`；单行对照是 ok=false。host 按顺序应用 patch，最后一行生效。

```text
### dup — duplicate top-level rows: the union of keys masks the last (clobbering) row (false pass)
expected: ok=false (final row dropped openAt) — but checkPack returns ok=true
observed: ok=true
```

## 根因

`checks/gates/pack.ts` 的 `collectRowConfigKeys` 按 id 合并多次出现（union），而不是 last-wins。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts dup
```

## 本该红的检查

clobber 测试只有单行。

## 修复编组

- 编组: cluster
- 共同契约: The pack patch gate reads YAML row configs structurally (block scalars, list-valued fields, flow style, quoted keys), uses last-row-wins and contains row ids to real entry-level rows; zero-approval scan accepts quoted YAML keys.
- 同组: BUG-1173, BUG-1174, BUG-1175, BUG-1176, BUG-1196, BUG-1197, BUG-1198
- 类别: handwritten-yaml-rewrite
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-pack-gate-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 重复行按 last-wins 校验，最后一行丢 key 必须报错。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/pack.ts`
- 来源：Round 8 gate-regressions hunter。
