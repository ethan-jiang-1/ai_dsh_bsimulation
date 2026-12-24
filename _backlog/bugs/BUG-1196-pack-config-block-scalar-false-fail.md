---
status: 修就绪
opened: 2026-12-25
severity: P2
source: gate
fix: round8-pack-gate-truth
family: handwritten-yaml-rewrite
---

# BUG-1196: collectRowConfigKeys reads a block scalar body before config: as the config map (valid system-prompt override rejected)

## 症状

合法顶层 `system-prompt` override 保留 config.personaPrefix，并带
`description: >-\n    docs say:\n    config:\n      bogus: 1` 时，被 `checkPack` 报 dropping personaPrefix。
真实 YAML 解析：description="docs say: config:\n  bogus: 1"，config={personaPrefix:"hi"}；
Cordis 接受额外 option key。

```text
### block — a block scalar before config: is scanned as the config map (false fail on a valid pack)
expected: ok=true (config.personaPrefix preserved) — but checkPack returns ok=false
observed: ok=false
  … drops upstream key(s) personaPrefix …
```

## 根因

`checks/gates/pack.ts` 的 scanner 没有 block-scalar 状态：在 block scalar 内部（更深缩进）遇到第一个
`config:` 就把它当 configIndent，随后 `bogus: 1` 成为 key 集合。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts block
```

## 本该红的检查

测试只把 block scalar 当 config value，没有在 `config:` 之前放 block scalar。

## 修复编组

- 编组: cluster
- 共同契约: The pack patch gate reads YAML row configs structurally (block scalars, list-valued fields, flow style, quoted keys), uses last-row-wins and contains row ids to real entry-level rows; zero-approval scan accepts quoted YAML keys.
- 同组: BUG-1173, BUG-1174, BUG-1175, BUG-1176, BUG-1196, BUG-1197, BUG-1198
- 类别: handwritten-yaml-rewrite
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-pack-gate-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— block scalar 里的 config: 不得被当真正的 config map。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/pack.ts`
- 来源：Round 8 gate-regressions hunter。
