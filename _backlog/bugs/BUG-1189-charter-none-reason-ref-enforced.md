---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
---

# BUG-1189: A 无（reason） Detector line whose reason backticks a resolving gate is counted enforced

## 症状

`- **Detector:** 无（the \`pnpm verify\` gate does not cover this）.` 得到
`enforced: true, declaresNone: true`、`refs:[pnpm verify|script|resolved]`，gate `[]`。
`probe:rule-enforcement` 把这条说“没有 detector”的规则打印成 “enforced by pnpm verify”，
`无` 列消失。期望：`无（reason）` 行就是 `无` 列，reason 是 prose 不是 enforcer。

## 根因

`checks/gates/charter-detectors.ts` 的 `extractRefs` 扫整行（含 `无（…）` reason），
`close()` 的 `enforced = refs.some(resolved)` 不让显式 `无` 胜出。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/rule-enforcement/f3-none-with-ref.ts
```

## 本该红的检查

新套件只测裸 `无（）` 与无 backtick 的 `无（no mechanical detector yet）`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— reason 里 backtick 的 token 不得把 `无` 变成 enforced。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/charter-detectors.ts`
- 来源：Round 8 rule-enforcement hunter。
