---
status: 调查中
opened: 2026-12-25
severity: P1
source: gate
fix: none
family: none
---

# BUG-1174: Flow-style YAML row/config is invisible to the new config-clobber check (session-query-sqlite openAt drop passes)

## 症状

`- id: session-query-sqlite\n  config: {path: ':memory:'}` 以及
`- { id: session-query-sqlite, config: { path: ':memory:' } }` 丢掉 vendor 的 `openAt`，但
`checkPack` 返回 `ok=true`。引号 `"config"` key 同样不可见。Host YAML 接受这些形状，`applyPatches`
整块赋值 `config`。

```text
### flow — flow-style config map … observed: ok=true
### flowrow — flow-style patch row … observed: ok=true
### quotedconfig — quoted "config" key … observed: ok=true
```

## 根因

`checks/gates/pack.ts` 的 config 正则只匹配 block-style `/^config\s*:\s*(?:#.*)?$/`；flow row 既不匹配
`ROW_ID_RE` 也不匹配 `TOP_LEVEL_ROW_ID_RE`；带引号的 `"config":` key 也不匹配。

owner: `checks/gates/pack.ts`（`collectRowConfigKeys` / `collectRowIds`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts flow
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts flowrow
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts quotedconfig
```

## 本该红的检查

新测试只用 block style；flow 测试只覆盖 `name:` 扫描，不覆盖 config。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— flow-style row/config 的 config clobber 必须被报错。
- 保持绿色: block-style 检查不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/pack.ts`
- 来源：Round 8 gate-regressions hunter。
