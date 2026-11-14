---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-document-header-identity
---

# BUG-069: final gate 从任意位置读 outcome_kind，不要求在顶部

## 症状

final gate 从**任意位置**读取 `- outcome_kind:`；把顶部的行删掉、在
`## Open gaps` 里写同一行，gate 仍 PASS：

```text
top-level outcome line removed
## Open gaps

- outcome_kind: adopted

checkFinal(run) => { ok: true, errors: [] }
```

FINAL 没有把 outcome 作为文档头字段声明，但 gate 认为它“carries”。

## 根因

`packages/bizsim-pack/src/lib/gates/final.mjs` 用 `headerValue(text,'outcome_kind')`；
`md.mjs` 的 `headerValue` 对全文做 `^\s*-\s*outcome_kind:` 匹配，不限定在
文档头的 identity block。

## 复现

```sh
# 复制一个 closed v9/v11 run；删掉 FINAL.md 顶部 `- outcome_kind: ...`；
# 在 ## Open gaps 中加 `- outcome_kind: adopted`；
# node -e "import('.../final.mjs').then(m=>console.log(m.checkFinal(run)))"
# => ok:true
```


## 本该红的检查

final 测试只造“missing/mismatched outcome” header，没有“header 移到正文”的
负例；`headerValue` 的 anywhere 语义没有边界测试。

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` ::
  `outcome_kind must be in the top identity block, not a section body`。
- 只解析第一个 `##` 之前的 header 行（或显式 identity block）；正文里的
  `- outcome_kind` 不算；缺失/不匹配仍失败。
- 保持现有合法 FINAL 通过。

## 修复关联

- 期望 `fix: direct`（final gate header scope）。
- oracle：`openspec/specs/decision-brief/spec.md:75-91`（outcome_kind 与 disposition
  的派生）；模板 `FINAL.template.md` 顶部字段。
