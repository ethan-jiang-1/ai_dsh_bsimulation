---
status: 调查中
opened: 2026-12-25
severity: P2
source: gate
fix: none
family: none
---

# BUG-1198: A quoted "config" key is invisible to the pack config-clobber check

## 症状

`- id: session-query-sqlite\n  "config":\n    path: ':memory:'` 丢掉 vendor 的 openAt，
`checkPack` 仍 `ok=true`。quoted `"config"` key 是合法 YAML，host loader 接受。

```text
### quotedconfig — quoted "config" key: session-query-sqlite drops openAt (false pass)
expected: ok=false (dropped openAt) — but checkPack returns ok=true
observed: ok=true
```

## 根因

`checks/gates/pack.ts` 的 config 正则只匹配字面 `config:`，不认引号 key（quoted id 却允许）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts quotedconfig
```

## 本该红的检查

quoted key 没有测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— quoted `"config"` 的 clobber 必须被报错。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/pack.ts`
- 来源：Round 8 gate-regressions hunter。
