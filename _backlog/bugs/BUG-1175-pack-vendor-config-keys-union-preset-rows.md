---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-pack-gate-truth
family: handwritten-yaml-rewrite
---

# BUG-1175: vendorWebRowConfigKeys unions preset-internal row ids into the top-level set, rejecting a valid tool-subagent override

## 症状

合法顶层 `- id: tool-subagent` 保留 base config `{provider: spawn, toolName: subagent}`，却被
`checkPack` 报 dropping `modelDiscovery,modelSelection`。这些 key 只存在于 preset 内部的副本
（`web-app/presets/standard.patch.yml` 的 `config.plugins` 里），base 全局行
（`base/cordis.patch.yml`）只有 provider/toolName；`preset-standard` 不是 `group:true`，
它的 config.plugins 是数据不是全局 entry。

```text
### subagent — tool-subagent: vendor key union includes preset-internal copies (false fail on a valid pack)
expected: ok=true (base row config preserved) — but checkPack returns ok=false
observed: ok=false
  … drops upstream key(s) modelDiscovery, modelSelection …
```

## 根因

`checks/gates/pack.ts` 的 `vendorWebRowConfigKeys` 对 preset patch 文件跑
`collectRowConfigKeys(..., false)`，`ROW_ID_RE` 不看缩进，按裸 id 合并——preset 内部行混进顶层 id 集合。

owner: `checks/gates/pack.ts`（`vendorWebRowConfigKeys` / `ROW_ID_RE`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts subagent
# actual: observed: ok=false
```

## 本该红的检查

新测试只练 `ui-chat`（无 vendor config、无 preset 同名）；没有顶层 id 与 preset 内部 id 同名的用例。

## 修复编组

- 编组: cluster
- 共同契约: The pack patch gate reads YAML row configs structurally (block scalars, list-valued fields, flow style, quoted keys), uses last-row-wins and contains row ids to real entry-level rows; zero-approval scan accepts quoted YAML keys.
- 同组: BUG-1173, BUG-1174, BUG-1175, BUG-1176, BUG-1196, BUG-1197, BUG-1198
- 类别: handwritten-yaml-rewrite
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-pack-gate-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 保留 base config 的 tool-subagent 顶层 override 必须 ok=true。
- 保持绿色: 真正丢 base key 的 override 仍被报错。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/pack.ts`
- 来源：Round 8 gate-regressions hunter。
